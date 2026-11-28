# BioLoop

AI-assisted feedstock network that keeps compressed-biogas (CBG) plants full and stable.

> India has a CBG blending mandate but plants run under capacity for lack of reliable feedstock. BioLoop keeps digesters full and stable.

**Live demo:** https://bioloop-706776399496.asia-south1.run.app

## What it does

- **AI triage:** Gemini Vision flags plastic, glass and inerts in batch photos; batches are graded by energy value (A high-yield, B blend-grade, C compost-only).
- **Blending assignment:** each batch goes to the CBG plant where it adds the most value: gas value − haul cost + how far it pulls the digester's C:N ratio toward the stable 20–30 band + spare capacity.
- **EV routing:** greedy nearest-neighbour routes from a depot, one truck per grade and plant, most urgent pickups first. A trip is held until gas + blending value covers its haul cost.
- **Impact dashboard:** plant utilisation, CBG produced, LPG-equivalent displaced, landfill CH₄ avoided, and each plant's C:N gap.

The demo is set in Vijayawada, Andhra Pradesh. Localities are real; plants, volumes and feedstock lab values are illustrative seed data.

## Run locally

```bash
npm install
npm run dev
```

Optional: paste a Gemini API key into the demo controls for live photo grading. Without one, grading falls back to rules. The key is kept only in the browser's session storage.

## Project layout

| Path | Purpose |
|---|---|
| `src/config/constants.js` | Every yield, price and emission factor, with sources |
| `src/lib/grading.js` | Energy-value grading, contamination, CBG and CO₂e per batch, Gemini call |
| `src/lib/blending.js` | C:N from carbon/nitrogen totals, pull toward band, corrective need |
| `src/lib/routing.js` | Plant scoring, greedy EV routing, trip-hold economics, KPIs |
| `src/data/seed.js` | Demo locations and batches |
| `src/data/ap-boundary.json` | Andhra Pradesh boundary (© OpenStreetMap contributors, ODbL) |

## Deploy

Static build served by nginx on Google Cloud Run:

```bash
gcloud run deploy bioloop --source . --region asia-south1 --allow-unauthenticated
```

## Tech

React 19, Vite 8, Tailwind CSS v4, Leaflet + OpenStreetMap, Google Gemini 2.5 Flash, Google Cloud Run.
