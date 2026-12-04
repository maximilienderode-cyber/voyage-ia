# AIV – Assistant IA de voyage (POC)

Web app mobile : le voyageur appuie sur « Autour de moi » et reçoit 3 lieux ouverts près de lui, choisis par Claude **parmi de vrais lieux OpenStreetMap**, avec une raison courte et un lien d'itinéraire Google Maps.

## Golden path

Ouvrir l'app → « Trouver 3 lieux autour de moi » → 3 cartes en moins de 10 s → « Itinéraire vers … ».

## Architecture

| Étape | Code |
| --- | --- |
| Page mobile, GPS, saisie manuelle si refus | `src/app/page.tsx` |
| Validation de l'entrée + limite 10 req/min | `src/app/api/recommend/route.ts` |
| Lieux réels (Nominatim, repli Overpass), rayon 1 km puis 3 km | `src/lib/places.ts` |
| Météo (Open-Meteo, sans clé) | `src/lib/weather.ts` |
| Étape IA : Claude, sortie JSON, id contrôlés, 1 nouvel essai | `src/lib/ai.ts` |
| Repli : les 3 lieux les plus proches | `src/app/api/recommend/route.ts` |
| Logs KPI (console + Supabase optionnel) | `src/lib/log.ts`, `supabase/schema.sql` |

## Lancer en local

```powershell
npm install
Copy-Item .env.example .env.local   # puis mettre votre clé ANTHROPIC_API_KEY dans .env.local
npm run dev
```

Sans clé, l'app marche quand même en mode repli (3 lieux les plus proches).

## Déployer sur Vercel

```powershell
npx vercel login
npx vercel --prod
```

Puis dans Vercel → Project → Settings → Environment Variables : ajouter `ANTHROPIC_API_KEY` (et, en option, `CLAUDE_MODEL`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`), et relancer `npx vercel --prod`.
