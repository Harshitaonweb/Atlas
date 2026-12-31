# Data sources

Snapshot used in this build: retrieved 2026-12-29 (UTC). Provenance per file: `data/raw/patna/manifest.json`; in the app:
Settings → Data sources (`GET /api/sources`).

| Source | Provider / method | Coverage | Update frequency | History | Licence | Reliability | Known limitations |
|--------|-------------------|----------|------------------|---------|---------|-------------|-------------------|
| OpenStreetMap | Overpass API via OSMnx 2.0 (`pipeline/osm.py`); drive graph + water, green, facilities, places, landmarks, rail | Global; Patna roads good | Continuous edits; snapshot per pipeline run | Full edit history exists (not used) | ODbL 1.0 — attribution required, share-alike for derived DBs | High for roads | Only 5.5k building footprints and 2 suburb points in the study area; drains, schools, fire stations sparse |
| Overture Maps buildings | DuckDB over `s3://overturemaps-us-west-2/release/2026-12-16.0/theme=buildings` (`pipeline/overture.py`) | Global | Monthly releases | Previous releases on S3 | ODbL (OSM-derived) / CDLA-Permissive-2.0 (ML) | Good footprint coverage (174,140) | 85% Google Open Buildings, 12% Microsoft ML, 3% OSM; heights recorded for 65 buildings only |
| Google Open Buildings 2.5D Temporal | 2023 tiles (`building_height`, `building_presence` bands, 4 m, UTM 45N) from `storage.googleapis.com/open-buildings-temporal-data/v1` (`pipeline/heights.py`) | Global South | Annual 2016–2023 | 2016–2023 | CC BY 4.0 or ODbL 1.0 (user's choice) | Model estimate; not validated for Patna | Derived from 10 m Sentinel-2; small or tightly packed buildings blend with neighbours. Used for 151,724 heights (87%) |
| Overture Maps places | Same, `theme=places`, categories hospital/clinic/school/college/police/fire station, confidence ≥ 0.75 | Global | Monthly | Releases | CDLA-Permissive-2.0 | Medium | Commercial listings: duplicates, closed or mis-categorised entries possible |
| Copernicus DEM GLO-30 | Windowed COG read from AWS Open Data (`pipeline/rasters.py`) | Global, 30 m | Static (2011–2015 acquisitions) | — | Copernicus DEM licence (free with attribution) | Vertical error ~2–4 m | Surface model (buildings, trees); error is similar to Patna's local relief |
| WorldPop 1 km | HTTPS download, cropped, national file deleted | Global, 1 km | Annual 2000–2020 | 2000–2020 | CC BY 4.0 | Modelled | Top-down model from the 2011 census; no year after 2020 in this product |
| GeoNames | `IN.zip` dump, populated places | Global | Daily dumps | — | CC BY 4.0 | Medium | Points only; area extents in ATLAS are approximate (nearest point) |
| Open-Meteo Forecast | `api.open-meteo.com/v1/forecast`, city-centre point, 7 past + 7 forecast days | Global | Hourly; cached 15 min | `past_days` up to 92 | Data CC BY 4.0; free API **non-commercial only** | High availability | Model analysis/forecast, not station observations |
| Open-Meteo Air Quality (CAMS) | `air-quality-api.open-meteo.com/v1/air-quality` | Global, ~45 km | Hourly | ~92 days | CC BY 4.0 | Medium | One cell covers the whole city; NAQI is an ATLAS estimate, not CPCB |
| Open-Meteo Historical (ERA5) | `archive-api.open-meteo.com/v1/archive`, daily precipitation since 1995 | Global, ~25 km | Daily, ~5 day lag | Since 1940 | CC BY 4.0 | High | Reanalysis smooths local extremes; rainfall history, not flood records |
| OpenFreeMap | Vector tiles + fonts for the context basemap | Global | Weekly planet builds | — | OpenMapTiles schema, OSM data (ODbL) | Good | Visual context only, never used in analysis |
| EOxCloudless 2023 (Sentinel-2) | Raster tiles `tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2023_3857`, z4–15, streamed by the browser | Global, 10 m | Annual mosaics | 2016–2025 layers | **CC BY-NC-SA 4.0 (non-commercial)**; 2016 and 2017 layers are CC BY 4.0 | Good | Display only. Commercial use needs an EOxCloudless licence or a switch to `s2cloudless-2017_3857` (older imagery) |
| NASA Black Marble (VIIRS, 2016) | NASA GIBS WMTS `VIIRS_Black_Marble`, z ≤ 8, intro globe only | Global, ~500 m | Static composite | — | NASA open data (no copyright; attribution requested) | High | Display only; 2016 night lights |
| ATLAS synthetic traffic | Computed (`services/traffic.py`) | Study-area roads | On request | — | n/a | **Synthetic** | No observations; demonstrates the workflow only |

## Not connected (needs your action)

| Source | Why it matters | What is needed |
|--------|----------------|----------------|
| LLM API (Anthropic or OpenAI) | Natural-language reasoning in ATLAS AI | API key in `backend/.env`; usage is billed by the provider |
| OpenAQ v3 | CPCB station observations for Patna, real AQ hotspots | Free account → `OPENAQ_API_KEY` (client not written yet) |
| Traffic API (TomTom / HERE) | Replace the synthetic model | Account + key; check free-tier and storage terms |
| India-WRIS / CWC river gauges, IMD station rainfall | Flood scenario calibration | Data access agreements or manual downloads |
| Documented waterlogging extents (e.g. Sept 2019) | Validate the flood index | A cited dataset or digitised reports |

## Attribution and licensing

Show "© OpenStreetMap contributors", Overture, Google Open Buildings, Microsoft, Copernicus DEM, WorldPop, GeoNames,
"Weather data by Open-Meteo.com", EOxCloudless (EOX IT Services GmbH, contains modified Copernicus Sentinel data 2023) and
NASA GIBS in any public deployment (the map attribution control and Settings already list them).
Two sources are non-commercial only: Open-Meteo's free API (a commercial ATLAS needs their paid plan) and the 2023
EOxCloudless mosaic (buy a licence or switch the `s2` source in `frontend/src/map/style.ts` to the CC BY 2017 layer).
Derived databases that contain OSM data fall under ODbL share-alike.
