"""In-memory city context: analysis layers, routing graph and baseline accessibility.

Loaded once at startup from the pipeline outputs. Everything here is read-only; simulations
work on copies or graph views so the baseline never changes.
"""
from __future__ import annotations

import json
import logging
import pickle
import threading
import time
from functools import lru_cache
from typing import Dict, List, Optional, Tuple

import geopandas as gpd
import networkx as nx
import numpy as np
import pandas as pd
import shapely
from pyproj import Transformer
from scipy.spatial import cKDTree

from .config import Settings, get_settings
from .store import OpsStore, SpatialStore

log = logging.getLogger("atlas.runtime")

ZONE_LAYER_FIELDS = [
    "zone_id", "area_name", "near_road", "flood_index", "flood_class", "fluvial_index", "pluvial_index",
    "dominant_hazard", "population", "pop_density_km2",
    "elev_m", "rel_elev_m", "building_coverage", "access_hospital_min", "access_clinic_min",
    "access_school_m", "access_police_min", "access_fire_station_min", "in_river_channel",
]


class CityRuntime:
    def __init__(self, settings: Settings):
        started = time.time()
        self.settings = settings
        self.spatial = SpatialStore(settings.spatial_db)
        self.ops = OpsStore(settings.ops_db)
        self.city: Dict = json.loads(self.spatial.scalar("SELECT config FROM city"))
        self.meta: Dict = json.loads(self.spatial.scalar("SELECT derive_meta FROM city"))
        self.city_id = self.city["id"]
        self.utm = self.city["projected_crs"]
        pdir = settings.processed_dir

        self.zones = gpd.read_parquet(pdir / "zones.parquet").set_index("zone_id", drop=False)
        self.zones_utm = self.zones.to_crs(self.utm)
        self.facilities = gpd.read_parquet(pdir / "facilities.parquet").set_index("facility_id", drop=False)
        self.roads = gpd.read_parquet(pdir / "roads.parquet").set_index("segment_id", drop=False)
        self.areas = gpd.read_parquet(pdir / "areas.parquet")
        self.pop_history = gpd.read_parquet(pdir / "pop_history.parquet")
        loc_path = pdir / "localities.parquet"
        self.localities = gpd.read_parquet(loc_path) if loc_path.exists() else None
        with open(pdir / "graph.pkl", "rb") as fh:
            self.graph: nx.MultiDiGraph = pickle.load(fh)
        self.rev = self.graph.reverse(copy=False)

        self.to_utm = Transformer.from_crs("EPSG:4326", self.utm, always_xy=True)
        self.to_wgs = Transformer.from_crs(self.utm, "EPSG:4326", always_xy=True)
        nodes = list(self.graph.nodes)
        lon = np.array([self.graph.nodes[n]["x"] for n in nodes])
        lat = np.array([self.graph.nodes[n]["y"] for n in nodes])
        ux, uy = self.to_utm.transform(lon, lat)
        self._node_ids = np.array(nodes)
        self._node_tree = cKDTree(np.c_[ux, uy])
        zc = self.zones_utm.geometry.centroid
        self._zone_tree = cKDTree(np.c_[zc.x.values, zc.y.values])
        self._zone_ids = self.zones_utm.index.values
        fx, fy = self.to_utm.transform(self.facilities.geometry.x.values, self.facilities.geometry.y.values)
        fdist, fidx = self._zone_tree.query(np.c_[fx, fy])
        radius = self.meta.get("zone_hex_radius_m", 125)
        self.facilities["zone_id"] = np.where(fdist <= radius * 1.05, self._zone_ids[fidx], -1)
        self._segment_by_edge: Dict[Tuple[int, int, int], int] = {
            (u, v, k): d.get("segment_id") for u, v, k, d in self.graph.edges(keys=True, data=True)}
        self.edges_by_segment: Dict[int, List[Tuple[int, int, int]]] = {}
        for edge, sid in self._segment_by_edge.items():
            self.edges_by_segment.setdefault(int(sid), []).append(edge)

        self.access_types: Dict = self.meta["access_types"]
        self.baseline_access: Dict[str, Dict[str, Dict[int, float]]] = {}
        for ftype in self.access_types:
            self.baseline_access[ftype] = self.compute_access(ftype)
        self._lock = threading.Lock()
        self._zone_geojson: Optional[str] = None
        log.info("City runtime ready in %.1fs: %d zones, %d facilities, %d segments, graph %d/%d",
                 time.time() - started, len(self.zones), len(self.facilities), len(self.roads),
                 self.graph.number_of_nodes(), self.graph.number_of_edges())

    # ------------------------------------------------------------------ spatial helpers
    def nearest_node(self, lon: float, lat: float) -> Tuple[int, float]:
        x, y = self.to_utm.transform(lon, lat)
        dist, idx = self._node_tree.query([x, y])
        return int(self._node_ids[idx]), float(dist)

    def zone_at(self, lon: float, lat: float) -> Optional[int]:
        x, y = self.to_utm.transform(lon, lat)
        dist, idx = self._zone_tree.query([x, y])
        radius = self.meta.get("zone_hex_radius_m", 125)
        return int(self._zone_ids[idx]) if dist <= radius * 1.05 else None

    def zones_within(self, lon: float, lat: float, radius_m: float) -> List[int]:
        x, y = self.to_utm.transform(lon, lat)
        return [int(self._zone_ids[i]) for i in self._zone_tree.query_ball_point([x, y], radius_m)]

    def in_study_area(self, lon: float, lat: float) -> bool:
        west, south, east, north = self.city["bbox"]
        return west <= lon <= east and south <= lat <= north

    # ------------------------------------------------------------------ accessibility
    def compute_access(self, ftype: str, extra_nodes: Optional[List[int]] = None,
                       graph_rev: Optional[nx.MultiDiGraph] = None) -> Dict[str, Dict[int, float]]:
        """Network travel time (s) and distance (m) from every node to the nearest facility."""
        sources = set(self.facilities.loc[self.facilities["type"] == ftype, "node"].astype(int))
        if extra_nodes:
            sources |= set(extra_nodes)
        if not sources:
            return {"time": {}, "length": {}}
        g = graph_rev if graph_rev is not None else self.rev
        return {
            "time": nx.multi_source_dijkstra_path_length(g, sources, weight="travel_time"),
            "length": nx.multi_source_dijkstra_path_length(g, sources, weight="length"),
        }

    def zone_access(self, ftype: str, access: Dict[str, Dict[int, float]]) -> pd.DataFrame:
        """Per-zone access (minutes and metres) including the centroid-to-road connector."""
        z = self.zones
        connector_min = z["node_dist_m"].values / (15.0 * 1000 / 60)
        t = np.array([access["time"].get(int(n), np.nan) for n in z["node"]]) / 60 + connector_min
        d = np.array([access["length"].get(int(n), np.nan) for n in z["node"]]) + z["node_dist_m"].values
        return pd.DataFrame({"zone_id": z.index.values, "minutes": t, "metres": d}, index=z.index)

    def covered(self, ftype: str, frame: pd.DataFrame) -> pd.Series:
        spec = self.access_types[ftype]
        values = frame["minutes"] if spec["metric"] == "time" else frame["metres"]
        return values <= spec["threshold"]

    # ------------------------------------------------------------------ geometry
    def edge_coords(self, u: int, v: int, k: int) -> List[Tuple[float, float]]:
        data = self.graph[u][v][k]
        if "geometry" in data:
            coords = list(data["geometry"].coords)
            ux, uy = self.graph.nodes[u]["x"], self.graph.nodes[u]["y"]
            if (coords[0][0] - ux) ** 2 + (coords[0][1] - uy) ** 2 > (coords[-1][0] - ux) ** 2 + (coords[-1][1] - uy) ** 2:
                coords.reverse()
            return coords
        return [(self.graph.nodes[u]["x"], self.graph.nodes[u]["y"]),
                (self.graph.nodes[v]["x"], self.graph.nodes[v]["y"])]

    def path_coords(self, path: List[int], graph: Optional[nx.MultiDiGraph] = None) -> List[List[float]]:
        g = graph if graph is not None else self.graph
        coords: List[List[float]] = []
        for u, v in zip(path[:-1], path[1:]):
            k = min(g[u][v], key=lambda kk: g[u][v][kk].get("travel_time", 1e9))
            seg = self.edge_coords(u, v, k)
            coords.extend([[round(x, 6), round(y, 6)] for x, y in (seg if not coords else seg[1:])])
        return coords

    def path_stats(self, path: List[int], graph: Optional[nx.MultiDiGraph] = None) -> Dict[str, float]:
        g = graph if graph is not None else self.graph
        t = d = 0.0
        for u, v in zip(path[:-1], path[1:]):
            k = min(g[u][v], key=lambda kk: g[u][v][kk].get("travel_time", 1e9))
            t += g[u][v][k].get("travel_time", 0.0)
            d += g[u][v][k].get("length", 0.0)
        return {"time_s": round(t, 1), "distance_m": round(d, 1)}

    # ------------------------------------------------------------------ layers
    def zones_geojson(self) -> str:
        with self._lock:
            if self._zone_geojson is None:
                cols = [c for c in ZONE_LAYER_FIELDS if c in self.zones.columns]
                gdf = self.zones[cols + ["geometry"]].copy()
                gdf["geometry"] = shapely.set_precision(gdf.geometry.values, 1e-6)
                for c in gdf.columns:
                    if c != "geometry" and gdf[c].dtype.kind == "f":
                        gdf[c] = gdf[c].round(2)
                self._zone_geojson = gdf.to_json(na="null", drop_id=True)
            return self._zone_geojson

    def facility_rows(self) -> gpd.GeoDataFrame:
        return self.facilities

    def provenance(self) -> Dict[str, Dict]:
        rows = self.spatial.rows("SELECT key, meta FROM dataset_manifest")
        return {r["key"]: json.loads(r["meta"]) for r in rows}


_runtime: Optional[CityRuntime] = None
_runtime_lock = threading.Lock()


def get_runtime() -> CityRuntime:
    global _runtime
    if _runtime is None:
        with _runtime_lock:
            if _runtime is None:
                _runtime = CityRuntime(get_settings())
    return _runtime


@lru_cache()
def tile_layer_cache_size() -> int:
    return 4096
