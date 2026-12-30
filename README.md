# Sketch to 3D

One installable web app (Android tablet, Android phone, Windows PC) for sketching and seeing things in 3D.
The start screen picks a mode. **Site and house** works now; Interior, Parts and DIY, and Freestyle plug in later through `src/modes/registry.ts`.

## Site and house
- Add a plot three ways: type the side lengths (from a survey plan), trace a plan photo (set its size from one known length, tap the corners), or draw it.
- Tap any side to type its exact length; drag corners to adjust.
- Pick from ready models: 6 houses, trees and plants (incl. orchard, hedge), outdoor (pool, pergola, car park, carport, driveway, patio, garden bed, dig area, water tank, cottage), walls (none, low, full, palisade) and a gate.
- Plan, Split and 3D views; Walk around at eye level.
- Export: GLB (best for Claude), OBJ, STL, plan PNG, and **Render prompt** (4 views + a ready prompt for realistic renders).

## Run
```
npm install
npm run dev      # local
npm test         # unit and screen tests
npm run build    # static site in dist/
```

## Data
Sketches save on the device (IndexedDB) and work offline. Cloud sync uses Supabase when `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` are set at build time; the table and its owner-only rules are in `supabase/schema.sql`.

## Deploy
`dist/` is a static site (relative paths), so any static host works, such as GitHub Pages.
