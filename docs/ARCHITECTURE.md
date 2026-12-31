# ATLAS architecture

Covers the items requested at project start: technical architecture, folder structure, UI/UX screens, data acquisition,
external APIs, database, AI, simulation, feasibility, MVP scope, roadmap and bottlenecks. Model maths is in `MODELS.md`.

## 1. Technical architecture

```
            ┌──────────────────────────── browser ───────────────────────────────┐
            │ React app: modules (panels) · Zustand store · React Query cache     │
            │ MapLibre GL 5: globe intro, 3D extrusions, feature-state overlays    │
            └──────────┬──────────────────────────────┬──────────────────────────┘
                       │ /api (JSON, GeoJSON, MVT)     │ basemap tiles + glyphs
            ┌──────────▼──────────────┐       ┌───────▼────────────┐
            │ FastAPI (atlas.main)    │       │ OpenFreeMap (ctx)  │
            │  routes  → services     │       └────────────────────┘
            │  ai/ orchestrator+tools │──── LLM API (optional, key in backend/.env)
            │  runtime: zones, graph, │──── Open-Meteo forecast / CAMS air / ERA5 (cached)
            │  facilities in memory   │
            └───┬────────────┬────────┘
                │ read-only  │ read/write
       ┌────────▼───────┐ ┌──▼──────────────────┐
       │ data/patna.    │ │ data/atlas_ops.     │
       │ duckdb (spatial│ │ sqlite: scenarios,  │
       │ tables, MVT)   │ │ observations, cache,│
       └────────▲───────┘ │ AI log              │
                │ build    └─────────────────────┘
       ┌────────┴──────────────────────────────────────────────┐
       │ pipeline: osm · overture · dem · worldpop · places →   │
       │ derive (zones, flood, access, traffic attrs) → load    │
       └────────────────────────────────────────────────────────┘
```

- **Static geography is precomputed** by the pipeline; the API holds the analysis layers (2,844 zones, 19,418 road segments,
  856 facilities, the 15k-node routing graph) in memory and computes simulations on demand.
- **Buildings never go to the browser in bulk**: 174k footprints are served as vector tiles for the visible viewport only.
- **Provider isolation**: each external call is cached in memory and in SQLite; on failure the last good payload is returned
  as `stale`, and with no cache only that endpoint returns 503.

## 2. Folder structure

```
backend/atlas/          FastAPI app: api.py, runtime.py, store.py, config.py
backend/atlas/services/ flood, access, routing, traffic, environment, insight (overview, search, alerts, reports, time machine), tiles, sources
backend/atlas/ai/       tools.py (8 tools), orchestrator.py (LLM + rule modes), llm.py (Anthropic/OpenAI HTTP)
backend/pipeline/       osm, overture, rasters (DEM, WorldPop), places (GeoNames, Overture Places), derive, load
backend/tests/          pytest: model unit tests + API integration tests
config/cities/          one JSON per city (bbox, CRS, views, analysis parameters, source releases)
db/postgis/             production schema (PostGIS) mirroring the DuckDB tables
frontend/src/map/       style.ts (layers), modes.ts (mode paint/visibility), MapCanvas.tsx (store → map), MapChrome.tsx
frontend/src/modules/   one panel per sidebar item
frontend/src/components ui kit, TopBar, Sidebar, RightPanel, Inspector, Intro
frontend/scripts/       e2e.mjs (Chrome screenshots), validate-style.ts, debug-page.mjs
scripts/                smoke_api.py, bench_tiles.py, inspect_*.py, load_postgis.py
data/ (gitignored)      raw/<city>/ + manifest.json, processed/<city>/, <city>.duckdb, atlas_ops.sqlite
```

## 3. UI/UX architecture

One persistent map fills the window; chrome overlays it. Map camera padding follows the open panels so the subject stays
centred in the visible area.

| Area | Content |
|------|---------|
| Intro | Night-side Earth (NASA Black Marble on the MapLibre globe) rotating beside a left text column; globe padding and size come from the free screen area; ENTER flies to Patna in ~7 s; skip; once per browser session. |
| Top bar | Logo, city, search (places, roads, facilities, coordinates; ⌘K), environment-feed freshness (shows *modelled*), alerts, settings, session. |
| Left sidebar | 12 modules in 5 groups; icon rail with tooltips by default, expandable; bottom tab bar + drawer on mobile. |
| Map overlays | City HUD (mode + data-kind badge, local time, modelled weather/NAQI), controls (zoom, compass, rotate, reset, 2D/3D, layers, fullscreen), mode dock (xl; a View list in the layers menu below 1280 px), collapsible legend, coordinates, tool hints. |
| Map modes | `realistic` (default: Sentinel-2 ground, concrete-toned buildings, daylight sky), digital twin, traffic, flood, environment, access, population, time machine, street map. Analytical modes dim the imagery. |
| Right panel | Active module, or the Inspector for the selected building/road/zone/facility; bottom sheet on mobile. |

Modules: Command Centre · Digital Earth · Traffic · Flood · Environment · Infrastructure · Simulation Lab · City Time Machine ·
ATLAS AI · Analytics · Reports · Settings. Every value carries a data-kind badge; assumptions and limitations expand under results.

## 4. Data acquisition strategy (Patna)

Study area: `[85.07, 25.575, 85.20, 25.655]` (114 km², Ganga riverfront to the NH-30 bypass). Sources and licences are in
`DATA_SOURCES.md`. Order of preference: open data with clear licences and no account; model data labelled as such; synthetic
only where no source exists (traffic). Raw downloads are kept with a provenance manifest (`data/raw/<city>/manifest.json`).

## 5. External APIs and datasets

No-key: Overpass (OSM), Overture S3, Copernicus DEM (AWS), WorldPop, GeoNames, Open-Meteo (forecast, air quality, archive),
OpenFreeMap. Account/key needed (not connected): LLM provider, OpenAQ v3 (station AQ), a traffic API (TomTom/HERE).

## 6. Database

See `DATABASE.md`. Embedded DuckDB-spatial for this build; PostGIS schema and loader prepared for production.

## 7. AI architecture

- One orchestrator, eight tools: geographic query, traffic analysis, environmental analysis, flood vulnerability,
  infrastructure lookup, accessibility analysis, scenario simulation, report generation (`backend/atlas/ai/tools.py`).
- Each tool returns a compact `summary` for the model, `meta` (kind, sources, assumptions, limitations) for the evidence panel,
  and `map_actions` (set mode, highlight zones/segments, markers, routes, fly to, open simulation/report) the UI applies.
- **LLM mode** (key set): tool-calling loop, up to 6 rounds; the system prompt forbids figures not present in tool output.
- **Rule mode** (no key): regex intent routing to the same tools and templated answers from their outputs; labelled in the UI.
- Context: the current selection (building/road/zone/facility/point) and map mode are sent with every question.

## 8. Simulation architecture

| Simulation | Computation | Output |
|-----------|-------------|--------|
| Road closure | Remove segment edges (graph view), Dijkstra detour between ends, 24-origin OD sample within 3 km, hospital access on closed network | Detour, affected trips, slower zones; routes before/after |
| Rainfall | SCS-CN runoff per zone × topographic accumulation − drainage | Ponding classes per zone, exposure (people, roads, facilities), preset comparison, sweep 25–300 mm |
| Population growth | Scale selected zones (area, 1 km radius, drawn polygon, all); catchments by nearest facility | People per serving facility, residents beyond thresholds, baseline vs simulated |
| New infrastructure | Add a source node; multi-source Dijkstra | Newly covered residents, mean access change, improved zones; greedy max-coverage site search |

All are deterministic (fixed seed), labelled *hypothetical*, and can be saved and reloaded.

## 9. Feasibility assessment

| Capability | Status | Reason |
|-----------|--------|--------|
| 3D city from real footprints | Done | Overture footprints; 87% of heights estimated from Google Open Buildings 2.5D, the rest tagged or assumed 2 floors, labelled per building |
| Real-time traffic | Not feasible without an account | No open live feed for Patna; synthetic model instead |
| Live air quality by neighbourhood | Not feasible with keyless data | CAMS is ~45 km; needs OpenAQ/CPCB station data |
| Flood forecast | Out of scope | Requires hydrodynamic modelling and river gauges; ATLAS does vulnerability + screening scenarios |
| Validated flood index | Open | Needs observed waterlogging extents with citations |
| Routing-based simulations | Done | OSM drive network is well mapped |

## 10. MVP scope (this build)

All seven modules, the Time Machine foundation, reports and the 7-act demo run on real Patna data. Out of MVP: user accounts,
live traffic, station AQ, multi-city switching UI, side-by-side split map, PostGIS as the live store.

## 11. Roadmap

`PLAN.md`.

## 12. Bottlenecks and solutions

| Bottleneck | Solution in place / next |
|-----------|--------------------------|
| 174k buildings in the browser | Per-viewport MVT, z13 shows ≥250 m² only, z14 ≥40 m², LRU cache |
| First tile query cost | Hilbert-ordered tables + bbox columns; out-of-area tiles skip the DB |
| Provider outages / rate limits | 15 min cache, stale fallback, per-endpoint 503, alerts report the outage |
| Simulation latency | Graph views instead of copies; OD sample capped at 24 origins; closure ~3 s |
| Disk space on the dev machine | Windowed DEM reads, national rasters cropped then deleted |
| Software-rendered browsers | Legend/labels light; reduce-motion setting skips camera flights |
