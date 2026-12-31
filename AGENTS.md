# ATLAS — agent guide

Urban digital twin of central Patna: React + MapLibre client, FastAPI analytics API, Python data pipeline,
DuckDB-spatial city database (PostGIS schema prepared). Product brief: `docs/PRODUCT_BRIEF.md`.

## Stack
- Frontend: React 18, TypeScript, Vite 5, Tailwind 3, MapLibre GL 5 (globe + 3D), Recharts, Framer Motion, Zustand, React Query.
- Backend: Python 3.9 (system), FastAPI, GeoPandas/Shapely, NetworkX + OSMnx, DuckDB spatial (vector tiles via ST_AsMVT), SQLite ops store.
- Data: Overture buildings/places, OpenStreetMap, Google Open Buildings 2.5D heights, Copernicus GLO-30 DEM, WorldPop, GeoNames,
  Open-Meteo (weather, CAMS air, ERA5). Display imagery: EOxCloudless 2023 Sentinel-2 (non-commercial), NASA GIBS Black Marble.

## Run
```bash
cd backend && python3 -m venv venv && venv/bin/pip install -r requirements.txt
venv/bin/python -m pipeline --city patna --steps all     # ~10 min, needs network; writes data/
venv/bin/uvicorn atlas.main:app --port 8000               # API on :8000
cd frontend && npm install && npm run dev                 # UI on :3000 (proxies /api)
```

## Test and lint
- Backend: `cd backend && venv/bin/python -m pytest -q` (API tests skip if data/patna.duckdb is missing).
- Frontend: `npm run typecheck`, `npm run lint`, `npm run build`, `npm run validate:style` (map style spec check).
- End-to-end: with both servers running, `npm run e2e` (installed Chrome; screenshots to data/screenshots/).

## Layout
- `backend/atlas/` API: `api.py` routes, `runtime.py` in-memory city, `services/` (flood, access, routing, traffic, environment, insight, tiles, sources), `ai/` (tools, orchestrator, llm).
- `backend/pipeline/` acquisition → derive → load. `config/cities/*.json` city configs. `db/postgis/` production schema.
- `frontend/src/` `map/` (style, modes, canvas), `modules/` (one panel per sidebar item), `components/`, `lib/` (api, store, format).
- `data/` (gitignored) raw/, processed/, `<city>.duckdb`, `atlas_ops.sqlite`, logs/.

## Conventions
- Data authenticity is a hard rule: every analytical response carries `meta.kind` (observed, modelled, forecast, reference,
  estimated, synthetic, hypothetical) plus sources, assumptions and limitations; the UI shows it with `KindBadge`/`MetaFooter`.
  Never fabricate values, never label model data as live, never present the flood index as a forecast.
- Python 3.9: use `Optional[...]`/`List[...]` in Pydantic models; return `SafeJSON` from routes (NaN and NumPy safe).
- No city specifics in code: read `rt.city` (config) instead of hardcoding Patna.
- Map: layers live in `map/style.ts`; per-mode paint/visibility in `map/modes.ts`; state flows store → `MapCanvas` effects.
- Keep secrets in `backend/.env` only; the browser never sees API keys.
- Git: commit to `main` and push `origin main`; never create branches (owner's rule). An external auto-committer also
  commits, so keep `.gitignore` in place and don't check out old commits in the working tree.

## Docs
`docs/PLAN.md` roadmap · `docs/DECISIONS.md` decisions · `docs/HANDOFF.md` session state · `docs/ARCHITECTURE.md` ·
`docs/DATA_SOURCES.md` · `docs/DATABASE.md` · `docs/MODELS.md` · `docs/DEMO.md` · `docs/DEPLOYMENT.md`
