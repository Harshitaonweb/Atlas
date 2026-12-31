"""Benchmark tile generation over the dense city centre (run from repo root)."""
import math
import sys
import time
import warnings

warnings.filterwarnings("ignore")
sys.path.insert(0, "backend")
from atlas.services.tiles import render_tile  # noqa: E402


def tile_xy(lon, lat, z):
    n = 2 ** z
    x = int((lon + 180) / 360 * n)
    y = int((1 - math.log(math.tan(math.radians(lat)) + 1 / math.cos(math.radians(lat))) / math.pi) / 2 * n)
    return x, y


for z in (12, 13, 14, 15, 16):
    for lon, lat in [(85.1446, 25.6125), (85.16, 25.595)]:
        x, y = tile_xy(lon, lat, z)
        t = time.time()
        data = render_tile(z, x, y)
        print(f"z{z} {x}/{y}: {len(data) / 1024:7.1f} KB in {(time.time() - t) * 1000:6.0f} ms")
