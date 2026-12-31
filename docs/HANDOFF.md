# Handoff — 2026-12-30

## Done this session
- Replaced the session-1 scaffold (hardcoded statistics, keyword "AI", fake "Live" badge, dead buttons) with a working MVP.
- Data pipeline (`backend/pipeline`): OSM drive graph + features, Overture buildings (174,140) and places, Copernicus DEM,
  WorldPop 2000–2020, GeoNames → derived zones/flood/access/traffic attributes → `data/patna.duckdb`.
- API (`backend/atlas`): vector tiles, layers, inspection, search, Open-Meteo weather/CAMS air (cached, stale fallback),
  ERA5 rainfall history, flood vulnerability, accessibility, synthetic traffic, four simulations + site search, scenarios,
  time machine, alerts, reports, data-source registry, ATLAS AI (8 tools; LLM or rule mode).
- UI (`frontend/src`): globe intro → city flight, command centre, 12 modules, inspector, layer/mode controls, legends,
  data-kind badges everywhere, responsive drawers.
- Tests: 49 backend tests pass; frontend typecheck, lint (0 errors), build and style validation pass; `npm run e2e` passes
  (13 screenshots in `data/screenshots/`, rendered with software WebGL).
- Docs: AGENTS, PLAN, DECISIONS, ARCHITECTURE, DATA_SOURCES, DATABASE, MODELS, DEMO, DEPLOYMENT, PRODUCT_BRIEF, README.

## Half-finished
- LLM mode is implemented (`ai/llm.py`) but never called: no API key. Model IDs in `.env.example` are examples; confirm current ones.
- PostGIS: schema + `scripts/load_postgis.py` written, not run (no PostGIS server). API still reads DuckDB.
- Docker files written, not built (Docker not installed).
- Simulation Lab compares baseline/simulated with a toggle, not a side-by-side split map.

## Next
1. Add an LLM key, run the AI demo questions, check answers cite only tool figures.
2. OpenAQ client for CPCB stations (needs the user's free key) → real AQ hotspots in Environment mode.
3. Validate the flood index against cited observed waterlogging (e.g. Sept 2019 reports); revisit weights.
4. Switch `SpatialStore` to PostGIS behind the same interface; run the Docker stack.
5. Split-screen compare view; mobile pass on devices; second city config.

## Known issues
- Disk on the dev machine was 99–100% full; a pip install failed once. ~2.6 GB sits in `~/.npm` cache.
- An automatic committer (not the agent) commits and pushes this repo; it pushed generated files (`data/patna.duckdb`
  64 MB, ops DB, logs, screenshots) to `origin/feature/mvp-platform` before `.gitignore` covered them. They are now
  untracked but remain in that branch's history; squash before merging if history size matters.
- `origin/main` still tracks `frontend/node_modules` and `backend/venv` from session 1; this branch untracks them.
- Building heights: 174,075 of 174,140 use the assumed 2-floor default, so the skyline is flat by design.
- Traffic is synthetic; AQ is one ~45 km model cell; OSM/Overture facility coverage is incomplete (2 fire stations).
- pandas FutureWarning remains in `pipeline/derive.py` area aggregation (harmless).
- Servers started this session: backend `uvicorn atlas.main:app` on :8000, frontend `vite` on :3000.
