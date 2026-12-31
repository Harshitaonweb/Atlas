# Handoff — 2026-12-31

## Done this session
- Realistic 3D city. Heights now come from Google Open Buildings 2.5D Temporal 2023 (`pipeline/heights.py`,
  `derive._footprint_heights`): 151,724 buildings estimated (87%), 65 recorded, 22,351 at the assumed 2 floors.
  New `height_source` value `open_buildings_25d`, wired through the API meta, source registry, inspector and tests.
- Imagery: EOxCloudless 2023 Sentinel-2 ground (z4–15) and NASA GIBS Black Marble on the intro globe. New default
  `realistic` mode with daylight light and sky, a contact-shadow layer and per-building wall tones; analytical modes dim the imagery.
- Landing page: text in a left column, globe padding and size computed from the free area, so headings no longer overlap
  (checked at 1280×720, 1440×900, 1920×1080 and 390×844). The light is viewport-anchored with the sun behind the Earth.
- Chrome: grouped icon sidebar, panel header, city HUD (mode, IST time, modelled weather and NAQI), mode dock on xl screens
  plus a View list in the layers menu below 1280 px. The legend lifts above the dock when space is tight, and the
  panel-reopen button no longer covers the zoom control.
- Camera: steeper default (pitch 68) and intro target (pitch 72) views over the tall-building cluster; DuckDB reloaded.
- Fixes: inspector chart passed the API's `transform` text into SVG (console errors); height source now has readable labels;
  the 2.5D height note no longer claims an error figure we have not verified.
- Git: the owner asked for `main` only. Switching the checkout to `main` had replaced the working tree with the Phase-1
  code, and the auto-committer then committed and pushed venv, node_modules and data (`9b1aad64`). Fixed without
  rewriting history: generated files untracked on `main` (`ccb90457`), `feature/mvp-platform` merged (`bd2f1837`), pushed.
  The venv's pip was half-overwritten by that checkout and was reinstalled (26.0.1).
- Docs updated: README, DATA_SOURCES, DECISIONS, MODELS (height method), ARCHITECTURE, DEMO, DEPLOYMENT, PLAN, AGENTS.
- Verification: 49 backend tests pass; typecheck, lint (0 errors), build and style validation pass; `npm run e2e` passes
  with no page or console errors. Review screenshots: `node scripts/shots.mjs all` → `data/screenshots/intro-*`, `city-*`.

## Half-finished
- LLM mode is implemented (`ai/llm.py`) but never called: no API key. Model IDs in `.env.example` are examples.
- PostGIS: schema and `scripts/load_postgis.py` written, not run (no PostGIS server). The API still reads DuckDB.
- Docker files written, not built (Docker not installed).
- Simulation Lab compares baseline and simulated with a toggle, not a side-by-side split map.

## Next
1. Decide whether ATLAS will be used commercially. If yes, license EOxCloudless or switch the `s2` source to
   `s2cloudless-2017_3857` (CC BY 4.0), and budget Open-Meteo's paid plan.
2. Add an LLM key, run the AI demo questions, check answers cite only tool figures.
3. OpenAQ client for CPCB stations (needs the owner's free key) → real AQ hotspots in Environment mode.
4. Validate the flood index against cited observed waterlogging (e.g. Sept 2019 reports); spot-check 2.5D heights.
5. Switch `SpatialStore` to PostGIS behind the same interface; run the Docker stack.
6. Delete the merged `feature/mvp-platform` branch (local and GitHub, where PR #1 points at it) once the owner agrees.

## Known issues
- `origin/main` history contains generated files: Phase-1 venv and node_modules, plus `9b1aad64` (venv, node_modules,
  data including the 64 MB DuckDB). The tip no longer tracks them. Removing them needs a history rewrite and force push.
- Never check out an older commit in this working tree: the auto-committer commits whatever is on disk.
- Heights are model estimates, not surveyed; 13% of buildings still use the 2-floor default.
- Headless screenshots use software WebGL (SwiftShader): slow, slightly soft, and one e2e run crashed the renderer
  late in the session (not reproduced on the next run). Real GPUs render faster.
- Lint: 0 errors, 5 warnings (fast-refresh exports in Sidebar/MapProvider, one unused eslint-disable).
- Traffic is synthetic; AQ is one ~45 km model cell; OSM/Overture facility coverage is incomplete (2 fire stations).
- pandas FutureWarning remains in `pipeline/derive.py` area aggregation (harmless).
- Disk: ~2.6 GB free; `~/.npm` holds a 2.6 GB cache that `npm cache clean --force` would free.
- Servers started this session: backend `uvicorn atlas.main:app` on :8000, frontend `vite` on :3000.
