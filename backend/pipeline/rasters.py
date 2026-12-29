"""Elevation (Copernicus GLO-30) and population (WorldPop) rasters cropped to the study area."""
from __future__ import annotations

from pathlib import Path
from typing import Tuple

import rasterio
from rasterio.windows import from_bounds

from .common import cache_dir, download, load_city, log, raw_dir, record_source

DEM_BASE = "https://copernicus-dem-30m.s3.amazonaws.com"
WORLDPOP_1KM = "https://data.worldpop.org/GIS/Population/Global_2000_2020_1km/{year}/{iso}/{iso_l}_ppp_{year}_1km_Aggregated.tif"
BUFFER_DEG = 0.02


def _buffered(bbox) -> Tuple[float, float, float, float]:
    west, south, east, north = bbox
    return west - BUFFER_DEG, south - BUFFER_DEG, east + BUFFER_DEG, north + BUFFER_DEG


def _crop(src_path: str, bounds, dest: Path) -> Tuple[int, int]:
    with rasterio.open(src_path) as src:
        window = from_bounds(*bounds, src.transform).round_offsets().round_lengths()
        data = src.read(1, window=window)
        profile = src.profile.copy()
        profile.update(
            driver="GTiff", height=data.shape[0], width=data.shape[1],
            transform=src.window_transform(window), compress="deflate", tiled=False,
        )
        profile.pop("blockxsize", None)
        profile.pop("blockysize", None)
        with rasterio.open(dest, "w", **profile) as dst:
            dst.write(data, 1)
    return data.shape


def fetch_dem(city_id: str) -> None:
    city = load_city(city_id)
    bounds = _buffered(city["bbox"])
    tiles = city["sources"]["copernicus_dem_tiles"]
    if len(tiles) != 1:
        raise NotImplementedError("Multi-tile DEM mosaics are not implemented yet")
    url = f"/vsicurl/{DEM_BASE}/{tiles[0]}/{tiles[0]}.tif"
    dest = raw_dir(city_id) / "dem_copernicus_glo30.tif"
    shape = _crop(url, bounds, dest)
    log.info("DEM cropped to %s px -> %s", shape, dest.name)
    record_source(
        city_id, "dem_copernicus_glo30",
        provider="ESA / Copernicus (GLO-30 DSM, AWS Open Data)", url=url.replace("/vsicurl/", ""),
        license="Copernicus DEM licence (free use with attribution)",
        notes="Digital SURFACE model: includes buildings and trees; ~30 m resolution.",
        file=dest.name,
    )


def fetch_worldpop(city_id: str) -> None:
    city = load_city(city_id)
    bounds = _buffered(city["bbox"])
    iso = city["country_iso3"]
    raw = raw_dir(city_id)
    jobs = []
    for year in city["sources"]["worldpop_1km_years"]:
        url = WORLDPOP_1KM.format(year=year, iso=iso, iso_l=iso.lower())
        jobs.append((url, f"worldpop_{year}_unconstrained_1km.tif",
                     f"WorldPop {year} unconstrained top-down, 1 km aggregated"))
    for url, name, description in jobs:
        dest = raw / name
        if dest.exists():
            log.info("WorldPop %s already present", name)
            continue
        national = cache_dir() / Path(url).name
        log.info("Downloading %s (national file, cropped then deleted)...", Path(url).name)
        download(url, national)
        try:
            shape = _crop(str(national), bounds, dest)
        finally:
            national.unlink(missing_ok=True)
        log.info("WorldPop cropped %s -> %s", shape, name)
        record_source(city_id, name.replace(".tif", ""), provider="WorldPop, University of Southampton",
                      url=url, license="CC BY 4.0", description=description, file=name)
