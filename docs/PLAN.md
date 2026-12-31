# Roadmap

`[x]` done · `[ ]` open · **▶ current milestone**

## Phase 0 — Environment and planning
- [x] Inspect machine (Node 22, Python 3.9, PG16 without PostGIS access, no Docker, Chrome, ~1–3 GB free disk)
- [x] Verify providers (Overpass, Overture S3, Copernicus DEM, WorldPop, GeoNames, Open-Meteo, OpenFreeMap)
- [x] Architecture and decisions (docs/ARCHITECTURE.md, docs/DECISIONS.md)

## Phase 1 — First digital city
- [x] City config system (`config/cities/patna.json`)
- [x] Pipeline: OSM graph + features, Overture buildings/places, DEM, WorldPop, GeoNames → derive → DuckDB
- [x] Vector tiles from the spatial DB; 3D buildings, roads, water, green, rail
- [x] Selection and inspection of buildings, roads, zones, facilities; search; 2D/3D; camera controls; fullscreen
- [x] Design system and command-centre layout

## Phase 2 — Urban intelligence
- [x] Weather and CAMS air quality with NAQI estimate, caching, stale fallback, recorded observations
- [x] Facilities from OSM + Overture Places; infrastructure mode
- [x] Synthetic traffic model (labelled)
- [x] Data-source registry and alerts from explicit rules

## Phase 3 — ATLAS AI
- [x] Orchestrator + 8 tools, map actions, evidence panel, rule-based mode
- [x] LLM mode (Anthropic / OpenAI tool calling) — code path written; **not exercised: no API key yet**

## Phase 4 — Predictive and analytical
- [x] Flood vulnerability (river + rainfall sub-indices, factor breakdown, exposure)
- [x] Accessibility (network drive time / distance, coverage, underserved areas, area comparison)
- [x] ERA5 rainfall history; population history 2000–2020
- [ ] Validate flood index against observed waterlogging (needs a cited event dataset)

## Phase 5 — Simulation Lab
- [x] Road closure, rainfall (with scenario sweep), population growth, new infrastructure, candidate-site search
- [x] Baseline vs simulated toggle, numeric comparisons, saved scenarios

## Phase 6 — Advanced experience
- [x] City Time Machine (WorldPop 2000–2020 + hypothetical 2030–2040)
- [x] Reports (Markdown download / print)
- [ ] Side-by-side split view for baseline/simulated maps (currently a toggle)

## ▶ Phase 7 — Polish, data upgrades, deployment
- [x] Backend tests (49), frontend typecheck/lint/build, style validation, browser E2E with screenshots
- [x] Docs: architecture, data sources, database, models, demo, deployment
- [x] Realistic 3D city: Open Buildings 2.5D heights (87%), Sentinel-2 ground, daylight light/sky, contact shadows
- [x] UI pass: intro without overlapping headings at any size, night-side globe, grouped icon sidebar, HUD, mode dock
- [x] Work moved to `main` (feature branch merged); generated files untracked on `main`
- [ ] Licence the EOxCloudless imagery or switch to the CC BY 2017 layer before any commercial use
- [ ] Add an LLM key and test LLM mode end to end
- [ ] OpenAQ station data (needs free account key) and real AQ hotspots
- [ ] Move the API's SpatialStore to PostGIS (schema + loader ready, untested here)
- [ ] Build and run the Docker images on a machine with Docker
- [ ] Traffic feed (TomTom/HERE free tier, needs account) to replace the synthetic model
- [ ] Mobile layout pass on real devices; accessibility audit (keyboard focus order, contrast in charts)
- [ ] Second city via a new `config/cities/*.json` to prove multi-city support
