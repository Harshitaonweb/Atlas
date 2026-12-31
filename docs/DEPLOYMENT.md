# Deployment

## Local (tested)
```bash
cd backend && python3 -m venv venv && venv/bin/pip install -r requirements.txt
cp .env.example .env                                   # optional keys
venv/bin/python -m pipeline --city patna --steps all   # builds data/ (~10 min, ~120 MB)
venv/bin/uvicorn atlas.main:app --host 127.0.0.1 --port 8000
cd ../frontend && npm install && npm run dev           # http://localhost:3000
```
Production build of the client: `npm run build` → `frontend/dist/` (static; serve it with any web server that proxies `/api`
to the backend, see `frontend/nginx.conf`).

## Docker (prepared, not yet built)
Docker was not installed on the development machine, so these files have not been run.
```bash
cd backend && venv/bin/python -m pipeline --steps all   # data is mounted, not baked into the image
docker compose up --build                               # web on :8080, api on :8000
docker compose --profile postgis up -d postgis          # optional PostGIS on :5433
```

## PostGIS
```bash
venv/bin/pip install -r requirements-postgis.txt
export ATLAS_PG_URL=postgresql+psycopg2://atlas:atlas@localhost:5433/atlas
venv/bin/python ../scripts/load_postgis.py --city patna
```
The API still reads DuckDB; switching `SpatialStore` to PostGIS is listed in `docs/HANDOFF.md`.

## Production checklist
- Run one API worker per process (the city runtime is in memory, ~1 GB) behind a reverse proxy; scale with replicas.
- Put API keys in the server environment or a secret manager, never in the client bundle.
- Open-Meteo free tier is non-commercial; budget a paid plan for commercial use. Keep OSM/Overture/WorldPop attributions.
- The EOxCloudless 2023 imagery is CC BY-NC-SA 4.0: license it from EOX or switch the `s2` source to `s2cloudless-2017_3857`
  (CC BY 4.0) before commercial use. Keep the EOX and NASA GIBS attributions.
- Schedule the pipeline (e.g. monthly with each Overture release) and keep the previous DuckDB file for rollback
  (`load` writes a new file and swaps it atomically).
- Back up `data/atlas_ops.sqlite` (saved scenarios and recorded observations); it is the only runtime-written store.
- Restrict CORS (`CORS_ORIGINS`) to the deployed origin.
