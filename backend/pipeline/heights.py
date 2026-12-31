"""Building heights from Google Open Buildings 2.5D Temporal (CC BY 4.0 or ODbL, user's choice).

The dataset provides yearly rasters (2016-2023) with bands building_fractional_count, building_height (m)
and building_presence at ~4 m effective resolution, as cloud-optimised GeoTIFFs in UTM zones.
We read only the study-area window at 4 m from the COG overviews and store a 2-band crop
(height, presence) in data/raw/<city>/. Footprint-level heights are derived in derive.py.
"""
from __future__ import annotations

import json
import math
import re
import urllib.request
from typing import List, Tuple

import numpy as np
import rasterio
from pyproj import Transformer
from rasterio.enums import Resampling
from rasterio.transform import from_origin
from rasterio.windows import Window

from .common import USER_AGENT, load_city, log, raw_dir, record_source

BUCKET = "https://storage.googleapis.com/open-buildings-temporal-data"
RES = 4.0  # metres; the dataset's effective resolution


def _get(url: str) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(req, timeout=120) as fh:
        return fh.read()


def _manifest_keys(epsg: str, year: int) -> List[str]:
    """List manifests for one UTM zone and year (paginated bucket listing)."""
    keys, marker = [], ""
    pattern = re.compile(rf"v1/manifests/[0-9a-f]+_EPSG_{epsg}_{year}_06_30\.json")
    while True:
        xml = _get(f"{BUCKET}/?prefix=v1/manifests/&max-keys=1000{'&marker=' + marker if marker else ''}").decode()
        batch = re.findall(r"<Key>([^<]+)</Key>", xml)
        keys += [k for k in batch if pattern.fullmatch(k)]
        if "<IsTruncated>true</IsTruncated>" not in xml or not batch:
            return keys
        marker = batch[-1]


def fetch_heights(city_id: str) -> None:
    city = load_city(city_id)
    year = int(city["sources"].get("open_buildings_25d_year", 2023))
    epsg = city["projected_crs"].split(":")[1]
    west, south, east, north = city["bbox"]
    tr = Transformer.from_crs("EPSG:4326", city["projected_crs"], always_xy=True)
    xs, ys = zip(*[tr.transform(x, y) for x in (west, east) for y in (south, north)])
    x0, y1 = math.floor(min(xs) / RES) * RES, math.ceil(max(ys) / RES) * RES
    x1, y0 = math.ceil(max(xs) / RES) * RES, math.floor(min(ys) / RES) * RES
    width, height = int((x1 - x0) / RES), int((y1 - y0) / RES)
    out_h = np.zeros((height, width), dtype="float32")
    out_p = np.zeros((height, width), dtype="float32")

    tiles: List[Tuple[str, Tuple[float, float, float, float]]] = []
    for key in _manifest_keys(epsg, year):
        man = json.loads(_get(f"{BUCKET}/{key}"))
        prefix = man["uriPrefix"].replace("gs://open-buildings-temporal-data/", "")
        for ts in man["tilesets"]:
            for src in ts["sources"]:
                a, d = src["affineTransform"], src["dimensions"]
                tx0, ty1 = a["translateX"], a["translateY"]
                tx1, ty0 = tx0 + d["width"] * a["scaleX"], ty1 + d["height"] * a["scaleY"]
                if tx1 > x0 and tx0 < x1 and ty1 > y0 and ty0 < y1:
                    tiles.append((f"{BUCKET}/{prefix}{src['uris'][0]}", (tx0, ty0, tx1, ty1)))
    if not tiles:
        raise RuntimeError(f"No Open Buildings 2.5D tiles for EPSG:{epsg} {year} intersect the study area")
    log.info("Open Buildings 2.5D %s: %d tiles intersect the study area", year, len(tiles))

    for url, (tx0, ty0, tx1, ty1) in tiles:
        ix0, ix1 = max(x0, tx0), min(x1, tx1)
        iy0, iy1 = max(y0, ty0), min(y1, ty1)
        with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR", CPL_VSIL_CURL_ALLOWED_EXTENSIONS=".tif"):
            with rasterio.open("/vsicurl/" + url) as ds:
                names = list(ds.descriptions)
                bh, bp = names.index("building_height") + 1, names.index("building_presence") + 1
                sres = ds.res[0]
                win = Window((ix0 - tx0) / sres, (ty1 - iy1) / sres, (ix1 - ix0) / sres, (iy1 - iy0) / sres)
                oh, ow = int(round((iy1 - iy0) / RES)), int(round((ix1 - ix0) / RES))
                data = ds.read([bh, bp], window=win, out_shape=(2, oh, ow), resampling=Resampling.average)
        r0, c0 = int(round((y1 - iy1) / RES)), int(round((ix0 - x0) / RES))
        sl = (slice(r0, r0 + oh), slice(c0, c0 + ow))
        better = data[1] > out_p[sl]  # overlapping tiles: keep the more confident pixel
        out_h[sl] = np.where(better, data[0], out_h[sl])
        out_p[sl] = np.where(better, data[1], out_p[sl])
        log.info("  read %s -> %dx%d px", url.rsplit("/", 2)[-2], ow, oh)

    dest = raw_dir(city_id) / f"open_buildings_25d_{year}_4m.tif"
    profile = {"driver": "GTiff", "dtype": "float32", "count": 2, "width": width, "height": height,
               "crs": city["projected_crs"], "transform": from_origin(x0, y1, RES, RES), "compress": "deflate",
               "predictor": 3, "tiled": True}
    with rasterio.open(dest, "w", **profile) as dst:
        dst.write(out_h, 1)
        dst.write(out_p, 2)
        dst.set_band_description(1, "building_height_m")
        dst.set_band_description(2, "building_presence")
    covered = out_p > 0.5
    log.info("Height raster %dx%d; presence>0.5 on %.1f%% of pixels; median height there %.1f m",
             width, height, 100 * covered.mean(), float(np.median(out_h[covered])) if covered.any() else -1)
    record_source(city_id, "open_buildings_25d", provider="Google Research — Open Buildings 2.5D Temporal",
                  url=f"{BUCKET}/v1/", year=year, license="CC BY 4.0 or ODbL v1.0 (user's choice)",
                  notes="Building height and presence at ~4 m effective resolution, estimated from Sentinel-2.",
                  file=dest.name)
