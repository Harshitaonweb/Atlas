"""Mapbox Vector Tiles generated on request from the DuckDB spatial store (ST_AsMVT).

Only the visible tiles are generated and sent, so the browser never loads the whole city.
Tiles are cached in memory (LRU) because the geography is static between pipeline runs.
"""
from __future__ import annotations

from functools import lru_cache
from typing import List, Tuple

from ..runtime import get_runtime

HALF = 20037508.342789244
EXTENT = 4096
BUFFER = 64
MAX_ZOOM = 16


def tile_bounds(z: int, x: int, y: int) -> Tuple[float, float, float, float]:
    size = 2 * HALF / (2 ** z)
    minx = -HALF + x * size
    maxy = HALF - y * size
    return minx, maxy - size, minx + size, maxy


# (layer name, table, min zoom, property SQL, extra filter by zoom)
def _layers(z: int) -> List[Tuple[str, str, str, str]]:
    layers = []
    if z >= 8:
        layers.append(("water", "water", "fid::BIGINT AS id, coalesce(kind,'water') AS kind, coalesce(name,'') AS name", ""))
    if z >= 11:
        layers.append(("green", "green", "fid::BIGINT AS id, coalesce(kind,'green') AS kind, coalesce(name,'') AS name", ""))
        layers.append(("rail", "rail", "fid::BIGINT AS id, coalesce(name,'') AS name", ""))
    if z >= 10:
        if z < 12:
            road_filter = "AND highway IN ('motorway','trunk','primary','motorway_link','trunk_link')"
        elif z < 14:
            road_filter = "AND highway NOT IN ('residential','living_street','service','unclassified')"
        else:
            road_filter = ""
        layers.append(("roads", "roads",
                       "segment_id::BIGINT AS id, highway AS hw, coalesce(name,'') AS name, "
                       "length_m::DOUBLE AS len, oneway::BOOLEAN AS oneway, bridge::BOOLEAN AS bridge",
                       road_filter))
    if z >= 13:
        layers.append(("buildings", "buildings",
                       "building_id::BIGINT AS id, height_m::DOUBLE AS h, floors::INTEGER AS floors, "
                       "height_source AS hsrc, coalesce(source_dataset,'') AS src, coalesce(class,'') AS cls, "
                       "coalesce(name,'') AS name, flood_code::INTEGER AS fz",
                       {13: "AND footprint_m2 >= 250", 14: "AND footprint_m2 >= 40"}.get(z, "")))
    return layers


@lru_cache(maxsize=4096)
def render_tile(z: int, x: int, y: int) -> bytes:
    if z > MAX_ZOOM:
        return b""
    rt = get_runtime()
    minx, miny, maxx, maxy = tile_bounds(z, x, y)
    cx0, cy0, cx1, cy1 = _city_bounds_3857()
    if maxx < cx0 or minx > cx1 or maxy < cy0 or miny > cy1:
        return b""
    pad = (maxx - minx) * BUFFER / EXTENT
    env = f"ST_MakeEnvelope({minx - pad!r}, {miny - pad!r}, {maxx + pad!r}, {maxy + pad!r})"
    bounds = f"ST_Extent(ST_MakeEnvelope({minx!r}, {miny!r}, {maxx!r}, {maxy!r}))"
    parts: List[bytes] = []
    for name, table, props, extra in _layers(z):
        sql = f"""
            SELECT CASE WHEN count(*) = 0 THEN NULL ELSE ST_AsMVT(t, '{name}', {EXTENT}, 'geometry', 'id') END FROM (
                SELECT ST_AsMVTGeom(geom_3857, {bounds}, {EXTENT}, {BUFFER}, true) AS geometry, {props}
                FROM {table}
                WHERE maxx >= {minx - pad!r} AND minx <= {maxx + pad!r}
                  AND maxy >= {miny - pad!r} AND miny <= {maxy + pad!r}
                  AND ST_Intersects(geom_3857, {env}) {extra}
            ) t WHERE geometry IS NOT NULL AND NOT ST_IsEmpty(geometry)
        """
        blob = rt.spatial.scalar(sql)
        if blob:
            parts.append(bytes(blob))
    return b"".join(parts)


@lru_cache(maxsize=1)
def _city_bounds_3857() -> Tuple[float, float, float, float]:
    """City bbox (+2 km) in Web Mercator; tiles outside it are empty without touching the DB."""
    from pyproj import Transformer
    west, south, east, north = get_runtime().city["bbox"]
    tr = Transformer.from_crs("EPSG:4326", "EPSG:3857", always_xy=True)
    x0, y0 = tr.transform(west, south)
    x1, y1 = tr.transform(east, north)
    return x0 - 2000, y0 - 2000, x1 + 2000, y1 + 2000
