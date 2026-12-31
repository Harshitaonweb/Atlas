# Models and assumptions

Every model here is a transparent screening tool. None is calibrated or validated against observations yet.

## Analysis zones
Flat-top hexagons with 125 m circumradius (0.041 km²) in UTM 45N; 2,844 zones whose centres fall in the study area.
Named after the nearest GeoNames populated place or OSM suburb within 1.5 km, plus the nearest named road within 400 m.

## Terrain
Copernicus GLO-30 (a surface model) reprojected to a 30 m UTM grid. Ground ≈ grey opening (7×7 px ≈ 210 m) then Gaussian
smoothing (σ = 2 px). Per zone: mean ground elevation, mean slope, relative elevation = zone − mean of zones within 1 km.
Ganga reference level = 10th percentile of the DSM inside the mapped river polygon (40.0 m in this build).

## Building heights
Order of preference per footprint (`height_source`):
1. `tagged_height`: OSM/Overture height tag (6 buildings).
2. `tagged_floors`: floors × 3.2 m (59 buildings).
3. `open_buildings_25d`: median Google Open Buildings 2.5D (2023, 4 m) `building_height` of the pixels inside the
   footprint whose `building_presence` > 0.3. Footprints smaller than one pixel use the pixel under the centroid. Values
   are clipped to 3–150 m (151,724 buildings; median 6.1 m, 90th percentile 10.7 m, maximum 62.7 m).
4. `assumed_default`: 2 floors = 6.4 m where the raster shows no building signal (22,351 buildings).

The 2.5D heights are a model estimate from Sentinel-2. They have not been checked against surveyed heights in Patna.
A 30 m Copernicus nDSM was tried first and dropped because it gave one floor for 97% of buildings.

## Flood vulnerability (relative)
Factors in 0–1 (1 = more susceptible):

| Factor | Transform | River weight | Rain weight |
|--------|-----------|-------------|-------------|
| f_low_height | 1 at ≤ 3 m above the river level, 0 at ≥ 12 m | 0.50 | — |
| f_river | exp(−distance to Ganga / 1 km) | 0.35 | — |
| f_flat | 1 at ≤ 0.3° slope, 0 at ≥ 2° | 0.15 | 0.10 |
| f_depression | 1 at ≤ −2.5 m relative elevation, 0 at ≥ +1.5 m | — | 0.45 |
| f_impervious | building footprint share / 0.6 | — | 0.25 |
| f_drainage_gap | 1 − (OSM drain km per km² within 500 m / 4) | — | 0.15 |
| f_water | exp(−distance to any water / 300 m) | — | 0.05 |

`fluvial_index` and `pluvial_index` = 100 × weighted sums; `flood_index` = max of the two; `dominant_hazard` = the larger.
Classes are percentiles over land zones: ≥ P90 very high (65.0), P75–P90 high (58.7), P50–P75 moderate (52.0), else low.
River-channel zones are a separate class. Weights are expert judgement and should be revisited when observed extents exist.

## Rainfall scenario (hypothetical)
Per land zone, for rainfall depth P over 24 h:
- CN = 98 × building coverage + 80 × (1 − coverage) (AMC II; 80 ≈ open space on clay-loam alluvium, assumed)
- S = 25400/CN − 254, Ia = 0.2 S, runoff Q = (P − Ia)² / (P − Ia + S) for P > Ia
- accumulation A = 0.5 + 1.5 × f_depression (ridge 0.5 → depression 2.0)
- ponding potential = max(0, Q × A − D), D = assumed drainage removal (default 50 mm/24 h)
Classes: < 5 none, 5–25 low, 25–75 moderate, 75–150 high, ≥ 150 mm severe. With default drainage: 50 mm → 0 residents in
high/severe zones, 115 mm → 35,286, 250 mm → 1,391,991 (study-area estimates). No flow routing, river backwater or embankments.

## Population
WorldPop 2020 1 km counts (only the in-study share of edge cells) distributed to buildings by footprint area × floors ×
class weight (residential 1.0, commercial 0.3, office 0.2, industrial 0.1, civic 0.1, unknown class 1.0); cells with no
buildings spread by area. Study-area total 1,598,772 (2020 estimate). History 2000–2020 stays on the 1 km grid.

## Accessibility
Drive network from OSMnx with free-flow speeds by class (motorway 60, trunk 45, primary 40, secondary 35, tertiary 30,
residential 20, service 15 km/h, …). Multi-source Dijkstra on the reversed graph gives time/distance from every node to the
nearest facility; zones add a 15 km/h connector from centre to nearest node; zones > 600 m from a road have no access value.
Thresholds: hospital 10 min, clinic 8 min, fire station 8 min, police 10 min, school 1 km network distance. Only mapped
facilities count (2 fire stations are mapped), and capacity is unknown.

## Candidate sites
Greedy maximal coverage over the 60 most populated underserved zones: each candidate's coverage set is the zones within the
threshold on the reversed graph; pick the largest uncovered population, repeat.

## Synthetic traffic (demonstration)
demand = profile(hour) × (0.2 + p³) × land, where p = betweenness percentile (approximate edge betweenness, k = 300, seed 42)
and land = 0.7 + 0.6 × min(building coverage / 0.5, 1); v/c = 0.9 × demand / capacity(class); speed = v_free / (1 + 0.15 (v/c)⁴).
Weekday profile peaks at 09–10 h and 17–18 h; weekend × 0.78. Levels: < 0.6 low, 0.6–0.85 moderate, 0.85–1.0 heavy, > 1.0 severe.

## Road closure
Closed segments removed in both directions (graph view). Detour = shortest path between the closure ends on the closed
network. OD sample: up to 24 population-weighted origins within 3 km (seed 7), all pairs, free-flow times; hospital access
recomputed for every zone. Route-change analysis only — no traffic reassignment.

## Air quality index (estimate)
CPCB National AQI (2014) sub-indices from CAMS concentrations: 24-h means for PM2.5, PM10, NO₂, SO₂; 8-h means for O₃ and CO;
needs ≥ 3 pollutants including PM2.5 or PM10 and ≥ 75% of hours; the index is the maximum sub-index.

## Time machine
Historical totals weight each 1 km cell by its share inside the study area. Futures: per-cell 2015–2020 CAGR (default) or a
uniform user rate, compounded to the target year with facilities and roads unchanged. Futures are labelled hypothetical.
