// Real places around a position, from OpenStreetMap (Overpass API).
// The AI step can only choose among these places: it never invents one.

export const CATEGORIES = [
  "all",
  "eat",
  "visit",
  "walk",
  "view",
  "night",
  "culture",
  "family",
  "market",
  "beach",
  "sweet",
] as const;
export type Category = (typeof CATEGORIES)[number];

export type Place = {
  id: string;
  name: string;
  kind: string; // French label
  rawKind: string; // OpenStreetMap value, e.g. "museum"
  lat: number;
  lon: number;
  distance: number; // metres, as the crow flies
  openingHours?: string;
  wheelchair?: string;
  cuisine?: string;
};

const KIND_LABELS: Record<string, string> = {
  restaurant: "Restaurant",
  cafe: "Café",
  bar: "Bar",
  pub: "Pub",
  fast_food: "Restauration rapide",
  ice_cream: "Glacier",
  museum: "Musée",
  attraction: "Attraction",
  viewpoint: "Point de vue",
  gallery: "Galerie",
  park: "Parc",
  garden: "Jardin",
  monument: "Monument",
  castle: "Château",
  memorial: "Mémorial",
  ruins: "Ruines",
  nightclub: "Boîte de nuit",
  biergarten: "Biergarten",
  theatre: "Théâtre",
  cinema: "Cinéma",
  arts_centre: "Centre d'art",
  zoo: "Zoo",
  aquarium: "Aquarium",
  theme_park: "Parc d'attractions",
  playground: "Aire de jeux",
  marketplace: "Marché",
  mall: "Centre commercial",
  beach: "Plage",
  bakery: "Boulangerie",
  pastry: "Pâtisserie",
  confectionery: "Confiserie",
  chocolate: "Chocolatier",
};

const KIND_LABELS_EN: Record<string, string> = {
  restaurant: "Restaurant",
  cafe: "Café",
  bar: "Bar",
  pub: "Pub",
  fast_food: "Fast food",
  ice_cream: "Ice cream",
  museum: "Museum",
  attraction: "Attraction",
  viewpoint: "Viewpoint",
  gallery: "Gallery",
  park: "Park",
  garden: "Garden",
  monument: "Monument",
  castle: "Castle",
  memorial: "Memorial",
  ruins: "Ruins",
  nightclub: "Nightclub",
  biergarten: "Beer garden",
  theatre: "Theatre",
  cinema: "Cinema",
  arts_centre: "Arts centre",
  zoo: "Zoo",
  aquarium: "Aquarium",
  theme_park: "Theme park",
  playground: "Playground",
  marketplace: "Market",
  mall: "Shopping centre",
  beach: "Beach",
  bakery: "Bakery",
  pastry: "Patisserie",
  confectionery: "Lolly shop",
  chocolate: "Chocolate shop",
};

/** Place type in the traveller's language. */
export function kindLabel(p: Place, lang: string): string {
  return lang.startsWith("en") ? (KIND_LABELS_EN[p.rawKind] ?? p.rawKind) : p.kind;
}

const EAT = ['nwr["amenity"~"^(restaurant|cafe|bar|pub|fast_food|ice_cream)$"]["name"]'];
const VISIT = [
  'nwr["tourism"~"^(museum|attraction|viewpoint|gallery)$"]["name"]',
  'nwr["historic"~"^(monument|castle|memorial|ruins)$"]["name"]',
];
const WALK = ['nwr["leisure"~"^(park|garden)$"]["name"]', 'nwr["tourism"="viewpoint"]["name"]'];

const EXTRA: Partial<Record<Category, string[]>> = {
  view: ['nwr["tourism"="viewpoint"]["name"]'],
  night: ['nwr["amenity"~"^(bar|pub|nightclub|biergarten)$"]["name"]'],
  culture: [
    'nwr["amenity"~"^(theatre|cinema|arts_centre)$"]["name"]',
    'nwr["tourism"="gallery"]["name"]',
  ],
  family: [
    'nwr["tourism"~"^(zoo|aquarium|theme_park)$"]["name"]',
    'nwr["leisure"="playground"]["name"]',
  ],
  market: ['nwr["amenity"="marketplace"]["name"]', 'nwr["shop"="mall"]["name"]'],
  beach: ['nwr["natural"="beach"]["name"]'],
  sweet: [
    'nwr["amenity"="ice_cream"]["name"]',
    'nwr["shop"~"^(bakery|pastry|confectionery|chocolate)$"]["name"]',
  ],
};

function selectors(category: Category): string[] {
  if (category === "eat") return EAT;
  if (category === "visit") return VISIT;
  if (category === "walk") return WALK;
  if (category === "all") return [...EAT, ...VISIT, ...WALK];
  return EXTRA[category] ?? [];
}

const ENDPOINTS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.private.coffee/api/interpreter",
];

export function distanceMetres(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(a)));
}

type OverpassElement = {
  type: string;
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
};

async function queryOverpass(query: string): Promise<OverpassElement[]> {
  let lastError: unknown = null;
  for (const url of ENDPOINTS) {
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          Accept: "application/json",
          "User-Agent": "voyage-ia-poc/0.1",
        },
        body: "data=" + encodeURIComponent(query),
        signal: AbortSignal.timeout(10000),
      });
      if (!res.ok) throw new Error(`Overpass ${res.status}`);
      const json = (await res.json()) as { elements?: OverpassElement[] };
      return json.elements ?? [];
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError ?? new Error("Overpass unavailable");
}

async function placesWithin(lat: number, lon: number, radius: number, category: Category): Promise<Place[]> {
  const parts = selectors(category)
    .map((s) => `${s}(around:${radius},${lat},${lon});`)
    .join("");
  const query = `[out:json][timeout:20];(${parts});out center tags 300;`;
  const elements = await queryOverpass(query);

  const seen = new Set<string>();
  const places: Place[] = [];
  for (const el of elements) {
    const tags = el.tags ?? {};
    const pLat = el.lat ?? el.center?.lat;
    const pLon = el.lon ?? el.center?.lon;
    if (!tags.name || pLat === undefined || pLon === undefined) continue;
    const key = `${tags.name}|${pLat.toFixed(4)}|${pLon.toFixed(4)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const rawKind =
      tags.amenity ?? tags.tourism ?? tags.leisure ?? tags.historic ?? tags.shop ?? tags.natural ?? "lieu";
    places.push({
      id: `${el.type[0]}${el.id}`,
      name: tags.name,
      kind: KIND_LABELS[rawKind] ?? rawKind,
      rawKind,
      lat: pLat,
      lon: pLon,
      distance: distanceMetres(lat, lon, pLat, pLon),
      openingHours: tags.opening_hours,
      wheelchair: tags.wheelchair,
      cuisine: tags.cuisine,
    });
  }
  return places.sort((a, b) => a.distance - b.distance);
}

// --- Nominatim (OSM search) provider -------------------------------------------------
// Pivot on build day: the public Overpass instance answered in 30-40 s or with 502 errors.
// Nominatim returns the same OSM places (with opening_hours and wheelchair tags) in < 1 s.
// Usage policy: at most 1 request per second, so the searches run one after the other.

const NOMINATIM_TERMS: Record<Category, string[]> = {
  eat: ["restaurant", "cafe", "bar"],
  visit: ["museum", "attraction", "monument"],
  walk: ["park", "garden", "viewpoint"],
  view: ["viewpoint"],
  night: ["bar", "pub", "nightclub"],
  culture: ["theatre", "cinema", "gallery"],
  family: ["playground", "zoo", "aquarium"],
  market: ["marketplace", "mall"],
  beach: ["beach"],
  sweet: ["ice cream", "bakery", "pastry"],
  all: ["restaurant", "cafe", "museum", "park"],
};

const PLACE_CLASSES = new Set(["amenity", "tourism", "leisure", "historic", "shop", "natural"]);

// Text search also matches names (a bar called "l'Aquarium"): keep only the right kinds of place.
const ALLOWED_TYPES: Partial<Record<Category, Set<string>>> = {
  view: new Set(["viewpoint"]),
  night: new Set(["bar", "pub", "nightclub", "biergarten"]),
  culture: new Set(["theatre", "cinema", "arts_centre", "gallery"]),
  family: new Set(["zoo", "aquarium", "theme_park", "playground"]),
  market: new Set(["marketplace", "mall"]),
  beach: new Set(["beach"]),
  sweet: new Set(["ice_cream", "bakery", "pastry", "confectionery", "chocolate"]),
};

type NominatimResult = {
  osm_type: string;
  osm_id: number;
  lat: string;
  lon: string;
  category: string;
  type: string;
  name: string;
  extratags?: Record<string, string> | null;
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function nominatimWithin(lat: number, lon: number, radius: number, category: Category): Promise<Place[]> {
  const dLat = radius / 111_000;
  const dLon = radius / (111_000 * Math.cos((lat * Math.PI) / 180));
  const viewbox = [lon - dLon, lat + dLat, lon + dLon, lat - dLat].map((n) => n.toFixed(6)).join(",");

  const seen = new Set<string>();
  const places: Place[] = [];
  let failures = 0;
  const terms = NOMINATIM_TERMS[category];
  const allowed = ALLOWED_TYPES[category];
  for (const [i, term] of terms.entries()) {
    if (i > 0) await sleep(1000);
    try {
      const url =
        `https://nominatim.openstreetmap.org/search?format=jsonv2&bounded=1&limit=40&extratags=1` +
        `&viewbox=${viewbox}&q=${encodeURIComponent(term)}`;
      const res = await fetch(url, {
        headers: { "User-Agent": "voyage-ia-poc/0.1" },
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) throw new Error(`Nominatim ${res.status}`);
      const rows = (await res.json()) as NominatimResult[];
      for (const r of rows) {
        if (!r.name || !PLACE_CLASSES.has(r.category)) continue;
        if (allowed && !allowed.has(r.type)) continue;
        const id = `${r.osm_type[0]}${r.osm_id}`;
        if (seen.has(id)) continue;
        seen.add(id);
        const pLat = Number(r.lat);
        const pLon = Number(r.lon);
        const distance = distanceMetres(lat, lon, pLat, pLon);
        if (distance > radius) continue;
        const tags = r.extratags ?? {};
        places.push({
          id,
          name: r.name,
          kind: KIND_LABELS[r.type] ?? r.type,
          rawKind: r.type,
          lat: pLat,
          lon: pLon,
          distance,
          openingHours: tags.opening_hours,
          wheelchair: tags.wheelchair,
          cuisine: tags.cuisine,
        });
      }
    } catch (err) {
      failures++;
      console.error("[places] Nominatim search failed", term, err);
    }
  }
  if (failures === terms.length) throw new Error("Nominatim unavailable");
  return places.sort((a, b) => a.distance - b.distance);
}

async function search(lat: number, lon: number, radius: number, category: Category): Promise<Place[]> {
  try {
    return await nominatimWithin(lat, lon, radius, category);
  } catch (err) {
    console.error("[places] falling back to Overpass", err);
    return placesWithin(lat, lon, radius, category);
  }
}

/** Up to 30 nearest named places; widens from 1 km to 3 km when fewer than 3 are found. */
export async function fetchPlaces(
  lat: number,
  lon: number,
  category: Category,
): Promise<{ places: Place[]; radius: number }> {
  let radius = 1000;
  let places = await search(lat, lon, radius, category);
  if (places.length < 3) {
    radius = 3000;
    places = await search(lat, lon, radius, category);
  }
  return { places: places.slice(0, 30), radius };
}
