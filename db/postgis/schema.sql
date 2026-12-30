-- ATLAS PostGIS schema (production target). Mirrors the DuckDB tables built by the pipeline
-- (backend/pipeline/load.py) so data/<city>.duckdb can be moved to PostgreSQL + PostGIS with
-- scripts/load_postgis.py. Geometries are EPSG:4326; tiles can be generated with ST_AsMVT.
-- Layers are kept separate: reference geography, analytical results, and runtime/hypothetical data.

CREATE EXTENSION IF NOT EXISTS postgis;
CREATE SCHEMA IF NOT EXISTS atlas;

-- ---------------------------------------------------------------- configuration & provenance
CREATE TABLE IF NOT EXISTS atlas.cities (
  id           text PRIMARY KEY,                 -- e.g. 'patna'
  name         text NOT NULL,
  state        text,
  country      text NOT NULL,
  config       jsonb NOT NULL,                   -- config/cities/<id>.json
  derive_meta  jsonb,                            -- model parameters used by the pipeline run
  study_area   geometry(Polygon, 4326) NOT NULL
);

CREATE TABLE IF NOT EXISTS atlas.data_sources (
  city_id      text REFERENCES atlas.cities(id),
  key          text,                             -- e.g. 'overture_buildings'
  meta         jsonb NOT NULL,                   -- provider, url, licence, retrieved_at, rows, notes
  PRIMARY KEY (city_id, key)
);

-- ---------------------------------------------------------------- processed reference geography
CREATE TABLE IF NOT EXISTS atlas.buildings (
  city_id          text REFERENCES atlas.cities(id),
  building_id      bigint,
  overture_id      text,
  name             text,
  class            text,
  subtype          text,
  height_m         real,
  floors           integer,
  height_source    text CHECK (height_source IN ('tagged_height', 'tagged_floors', 'assumed_default')),
  footprint_m2     real,
  source_dataset   text,                         -- OpenStreetMap | Google Open Buildings | Microsoft ML Buildings
  source_record_id text,
  zone_id          bigint,
  population_est   real,                         -- dasymetric estimate (analytical)
  flood_code       smallint,                     -- class of the containing zone (analytical)
  geom             geometry(Geometry, 4326) NOT NULL,
  PRIMARY KEY (city_id, building_id)
);
CREATE INDEX IF NOT EXISTS buildings_geom ON atlas.buildings USING gist (geom);

CREATE TABLE IF NOT EXISTS atlas.roads (
  city_id          text REFERENCES atlas.cities(id),
  segment_id       bigint,                       -- undirected display/selection segment
  u                bigint, v bigint, key integer, -- OSM node ids of the routing-graph edge
  osm_way_id       text,
  name             text,
  highway          text,
  lanes            text,
  oneway           boolean,
  bridge           boolean,
  length_m         real,
  speed_kph        real,                         -- documented free-flow assumption
  travel_time_s    real,
  btw              real,                         -- normalised approximate edge betweenness
  zone_id          bigint,
  context_coverage real,
  geom             geometry(LineString, 4326) NOT NULL,
  PRIMARY KEY (city_id, segment_id)
);
CREATE INDEX IF NOT EXISTS roads_geom ON atlas.roads USING gist (geom);

CREATE TABLE IF NOT EXISTS atlas.facilities (
  city_id      text REFERENCES atlas.cities(id),
  facility_id  bigint,
  type         text NOT NULL,                    -- hospital | clinic | school | higher_education | fire_station | police
  name         text,
  source       text NOT NULL,                    -- openstreetmap | overture_places
  source_ref   text,
  confidence   real,
  node         bigint,                           -- nearest routing-graph node
  snap_dist_m  real,
  attributes   jsonb,
  geom         geometry(Point, 4326) NOT NULL,
  PRIMARY KEY (city_id, facility_id)
);
CREATE INDEX IF NOT EXISTS facilities_geom ON atlas.facilities USING gist (geom);

CREATE TABLE IF NOT EXISTS atlas.water (
  city_id text REFERENCES atlas.cities(id), fid bigint, osm_id text, name text, kind text,
  geom geometry(Geometry, 4326) NOT NULL, PRIMARY KEY (city_id, fid));
CREATE INDEX IF NOT EXISTS water_geom ON atlas.water USING gist (geom);
CREATE TABLE IF NOT EXISTS atlas.green (
  city_id text REFERENCES atlas.cities(id), fid bigint, osm_id text, name text, kind text,
  geom geometry(Geometry, 4326) NOT NULL, PRIMARY KEY (city_id, fid));
CREATE INDEX IF NOT EXISTS green_geom ON atlas.green USING gist (geom);
CREATE TABLE IF NOT EXISTS atlas.localities (
  city_id text REFERENCES atlas.cities(id), locality_id bigint, name text, source text,
  feature_code text, source_ref text, geom geometry(Point, 4326) NOT NULL, PRIMARY KEY (city_id, locality_id));

-- ---------------------------------------------------------------- analytical results (pipeline)
CREATE TABLE IF NOT EXISTS atlas.zones (
  city_id               text REFERENCES atlas.cities(id),
  zone_id               bigint,
  area_name             text,                    -- nearest locality (approximate)
  near_road             text,
  zone_area_m2          real,
  elev_m                real, elev_min_m real, slope_deg real, rel_elev_m real,
  height_above_river_m  real, dist_river_m real, dist_water_m real, drain_km_per_km2 real,
  building_count        integer, building_coverage real,
  population            real, pop_density_km2 real,
  f_low_height real, f_river real, f_flat real, f_depression real, f_impervious real, f_drainage_gap real, f_water real,
  fluvial_index         real, pluvial_index real, flood_index real,
  flood_class           text,                    -- percentile class within the study area
  dominant_hazard       text,
  in_river_channel      boolean,
  road_access           boolean,
  access_hospital_min real, access_clinic_min real, access_school_m real, access_police_min real, access_fire_station_min real,
  geom                  geometry(Polygon, 4326) NOT NULL,
  PRIMARY KEY (city_id, zone_id)
);
CREATE INDEX IF NOT EXISTS zones_geom ON atlas.zones USING gist (geom);

CREATE TABLE IF NOT EXISTS atlas.pop_history (
  city_id text REFERENCES atlas.cities(id), cell_id bigint, frac_in_study real,
  pop_2000 real, pop_2005 real, pop_2010 real, pop_2015 real, pop_2020 real,
  geom geometry(Polygon, 4326) NOT NULL, PRIMARY KEY (city_id, cell_id));

-- ---------------------------------------------------------------- runtime: observations & hypotheticals
CREATE TABLE IF NOT EXISTS atlas.observations (
  id          bigserial PRIMARY KEY,
  city_id     text REFERENCES atlas.cities(id),
  provider    text NOT NULL,
  kind        text NOT NULL,                      -- weather_current | air_current | (future) traffic, station
  observed_at timestamptz,                        -- provider's model/observation time
  fetched_at  timestamptz NOT NULL DEFAULT now(),
  payload     jsonb NOT NULL
);
CREATE INDEX IF NOT EXISTS observations_kind_time ON atlas.observations (city_id, kind, observed_at);

CREATE TABLE IF NOT EXISTS atlas.scenarios (       -- hypothetical simulation outputs, never mixed with observations
  id          text PRIMARY KEY,
  city_id     text REFERENCES atlas.cities(id),
  type        text NOT NULL CHECK (type IN ('road_closure', 'rainfall', 'population_growth', 'new_facility', 'time_machine')),
  name        text NOT NULL,
  params      jsonb NOT NULL,
  summary     jsonb,
  result      jsonb,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS atlas.ai_queries (
  id          text PRIMARY KEY,
  city_id     text REFERENCES atlas.cities(id),
  question    text NOT NULL,
  mode        text NOT NULL,                      -- llm | rules
  tools       jsonb,
  answer      text,
  created_at  timestamptz NOT NULL DEFAULT now(),
  duration_ms integer
);

-- ---------------------------------------------------------------- vector tiles (same contract as /api/tiles)
CREATE OR REPLACE FUNCTION atlas.building_tile(p_city text, z int, x int, y int) RETURNS bytea
LANGUAGE sql STABLE PARALLEL SAFE AS $$
  SELECT ST_AsMVT(t, 'buildings', 4096, 'geom', 'id') FROM (
    SELECT ST_AsMVTGeom(ST_Transform(b.geom, 3857), ST_TileEnvelope(z, x, y), 4096, 64, true) AS geom,
           b.building_id AS id, b.height_m AS h, b.floors, b.height_source AS hsrc,
           coalesce(b.source_dataset, '') AS src, coalesce(b.class, '') AS cls, b.flood_code AS fz
    FROM atlas.buildings b
    WHERE b.city_id = p_city AND b.geom && ST_Transform(ST_TileEnvelope(z, x, y), 4326)
  ) t WHERE t.geom IS NOT NULL;
$$;
