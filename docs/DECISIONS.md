# Decisions

One or two lines each. Newest last. Earlier entries from the first session (dated 2024 in error) are superseded below.

| Date | Decision | Why |
|------|----------|-----|
| 2026-12-28 | React + Vite + TypeScript + Tailwind frontend; FastAPI backend. | Kept from session 1; mature stack, strong geospatial Python libraries. |
| 2026-12-30 | **DuckDB + spatial** file DB (`data/<city>.duckdb`) instead of a running PostGIS for this build; PostGIS DDL + loader in `db/postgis/`. | Local PG16 needs an unknown password, Homebrew PostGIS bottles target PG17/18, Docker absent, <1 GB disk free. DuckDB gives SQL spatial + ST_AsMVT with zero setup. |
| 2026-12-30 | Runtime writes (scenarios, observations, AI log, provider cache) go to SQLite `data/atlas_ops.sqlite`. | Keeps the pipeline-built spatial DB read-only and rebuildable while the API runs. |
| 2026-12-30 | No Redis. In-memory TTL cache + SQLite last-good cache. | Single-process API; Redis adds a service without benefit at this scale. |
| 2026-12-30 | Buildings from **Overture Maps** (174,140 in study area) instead of OSM alone (5,500). | OSM coverage in Patna is ~3%; Overture conflates OSM + Google + Microsoft footprints with per-building provenance. |
| 2026-12-30 | Building heights: tagged value, else floors × 3.2 m, else an **assumed 2 floors**, labelled `assumed_default`. *(Superseded 2026-12-31.)* | An nDSM estimate from the 30 m Copernicus DSM gave 1 floor for 97% of buildings, so it carried no signal. Only 65 buildings have tags. |
| 2026-12-30 | Routing with **OSMnx graph + NetworkX** instead of OSRM. | Closures need edge removal per scenario; the public OSRM demo can't, and self-hosting OSRM needs Docker/disk. Free-flow speeds from a documented class table. |
| 2026-12-30 | Vector tiles generated per request from DuckDB (`ST_AsMVT`), LRU-cached, zoom-filtered, Hilbert-ordered rows. | Viewport-based loading without tippecanoe; 5–210 ms per tile. |
| 2026-12-30 | OpenFreeMap vector basemap for context only; analysis never reads it. Globe intro uses MapLibre's globe projection. | Free, keyless, real Earth for the intro; ATLAS layers keep working if it is down. Three.js dropped (unused). |
| 2026-12-30 | Weather + air quality from **Open-Meteo** (forecast + CAMS) labelled *modelled*; NAQI computed with CPCB breakpoints. | No key needed. OpenAQ v3 needs an account (user permission), so station data is a documented upgrade. |
| 2026-12-30 | **Traffic is a synthetic model** (time-of-day profile × road class × network betweenness, BPR speeds), labelled synthetic everywhere. | No free traffic feed for Patna; the brief allows a clearly labelled demonstration model. |
| 2026-12-30 | Flood: two relative sub-indices (river, rainfall), percentile classes over land; rainfall scenario = SCS-CN runoff × accumulation − drainage. | Transparent and computable from available data; documented as screening, no flow routing, not a forecast. |
| 2026-12-30 | Population: WorldPop 1 km (2000–2020) disaggregated to buildings for 2020; history kept at 1 km. | 100 m national files are 0.5–1.8 GB with no HTTP range support; disk was nearly full. |
| 2026-12-30 | Zone names from nearest GeoNames PPL/PPLX or OSM suburb point within 1.5 km. | OSM has 2 suburb points here; Overture divisions are sparse and include junk names. Extents labelled approximate. |
| 2026-12-30 | Facilities: OSM + Overture Places (confidence ≥ 0.75), de-duplicated by type/name/distance. | OSM alone has 0 fire stations and 57 schools in the area; provenance kept per facility. |
| 2026-12-30 | ATLAS AI: single orchestrator, 8 tools, Anthropic/OpenAI via raw HTTP; without a key a **rule-based router** calls the same tools and says so. | Works without credentials or cost; never produces text not backed by a tool result. |
| 2026-12-30 | Data-kind taxonomy on every analytical payload: observed, modelled, forecast, reference, estimated, synthetic, hypothetical. | Makes the authenticity rules enforceable in code and visible in the UI. |
| 2026-12-30 | Removed session-1 placeholders: hardcoded statistics, keyword-matched "AI" answers, "Live" badge, controls without handlers. | They violated rules 3, 4, 9 and 14. |
| 2026-12-30 | Stay on system Python 3.9 with pinned versions. | Avoids installing another interpreter on a nearly full disk; all deps support 3.9. |
| 2026-12-30 | E2E test drives the installed Chrome via puppeteer-core (no bundled browser). | Visual verification without a 300 MB Playwright download. |
| 2026-12-31 | Heights: tag, else floors × 3.2 m, else the median **Google Open Buildings 2.5D (2023, 4 m)** height in the footprint, else 2 floors (`open_buildings_25d` source). | Gives 87% of buildings a measured-from-imagery estimate. GHSL (100 m) and WSF3D (90 m) are too coarse for single buildings. |
| 2026-12-31 | Realistic ground from **EOxCloudless 2023** Sentinel-2 tiles; intro globe from **NASA GIBS Black Marble**. Both are streamed by the browser for display only. | Real imagery is what makes the 3D city read as real. The 2023 mosaic is non-commercial (CC BY-NC-SA); the CC BY 2017 layer is the fallback. |
| 2026-12-31 | New default `realistic` map mode (full-colour imagery, concrete-toned buildings, daylight sky). Analytical modes dim the imagery. A blurred line layer fakes contact shadows. | MapLibre has no ambient occlusion for extrusions. Analysis colours need a quiet ground to stay readable. |
| 2026-12-31 | Intro: text in a left column with globe padding, globe size computed from the free area, viewport-anchored light with the sun behind the Earth. | Fixes the overlapping headings at every screen size and shows a night-side Earth with a lit rim. |
| 2026-12-31 | Chrome: collapsed, grouped icon sidebar; mode dock (xl) plus a View list in the layers menu; city HUD with time and modelled weather. | More map on screen; mode switching still works below 1280 px. |
| 2026-12-31 | All work is committed to `main` and pushed to `origin main`; no feature branches. `feature/mvp-platform` was merged into `main`. | Owner's instruction. |
