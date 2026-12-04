"use client";

import { useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import Landscape from "./Landscape";
import LogoMark from "./Logo";
import { TEXT, pagePath, type Hero, type Lang } from "./i18n";

export type { Hero } from "./i18n";

type Category = keyof (typeof TEXT)["fr"]["categories"];

type Recommendation = {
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

type ApiAnswer = {
  results: Recommendation[];
  fallback: boolean;
  radius: number;
  weather: { label: string; temperature: number } | null;
  message: string | null;
  error?: string;
};

type Status = "idle" | "locating" | "loading" | "done" | "error";

const CATEGORIES: { value: Category; icon: string }[] = [
  { value: "all", icon: "✨" },
  { value: "eat", icon: "☕" },
  { value: "visit", icon: "🏛️" },
  { value: "walk", icon: "🌳" },
  { value: "view", icon: "🔭" },
  { value: "night", icon: "🍸" },
  { value: "culture", icon: "🎭" },
  { value: "family", icon: "🎠" },
  { value: "market", icon: "🛍️" },
  { value: "beach", icon: "🏖️" },
  { value: "sweet", icon: "🧁" },
];

function formatDistance(m: number, decimal: string): string {
  return m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(1).replace(".", decimal)} km`;
}

function walkingMinutes(m: number): number {
  return Math.max(1, Math.round(m / 80));
}

// Labels arrive in the page's language (French or English).
function kindIcon(kind: string): string {
  const k = kind.toLowerCase();
  if (/glacier|ice cream/.test(k)) return "🍦";
  if (/boulangerie|bakery|pâtisserie|patisserie|confiserie|lolly|chocolat/.test(k)) return "🧁";
  if (/café|cafe/.test(k)) return "☕";
  if (/restaurant|restauration|fast food/.test(k)) return "🍽️";
  if (/boîte de nuit|nightclub/.test(k)) return "🪩";
  if (/bar|pub|biergarten|beer garden/.test(k)) return "🍷";
  if (/théâtre|theatre|cinéma|cinema|centre d'art|arts centre/.test(k)) return "🎭";
  if (/zoo|aquarium/.test(k)) return "🦁";
  if (/parc d'attractions|theme park|aire de jeux|playground/.test(k)) return "🎠";
  if (/marché|market|centre commercial|shopping/.test(k)) return "🛍️";
  if (/plage|beach/.test(k)) return "🏖️";
  if (/musée|museum|galerie|gallery/.test(k)) return "🏛️";
  if (/parc|park|jardin|garden/.test(k)) return "🌳";
  if (/point de vue|viewpoint/.test(k)) return "🔭";
  if (/monument|château|castle|mémorial|memorial|ruines|ruins|attraction/.test(k)) return "🏰";
  return "📍";
}

function weatherIcon(label: string): string {
  if (/dégagé|clear/.test(label)) return "☀️";
  if (/nuageux|cloudy/.test(label)) return "⛅";
  if (/brouillard|fog/.test(label)) return "🌫️";
  if (/neige|snow/.test(label)) return "❄️";
  if (/orage|storm/.test(label)) return "⛈️";
  return "🌧️";
}

function accessBadge(w: string | null, t: (typeof TEXT)[Lang]): { text: string; className: string } {
  if (w === "yes") return { text: t.access.yes, className: "bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-100" };
  if (w === "limited") return { text: t.access.limited, className: "bg-amber-100 text-amber-950 dark:bg-amber-950 dark:text-amber-100" };
  if (w === "no") return { text: t.access.no, className: "bg-rose-100 text-rose-900 dark:bg-rose-950 dark:text-rose-100" };
  return { text: t.access.unknown, className: "bg-sand text-ink-soft" };
}

// Favourites: kept in this browser's localStorage only (no account, nothing sent to the server).
type Favorite = { id: string; name: string; kind: string; lat: number; lon: number; savedAt: number };

const FAV_KEY = "aiv-favorites";
const FAV_MAX = 50;
const NO_FAVORITES: Favorite[] = [];
const favListeners = new Set<() => void>();
let favRaw: string | null = null;
let favCache: Favorite[] = NO_FAVORITES;

function isFavorite(v: unknown): v is Favorite {
  if (!v || typeof v !== "object") return false;
  const f = v as Record<string, unknown>;
  return (
    typeof f.id === "string" &&
    typeof f.name === "string" &&
    typeof f.kind === "string" &&
    typeof f.lat === "number" &&
    typeof f.lon === "number" &&
    typeof f.savedAt === "number"
  );
}

function readFavorites(): Favorite[] {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(FAV_KEY);
  } catch {
    return favCache; // Storage blocked (e.g. strict private mode): keep what we have in memory.
  }
  if (raw !== favRaw) {
    favRaw = raw;
    try {
      const parsed: unknown = raw ? JSON.parse(raw) : [];
      favCache = Array.isArray(parsed) ? parsed.filter(isFavorite) : NO_FAVORITES;
    } catch {
      favCache = NO_FAVORITES;
    }
  }
  return favCache;
}

function writeFavorites(list: Favorite[]) {
  favCache = list;
  try {
    favRaw = JSON.stringify(list);
    localStorage.setItem(FAV_KEY, favRaw);
  } catch {
    // Not saved on disk, but still shown for this visit.
  }
  favListeners.forEach((l) => l());
}

function subscribeFavorites(callback: () => void) {
  favListeners.add(callback);
  // Keeps several open tabs in sync.
  const onStorage = (e: StorageEvent) => {
    if (e.key === FAV_KEY) callback();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    favListeners.delete(callback);
    window.removeEventListener("storage", onStorage);
  };
}

function routeUrl(lat: number, lon: number): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lon}&travelmode=walking`;
}

function newSessionId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : String(Date.now());
}

// Free photos under the Unsplash License, served by Unsplash's CDN (hotlinking, as Unsplash asks).
const PHOTOS = [
  {
    src: "https://images.unsplash.com/photo-1585944285854-d06c019aaca3",
    author: "Marloes Hilckmann",
    page: "https://unsplash.com/photos/EUzxLX8p8IA",
  },
  {
    src: "https://images.unsplash.com/photo-1729799635070-cd0c54160d9c",
    author: "Lucas Gallone",
    page: "https://unsplash.com/photos/CD1ha1TPQnY",
  },
  {
    src: "https://images.unsplash.com/photo-1627024216712-ccc7921250b6",
    author: "Gabriella Clare Marino",
    page: "https://unsplash.com/@gabiontheroad",
  },
  {
    src: "https://images.unsplash.com/photo-1521292270410-a8c4d716d518",
    author: "Marco Meyer",
    page: "https://unsplash.com/@bladeoftree",
  },
];

// Small pill switch used for both the language and the page style.
function Switch({
  label,
  className,
  options,
}: {
  label: string;
  className: string;
  options: { href: string; text: string; icon?: string; active: boolean; lang?: string }[];
}) {
  return (
    <nav
      aria-label={label}
      className={`absolute -top-12 flex rounded-full bg-black/35 p-0.5 text-xs font-semibold backdrop-blur-sm [text-shadow:none] ${className}`}
    >
      {options.map((o) => (
        <Link
          key={o.href}
          href={o.href}
          hrefLang={o.lang}
          lang={o.lang}
          aria-current={o.active ? "page" : undefined}
          className={`flex min-h-7 items-center gap-1 rounded-full px-2.5 ${
            o.active ? "bg-white text-terracotta-dark" : "text-white hover:bg-white/15"
          }`}
        >
          {o.icon && <span aria-hidden="true">{o.icon}</span>}
          {o.text}
        </Link>
      ))}
    </nav>
  );
}

export default function TravelApp({ hero, lang = "fr" }: { hero: Hero; lang?: Lang }) {
  const t = TEXT[lang];
  const [question, setQuestion] = useState("");
  const [category, setCategory] = useState<Category>("all");
  const [status, setStatus] = useState<Status>("idle");
  const [answer, setAnswer] = useState<ApiAnswer | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [manual, setManual] = useState(false);
  const [place, setPlace] = useState("");
  const sessionId = useRef<string>(newSessionId());
  const favorites = useSyncExternalStore(subscribeFavorites, readFavorites, () => NO_FAVORITES);
  const favoriteIds = new Set(favorites.map((f) => f.id));

  function toggleFavorite(r: Recommendation) {
    const list = readFavorites();
    if (list.some((f) => f.id === r.id)) {
      writeFavorites(list.filter((f) => f.id !== r.id));
    } else {
      const fav: Favorite = { id: r.id, name: r.name, kind: r.kind, lat: r.lat, lon: r.lon, savedAt: Date.now() };
      writeFavorites([fav, ...list].slice(0, FAV_MAX));
    }
  }

  function removeFavorite(id: string) {
    writeFavorites(readFavorites().filter((f) => f.id !== id));
  }

  async function recommend(lat: number, lon: number) {
    setStatus("loading");
    setError(null);
    try {
      const res = await fetch("/api/recommend", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lat,
          lon,
          question,
          category,
          localTime: new Date().toLocaleString(t.locale, { weekday: "long", hour: "2-digit", minute: "2-digit" }),
          lang,
          sessionId: sessionId.current,
        }),
      });
      const json = (await res.json()) as ApiAnswer;
      if (!res.ok) throw new Error(json.error || t.errGeneric);
      setAnswer(json);
      setStatus("done");
    } catch (err) {
      setError(err instanceof Error ? err.message : t.errGeneric);
      setStatus("error");
    }
  }

  function aroundMe() {
    setError(null);
    if (!("geolocation" in navigator)) {
      setManual(true);
      setError(t.errNoGeo);
      return;
    }
    setStatus("locating");
    navigator.geolocation.getCurrentPosition(
      (pos) => recommend(pos.coords.latitude, pos.coords.longitude),
      () => {
        // Guardrail: no GPS consent → manual neighbourhood entry.
        setManual(true);
        setStatus("idle");
        setError(t.errGpsRefused);
        navigator.sendBeacon?.("/api/event", JSON.stringify({ type: "gps_refused", sessionId: sessionId.current }));
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    );
  }

  async function searchPlace(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setStatus("locating");
    try {
      const res = await fetch(`/api/geocode?lang=${lang}&q=${encodeURIComponent(place)}`);
      const json = (await res.json()) as { lat?: number; lon?: number; error?: string };
      if (!res.ok || json.lat === undefined || json.lon === undefined) {
        throw new Error(json.error || t.errPlaceNotFound);
      }
      await recommend(json.lat, json.lon);
    } catch (err) {
      setError(err instanceof Error ? err.message : t.errPlaceNotFound);
      setStatus("error");
    }
  }

  function routeClicked(id: string) {
    navigator.sendBeacon?.(
      "/api/event",
      JSON.stringify({ type: "route_clicked", sessionId: sessionId.current, placeId: id }),
    );
  }

  const busy = status === "locating" || status === "loading";
  // Text placed directly on the page background (outside the cards) is white.
  const onPhoto = "text-white [text-shadow:0_1px_8px_rgba(0,0,0,0.6)]";
  const fmt = (m: number) => formatDistance(m, t.decimal);

  return (
    <div lang={lang} className="relative isolate flex min-h-screen flex-col">
      {hero === "illustration" && (
        // Full-page illustrated background: terracotta sky, panorama anchored to the bottom of the screen.
        <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 bg-terracotta">
          <Landscape className="absolute inset-x-0 bottom-0 h-56 w-full sm:h-[45vh]" />
        </div>
      )}
      {hero === "photos" && (
        // Full-page photo background: stays in place and fills the screen down to the bottom.
        <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10">
          <div className="grid h-full grid-cols-4">
            {PHOTOS.map((p) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                key={p.src}
                src={`${p.src}?w=900&q=70&auto=format&fit=crop`}
                alt=""
                className="h-full w-full object-cover"
              />
            ))}
          </div>
          {/* Overlay: keeps white text readable on any photo */}
          <div className="absolute inset-0 bg-[#2a1005]/60" />
        </div>
      )}

      {/* Header band */}
      <header className="relative overflow-hidden px-4 pb-24 pt-16 text-white sm:pb-28">
        {hero === "photos" && (
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-b from-[#3d1606]/70 to-transparent"
          />
        )}
        <div className="relative mx-auto max-w-xl [text-shadow:0_1px_8px_rgba(0,0,0,0.45)]">
          <Switch
            label={t.langNav}
            className="left-0"
            options={[
              { href: pagePath("fr", hero), text: "FR", lang: "fr", active: lang === "fr" },
              { href: pagePath("en", hero), text: "AUS", lang: "en-AU", active: lang === "en" },
            ]}
          />
          <Switch
            label={t.styleNav}
            className="right-0"
            options={[
              { href: pagePath(lang, "photos"), text: t.photos, icon: "📷", active: hero === "photos" },
              { href: pagePath(lang, "illustration"), text: t.illustration, icon: "✏️", active: hero === "illustration" },
            ]}
          />
          <h1 className="flex items-center gap-4">
            <LogoMark inverse className="h-16 w-16 shrink-0 drop-shadow-lg" />
            <span className="flex flex-col">
              <span className="font-display text-6xl font-extrabold leading-none tracking-tight">
                {t.brandBig}
                {t.brandSmall && <span className="text-4xl font-bold">{t.brandSmall}</span>}
              </span>
              <span className="mt-1.5 whitespace-nowrap text-xs font-semibold uppercase tracking-[0.12em] text-white/90 sm:text-sm sm:tracking-[0.18em]">
                {t.tagline}
              </span>
              {t.byline && <span className="mt-0.5 text-xs italic text-white/80">{t.byline}</span>}
            </span>
          </h1>
          <p className="mx-auto mt-10 max-w-md text-balance text-center text-lg text-white/95">{t.intro}</p>
        </div>
      </header>

      <main className="relative z-10 mx-auto -mt-10 flex w-full max-w-xl flex-1 flex-col gap-8 px-4 pb-10">
        {/* Search card */}
        <div className="rounded-[28px] bg-card p-2 shadow-2xl shadow-black/25 ring-1 ring-black/5">
          <form
            className="flex flex-col"
            onSubmit={(e) => {
              e.preventDefault();
              aroundMe();
            }}
          >
            {/* Step 1: free-text wish */}
            <div className="flex flex-col gap-3 px-4 pb-5 pt-5">
              <label htmlFor="question" className="flex items-baseline justify-between gap-3">
                <span className="font-display text-2xl font-bold tracking-tight">{t.wish}</span>
                <span className="text-sm text-ink-soft">{t.optional}</span>
              </label>
              <div className="group relative">
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-lg text-ink-soft"
                >
                  ✨
                </span>
                <input
                  id="question"
                  type="text"
                  maxLength={500}
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  placeholder={t.wishPlaceholder}
                  className="min-h-14 w-full rounded-2xl border-2 border-transparent bg-paper pl-12 pr-4 text-base text-ink transition-colors placeholder:text-ink-soft/80 hover:border-line focus:border-terracotta focus:bg-card"
                />
              </div>
            </div>

            {/* Step 2: category, as a row of pills */}
            <fieldset className="border-t border-line px-4 pb-5 pt-4">
              <legend className="sr-only">{t.category}</legend>
              <p aria-hidden="true" className="mb-3 text-xs font-semibold uppercase tracking-[0.16em] text-ink-soft">
                {t.category}
              </p>
              <div className="flex flex-wrap gap-2">
                {CATEGORIES.map((c) => {
                  const active = category === c.value;
                  return (
                    <label
                      key={c.value}
                      className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-full py-1.5 pl-1.5 pr-4 text-[15px] font-semibold transition-all has-[:focus-visible]:outline has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-blue-600 ${
                        active
                          ? "bg-ink text-paper shadow-md"
                          : "bg-paper text-ink ring-1 ring-line hover:bg-sand"
                      }`}
                    >
                      <input
                        type="radio"
                        name="category"
                        value={c.value}
                        checked={active}
                        onChange={() => setCategory(c.value)}
                        className="sr-only"
                      />
                      <span
                        aria-hidden="true"
                        className={`flex h-8 w-8 items-center justify-center rounded-full text-base ${
                          active ? "bg-paper/15" : "bg-card"
                        }`}
                      >
                        {c.icon}
                      </span>
                      {t.categories[c.value]}
                    </label>
                  );
                })}
              </div>
            </fieldset>

            {/* Step 3: go */}
            <button
              type="submit"
              disabled={busy}
              className="group flex min-h-16 items-center justify-between gap-3 rounded-[22px] bg-gradient-to-r from-terracotta to-[#c2571f] py-2 pl-6 pr-2 text-left text-lg font-bold text-white shadow-lg shadow-terracotta/30 transition-all hover:shadow-xl hover:brightness-110 disabled:opacity-70"
            >
              <span className="flex flex-col leading-tight">
                {busy ? t.searching : t.find}
                <span className="text-sm font-medium text-white/85">{t.aroundYou}</span>
              </span>
              <span
                aria-hidden="true"
                className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/20 text-xl transition-transform group-hover:translate-x-0.5 ${
                  busy ? "motion-safe:animate-pulse" : ""
                }`}
              >
                {busy ? "⏳" : "→"}
              </span>
            </button>
          </form>

          {manual && (
            <form onSubmit={searchPlace} className="mt-3 flex flex-col gap-2 rounded-[22px] bg-sand p-4">
              <label htmlFor="place" className="font-medium">
                {t.placeLabel}
              </label>
              <div className="flex gap-2">
                <input
                  id="place"
                  type="text"
                  required
                  minLength={2}
                  maxLength={200}
                  value={place}
                  onChange={(e) => setPlace(e.target.value)}
                  placeholder={t.placePlaceholder}
                  className="min-h-12 min-w-0 flex-1 rounded-xl border border-line bg-card px-4 text-base text-ink placeholder:text-ink-soft/80"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="min-h-12 shrink-0 rounded-xl bg-ink px-4 font-semibold text-paper disabled:opacity-70"
                >
                  {t.searchHere}
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Results */}
        <section aria-live="polite" aria-busy={busy} className="flex flex-col gap-4">
          {error && (
            <p role="alert" className="rounded-2xl border border-rose-300 bg-rose-50 px-4 py-3 text-rose-900 dark:border-rose-900 dark:bg-rose-950 dark:text-rose-100">
              {error}
            </p>
          )}

          {busy && (
            <>
              <p className={`font-display text-xl ${onPhoto}`}>{status === "locating" ? t.locating : t.loading}</p>
              {[0, 1, 2].map((i) => (
                <div key={i} aria-hidden="true" className="h-36 rounded-3xl border border-line bg-card motion-safe:animate-pulse" />
              ))}
            </>
          )}

          {status === "done" && answer && (
            <>
              <div className="flex flex-col gap-3">
                <h2 className={`font-display text-3xl font-semibold ${onPhoto}`}>
                  {answer.results.length > 0 ? t.ideas : t.noIdeas}
                </h2>
                <div className="flex flex-wrap gap-2 text-sm">
                  {answer.weather && (
                    <span className="rounded-full bg-sand px-3 py-1.5 text-ink">
                      <span aria-hidden="true">{weatherIcon(answer.weather.label)} </span>
                      {t.weather}{t.colon} {answer.weather.label}, {answer.weather.temperature} °C
                    </span>
                  )}
                  <span className="rounded-full bg-sand px-3 py-1.5 text-ink">
                    <span aria-hidden="true">🧭 </span>
                    {t.radius}{t.colon} {fmt(answer.radius)}
                  </span>
                </div>
              </div>

              {answer.message && (
                <p className="rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-amber-950 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-100">
                  {answer.message}
                </p>
              )}

              <ol className="flex flex-col gap-4">
                {answer.results.map((r, i) => {
                  const badge = accessBadge(r.wheelchair, t);
                  const dist = fmt(r.distance);
                  return (
                    <li key={r.id} className="card-in" style={{ animationDelay: `${i * 80}ms` }}>
                      <article className="relative flex flex-col gap-4 overflow-hidden rounded-3xl border border-line bg-card p-5 shadow-sm">
                        <div className="flex items-start gap-4">
                          <span
                            aria-hidden="true"
                            className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-sand text-3xl"
                          >
                            {kindIcon(r.kind)}
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-medium uppercase tracking-wider text-terracotta dark:text-orange-300">
                              N° {i + 1} · {r.kind}
                            </p>
                            <h3 className="mt-0.5 font-display text-2xl font-semibold leading-snug">{r.name}</h3>
                            <p className="mt-1 text-ink-soft">
                              {dist} · {t.walk(walkingMinutes(r.distance))}
                            </p>
                          </div>
                          <button
                            type="button"
                            aria-pressed={favoriteIds.has(r.id)}
                            title={favoriteIds.has(r.id) ? t.removeFavorite : t.addFavorite}
                            onClick={() => toggleFavorite(r)}
                            className={`flex min-h-11 shrink-0 items-center gap-1.5 rounded-full px-3 text-sm font-semibold transition-colors ${
                              favoriteIds.has(r.id)
                                ? "bg-terracotta text-white hover:bg-terracotta-dark"
                                : "bg-paper text-ink ring-1 ring-line hover:bg-sand"
                            }`}
                          >
                            <span aria-hidden="true" className="text-lg leading-none">
                              {favoriteIds.has(r.id) ? "♥" : "♡"}
                            </span>
                            {t.saved}
                            <span className="sr-only"> {r.name}</span>
                          </button>
                        </div>

                        <p className="border-l-4 border-terracotta pl-4 text-[17px] leading-relaxed">{r.reason}</p>

                        <div className="flex flex-wrap gap-2 text-sm">
                          <span className={`rounded-full px-3 py-1 ${badge.className}`}>{badge.text}</span>
                          {r.openingHours && (
                            <span className="rounded-full bg-sand px-3 py-1 text-ink">
                              <span aria-hidden="true">🕒 </span>
                              {r.openingHours}
                            </span>
                          )}
                        </div>

                        <a
                          href={routeUrl(r.lat, r.lon)}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => routeClicked(r.id)}
                          className="inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-sage px-4 font-semibold text-white transition-colors hover:bg-sage-dark"
                        >
                          <span aria-hidden="true">🚶</span>
                          {t.route}
                          <span className="sr-only">
                            {" "}
                            {t.routeTo} {r.name}
                          </span>{" "}
                          · {dist}
                          <span className="sr-only"> {t.opensMaps}</span>
                        </a>
                      </article>
                    </li>
                  );
                })}
              </ol>
            </>
          )}
        </section>

        {/* Favourites, kept on this device */}
        {favorites.length > 0 && (
          <section aria-labelledby="favorites-title" className="rounded-3xl bg-card p-5 shadow-lg shadow-black/15 ring-1 ring-black/5">
            <h2 id="favorites-title" className="flex items-center gap-2 font-display text-2xl font-bold tracking-tight">
              <span aria-hidden="true" className="text-terracotta">♥</span>
              {t.favorites}
              <span className="text-lg font-semibold text-ink-soft">({favorites.length})</span>
            </h2>
            <p className="mt-1 text-sm text-ink-soft">{t.favoritesNote}</p>
            <ul className="mt-3 flex flex-col divide-y divide-line">
              {favorites.map((f) => (
                <li key={f.id} className="flex flex-wrap items-center gap-3 py-3">
                  <span aria-hidden="true" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-sand text-2xl">
                    {kindIcon(f.kind)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold leading-snug">{f.name}</p>
                    <p className="text-sm text-ink-soft">{f.kind}</p>
                  </div>
                  <div className="flex gap-2">
                    <a
                      href={routeUrl(f.lat, f.lon)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-sage px-3 text-sm font-semibold text-white hover:bg-sage-dark"
                    >
                      <span aria-hidden="true">🚶</span>
                      {t.route}
                      <span className="sr-only">
                        {" "}
                        {t.routeTo} {f.name} {t.opensMaps}
                      </span>
                    </a>
                    <button
                      type="button"
                      onClick={() => removeFavorite(f.id)}
                      className="min-h-11 rounded-xl px-3 text-sm font-semibold text-ink ring-1 ring-line hover:bg-sand"
                    >
                      {t.remove}
                      <span className="sr-only"> {f.name}</span>
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}
      </main>

      <footer
        className={`px-4 py-6 text-sm ${
          hero === "photos" ? "bg-black/55 text-white/90 backdrop-blur-sm" : "bg-terracotta-dark/85 text-white/90"
        }`}
      >
        <p className="mx-auto max-w-xl">{t.privacy}</p>
        {hero === "photos" && (
          <p className="mx-auto mt-2 max-w-xl">
            {t.photoCredits}{" "}
            {PHOTOS.map((p, i) => (
              <span key={p.src}>
                <a href={p.page} target="_blank" rel="noopener noreferrer" className="underline">
                  {p.author}
                </a>
                {i < PHOTOS.length - 1 ? ", " : " "}
              </span>
            ))}
            {t.on}{" "}
            <a href="https://unsplash.com" target="_blank" rel="noopener noreferrer" className="underline">
              Unsplash
            </a>
            .
          </p>
        )}
      </footer>
    </div>
  );
}
