"""One-off probe: windowed HTTP reads of WorldPop 100 m rasters for the Patna study area."""
import time

import numpy as np
import rasterio
from rasterio.windows import from_bounds

BBOX = (85.07, 25.575, 85.20, 25.655)
URLS = {
    "constrained_2020": "https://data.worldpop.org/GIS/Population/Global_2000_2020_Constrained/2020/BSGM/IND/ind_ppp_2020_constrained.tif",
    "unconstrained_2000": "https://data.worldpop.org/GIS/Population/Global_2000_2020/2000/IND/ind_ppp_2000.tif",
}
for name, url in URLS.items():
    t = time.time()
    with rasterio.Env(GDAL_HTTP_MULTIRANGE="YES", GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR", CPL_VSIL_CURL_ALLOWED_EXTENSIONS=".tif"):
        with rasterio.open("/vsicurl/" + url) as src:
            print(name, "tiled" if src.profile.get("tiled") else "striped", src.profile.get("blockxsize"), src.profile.get("blockysize"), src.profile.get("compress"))
            a = src.read(1, window=from_bounds(*BBOX, src.transform), masked=True)
            print("  window", a.shape, "people", round(float(a.sum())), "time", round(time.time() - t, 1), "s", flush=True)
