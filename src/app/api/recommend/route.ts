import { NextResponse } from "next/server";
import { z } from "zod";
import { CATEGORIES, fetchPlaces, kindLabel, type Place } from "@/lib/places";
import { fetchWeather } from "@/lib/weather";
import { rankWithClaude, MODEL } from "@/lib/ai";
import { logRow } from "@/lib/log";

export const runtime = "nodejs";
export const maxDuration = 60;

// Guardrail 1: input validation (empty or oversized inputs never reach the AI).
const Body = z.object({
  lat: z.number().min(-90).max(90),
  lon: z.number().min(-180).max(180),
  question: z.string().trim().max(500).default(""),
  category: z.enum(CATEGORIES).default("all"),
  localTime: z.string().max(64).default(""),
  lang: z.string().max(16).default("fr"),
  sessionId: z.string().max(64).default("anonymous"),
});

// Guardrail 2: at most 10 requests per minute per client (in memory: enough for a POC).
const hits = new Map<string, number[]>();
function rateLimited(key: string): boolean {
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter((t) => now - t < 60_000);
  recent.push(now);
  hits.set(key, recent);
  return recent.length > 10;
}

export type Recommendation = {
  id: string;
  name: string;
  kind: string;
  distance: number;
  lat: number;
  lon: number;
  reason: string;
  wheelchair: string | null;
  openingHours: string | null;
};

// Messages shown to the traveller, in the page's language.
const MESSAGES = {
  fr: {
    invalid: "Demande invalide : vérifiez votre position et votre question (500 caractères maximum).",
    tooMany: "Trop de demandes d'un coup. Attendez une minute et réessayez.",
    placesDown: "Le service des lieux ne répond pas pour le moment. Réessayez dans un instant.",
    none: "Aucun lieu trouvé à moins de 3 km. Essayez une autre catégorie.",
    aiDown: "L'IA n'a pas pu répondre : voici les lieux les plus proches de vous.",
    nearest: (kind: string) => `Le plus proche de vous (${kind.toLowerCase()}).`,
  },
  en: {
    invalid: "Invalid request: check your location and your question (500 characters max).",
    tooMany: "Too many requests at once. Wait a minute and try again.",
    placesDown: "The places service isn't responding right now. Try again in a moment.",
    none: "No places found within 3 km. Try another category.",
    aiDown: "The AI couldn't answer: here are the places closest to you.",
    nearest: (kind: string) => `Closest to you (${kind.toLowerCase()}).`,
  },
};

function toRecommendation(p: Place, reason: string, lang: string): Recommendation {
  return {
    id: p.id,
    name: p.name,
    kind: kindLabel(p, lang),
    distance: p.distance,
    lat: p.lat,
    lon: p.lon,
    reason,
    wheelchair: p.wheelchair ?? null,
    openingHours: p.openingHours ?? null,
  };
}

export async function POST(req: Request) {
  let body: z.infer<typeof Body>;
  let raw: unknown = null;
  try {
    raw = await req.json();
    body = Body.parse(raw);
  } catch {
    const rawLang = (raw as { lang?: unknown } | null)?.lang;
    const m = typeof rawLang === "string" && rawLang.startsWith("en") ? MESSAGES.en : MESSAGES.fr;
    return NextResponse.json({ error: m.invalid }, { status: 400 });
  }
  const msg = body.lang.startsWith("en") ? MESSAGES.en : MESSAGES.fr;

  const client = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || body.sessionId;
  if (rateLimited(client)) {
    return NextResponse.json({ error: msg.tooMany }, { status: 429 });
  }

  await logRow("events", { session_id: body.sessionId, type: "question_sent", created_at: new Date().toISOString() });

  let places: Place[];
  let radius: number;
  try {
    ({ places, radius } = await fetchPlaces(body.lat, body.lon, body.category));
  } catch (err) {
    console.error("[places] failed", err);
    return NextResponse.json({ error: msg.placesDown }, { status: 503 });
  }

  if (places.length === 0) {
    return NextResponse.json({
      results: [],
      fallback: false,
      radius,
      weather: null,
      message: msg.none,
    });
  }

  const weather = await fetchWeather(body.lat, body.lon, body.lang);

  const started = Date.now();
  const ai = process.env.ANTHROPIC_API_KEY
    ? await rankWithClaude({
        question: body.question,
        places,
        weather,
        localTime: body.localTime,
        lang: body.lang,
      })
    : { ok: false as const, reason: "no_api_key", attempts: 0, inputTokens: 0, outputTokens: 0 };
  const latencyMs = Date.now() - started;

  let results: Recommendation[];
  if (ai.ok) {
    const byId = new Map(places.map((p) => [p.id, p]));
    results = ai.picks.map((pick) => toRecommendation(byId.get(pick.id)!, pick.reason, body.lang));
  } else {
    // Failsafe: a simple rule instead of the AI — the 3 nearest places.
    results = places
      .slice(0, 3)
      .map((p) => toRecommendation(p, msg.nearest(kindLabel(p, body.lang)), body.lang));
  }

  await logRow("ai_logs", {
    session_id: body.sessionId,
    model: MODEL,
    latency_ms: latencyMs,
    fallback: !ai.ok,
    fallback_reason: ai.ok ? null : ai.reason,
    attempts: ai.attempts,
    input_tokens: ai.inputTokens,
    output_tokens: ai.outputTokens,
    candidates: places.length,
    created_at: new Date().toISOString(),
  });

  return NextResponse.json({
    results,
    fallback: !ai.ok,
    radius,
    weather,
    message: ai.ok ? null : msg.aiDown,
  });
}
