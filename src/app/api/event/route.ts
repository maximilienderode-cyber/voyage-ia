// Client-side KPI events (e.g. the traveller opened a route).
import { NextResponse } from "next/server";
import { z } from "zod";
import { logRow } from "@/lib/log";

export const runtime = "nodejs";

const Event = z.object({
  type: z.enum(["route_clicked", "gps_refused"]),
  sessionId: z.string().max(64),
  placeId: z.string().max(32).optional(),
});

export async function POST(req: Request) {
  try {
    const raw = await req.text();
    const e = Event.parse(JSON.parse(raw));
    await logRow("events", {
      session_id: e.sessionId,
      type: e.type,
      place_id: e.placeId ?? null,
      created_at: new Date().toISOString(),
    });
    return new NextResponse(null, { status: 204 });
  } catch {
    return NextResponse.json({ error: "invalid event" }, { status: 400 });
  }
}
