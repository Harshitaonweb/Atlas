# Database

## Stores

| Store | File | Written by | Read by | Holds |
|-------|------|-----------|---------|-------|
| Spatial DB | `data/<city>.duckdb` (DuckDB + spatial) | `pipeline load` (rebuilt atomically) | API, read-only | Processed geography and analytical layers |
| Ops DB | `data/atlas_ops.sqlite` | API at runtime | API | Scenarios, observations recorded by ATLAS, provider cache, AI query log |
| Files | `data/raw/<city>/`, `data/processed/<city>/` | pipeline | pipeline, API (parquet, graph.pkl) | Raw downloads + manifest; GeoParquet layers; routing graph |

Production target: PostgreSQL + PostGIS with `db/postgis/schema.sql` (same tables, `city_id` column, GiST indexes, an
`ST_AsMVT` tile function). `scripts/load_postgis.py` copies a built city into it.

## Layer separation and traceability

1. **Raw source data** — `data/raw/<city>/` (Overpass cache, Overture parquet, DEM crop, WorldPop crops, GeoNames) with
   `manifest.json` (provider, URL, licence, release, retrieved_at, row counts).
2. **Processed geography** — `buildings`, `roads`, `water`, `green`, `rail`, `landmarks`, `localities`, `facilities`.
3. **Analytical results** — `zones` (terrain, exposure, population, flood indices, access times), `areas`, building
   `population_est`/`flood_code`; parameters in `city.derive_meta` (weights, breaks, thresholds).
4. **Predictive outputs** — computed on request (synthetic traffic, time-machine projections); not stored as facts.
5. **Hypothetical outputs** — `scenarios` in the ops DB with params, summary and full result.

Every API payload carries `meta` (kind, sources, assumptions, limitations, generated_at), linking a result to its inputs.

## Spatial tables (DuckDB; geometry in EPSG:4326 `geom` and EPSG:3857 `geom_3857`, R-tree on `geom_3857`)

| Table | Rows (Patna) | Key columns |
|-------|------|-------------|
| `buildings` | 174,140 | building_id, overture_id, class, height_m, floors, height_source, footprint_m2, source_dataset, source_record_id, zone_id, population_est, flood_code |
| `roads` | 19,418 | segment_id, u, v, key, osm_way_id, name, highway, lanes, oneway, bridge, length_m, speed_kph, travel_time_s, btw, zone_id |
| `zones` | 2,844 | zone_id, area_name, near_road, elev_m, rel_elev_m, slope_deg, height_above_river_m, dist_river_m, building_coverage, drain_km_per_km2, population, pop_density_km2, f_* factors, fluvial_index, pluvial_index, flood_index, flood_class, dominant_hazard, access_*_min / access_*_m, node, road_access |
| `facilities` | 856 | facility_id, type, name, source (openstreetmap / overture_places), source_ref, confidence, node, snap_dist_m |
| `areas` | ~90 | area_name, zones, population, flood_index_mean, building_count, access means |
| `water`, `green`, `rail`, `landmarks` | 135 / 331 / 124 / 38 | fid, osm_id, name, kind |
| `localities` | 105 | locality_id, name, source, feature_code |
| `pop_history` | 170 | cell_id, frac_in_study, pop_2000 … pop_2020 (1 km cells) |
| `search_index` | 1,709 | name, name_norm, kind, ref_table, ref_id, detail, lon, lat |
| `dataset_manifest`, `city` | — | provenance JSON; city config + derive parameters |

Bounding-box columns `minx, miny, maxx, maxy` (EPSG:3857) and Hilbert row order let tile queries skip most row groups.

## Ops tables (SQLite)

| Table | Columns |
|-------|---------|
| `scenarios` | id, city_id, type, name, params, summary, result (JSON text), created_at |
| `observations` | id, city_id, provider, kind (weather_current / air_current), observed_at (model time), fetched_at, payload |
| `provider_cache` | key, fetched_at, payload (last good provider response) |
| `ai_queries` | id, city_id, question, mode, tools, answer, created_at, duration_ms |

Entities from the brief that are computed rather than stored: traffic observations (none exist), alerts (derived on request
from provider data and fixed rules), flood assessments (columns on `zones`).
