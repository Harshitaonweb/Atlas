# ATLAS

**The Intelligence Behind Tomorrow's Cities.**

ATLAS (Advanced Territorial & Location Analytics System) is an urban digital twin. The first city is central Patna, Bihar:
114 km² from the Ganga riverfront to the NH-30 bypass, built from 174,140 building footprints, 1,586 km of drivable roads,
856 mapped facilities, a 30 m elevation model and WorldPop population estimates.

You can explore the city in 3D, monitor modelled weather and air quality, analyse flood vulnerability and access to services,
run what-if simulations (road closures, extreme rainfall, population growth, new facilities), compare 2000–2020 population with
hypothetical futures, and ask ATLAS AI questions that are answered by running these analyses.

Every number in the interface is tagged with what it is — *observed, modelled, forecast, reference, estimate, synthetic* or
*hypothetical* — with sources, assumptions and limitations one click away. Traffic is a labelled synthetic model because no
traffic feed for Patna is connected.

## Quick start

Requirements: Python 3.9+, Node 18+ (22 tested), about 1.5 GB of disk (dependencies ~0.8 GB, city data ~0.2 GB), network access for the first data build.

```bash
# 1. Backend + data (first run downloads and builds the city, ~10 minutes)
cd backend
python3 -m venv venv
venv/bin/pip install -r requirements.txt
cp .env.example .env                       # optional: LLM / OpenAQ keys
venv/bin/python -m pipeline --city patna --steps all
venv/bin/uvicorn atlas.main:app --port 8000

# 2. Frontend (second terminal)
cd frontend
npm install
npm run dev                                # http://localhost:3000
```

ATLAS AI works without a key in a rule-based mode that calls the same analytical tools. Add `ANTHROPIC_API_KEY` or
`OPENAI_API_KEY` to `backend/.env` for language-model answers (billed by your provider).

## Tests

```bash
cd backend && venv/bin/python -m pytest -q      # 49 tests: models + API integration on the built city
cd frontend && npm run typecheck && npm run lint && npm run build && npm run validate:style
npm run e2e                                     # with both servers running; drives installed Chrome, saves screenshots
```

## What is real, estimated or synthetic

| Layer | Source | Kind |
|-------|--------|------|
| Buildings, roads, water, facilities | Overture Maps, OpenStreetMap, Overture Places | Reference data (snapshot 2026-12-29) |
| Building heights | Google Open Buildings 2.5D (2023) for 151,724 buildings (87%); recorded tags for 65; the rest drawn at an assumed 2 floors | Estimate / reference / assumption |
| Ground imagery, night Earth | EOxCloudless 2023 Sentinel-2 mosaic; NASA Black Marble (VIIRS) on the intro globe | Reference imagery (display only) |
| Population | WorldPop 2000–2020, disaggregated to buildings | Estimate |
| Flood vulnerability | Terrain, river distance, building cover, mapped drains | Estimate (relative ranking, not a forecast) |
| Weather, air quality | Open-Meteo forecast and CAMS | Modelled / forecast |
| Traffic | ATLAS demonstration model | **Synthetic** |
| Simulations, futures | ATLAS models | Hypothetical |

## Documentation

- [AGENTS.md](AGENTS.md) — developer guide
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — system, UI, AI and simulation architecture, feasibility, bottlenecks
- [docs/DATA_SOURCES.md](docs/DATA_SOURCES.md) — providers, licences, limitations
- [docs/DATABASE.md](docs/DATABASE.md) — schema and data layers
- [docs/MODELS.md](docs/MODELS.md) — every model and assumption
- [docs/DEMO.md](docs/DEMO.md) — the 7-act demonstration
- [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) — local, Docker, PostGIS, production checklist
- [docs/PLAN.md](docs/PLAN.md) · [docs/DECISIONS.md](docs/DECISIONS.md) · [docs/HANDOFF.md](docs/HANDOFF.md)

## Attribution

© OpenStreetMap contributors (ODbL) · Overture Maps Foundation · Google Open Buildings (footprints and 2.5D heights) ·
Microsoft ML Buildings · Copernicus DEM (© DLR, © Airbus) · WorldPop (CC BY 4.0) · GeoNames (CC BY 4.0) · Weather and air
quality by Open-Meteo.com (CAMS, ERA5) · EOxCloudless 2023 by EOX IT Services GmbH (contains modified Copernicus Sentinel
data 2023, CC BY-NC-SA 4.0) · NASA Black Marble via NASA GIBS · Basemap by OpenFreeMap / OpenMapTiles.

The 2023 imagery and Open-Meteo's free API are licensed for non-commercial use only; see
[docs/DATA_SOURCES.md](docs/DATA_SOURCES.md) before any commercial deployment.
