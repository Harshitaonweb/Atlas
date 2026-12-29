"""One-off probe: windowed read of Copernicus GLO-30 over the Patna study area."""
import numpy as np
import rasterio
from rasterio.windows import from_bounds

URL = (
    "/vsicurl/https://copernicus-dem-30m.s3.amazonaws.com/"
    "Copernicus_DSM_COG_10_N25_00_E085_00_DEM/Copernicus_DSM_COG_10_N25_00_E085_00_DEM.tif"
)
with rasterio.open(URL) as src:
    window = from_bounds(85.07, 25.575, 85.20, 25.655, src.transform)
    a = src.read(1, window=window)
    print("crs", src.crs, "res", src.res, "window", a.shape)
    print("elev p1/p50/p99", [round(float(np.percentile(a, p)), 1) for p in (1, 50, 99)])
