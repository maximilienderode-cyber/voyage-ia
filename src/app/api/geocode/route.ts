// Fallback when the traveller refuses GPS: turn a typed neighbourhood into coordinates (Nominatim / OSM).
import { NextResponse } from "next/server";

export const runtime = "nodejs";

export async function GET(req: Request) {
  const params = new URL(req.url).searchParams;
  const q = params.get("q")?.trim() ?? "";
  const en = params.get("lang") === "en";
  if (q.length < 2 || q.length > 200) {
    return NextResponse.json(
      { error: en ? "Type a neighbourhood or an address." : "Tapez un quartier ou une adresse." },
      { status: 400 },
    );
  }
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(q)}`,
      { headers: { "User-Agent": "voyage-ia-poc/0.1" }, signal: AbortSignal.timeout(8000) },
    );
    const json = (await res.json()) as { lat: string; lon: string; display_name: string }[];
    if (!res.ok || json.length === 0) {
      return NextResponse.json(
        { error: en ? "Place not found. Try adding the city name." : "Lieu introuvable. Essayez avec le nom de la ville." },
        { status: 404 },
      );
    }
    return NextResponse.json({
      lat: Number(json[0].lat),
      lon: Number(json[0].lon),
      label: json[0].display_name,
    });
  } catch {
    return NextResponse.json(
      { error: en ? "Address search is unavailable. Try again." : "Recherche d'adresse indisponible. Réessayez." },
      { status: 503 },
    );
  }
}
