"""OpenStreetMap acquisition via OSMnx / Overpass: drivable road graph and thematic features."""
from __future__ import annotations

import warnings
from typing import Dict, List, Union

import geopandas as gpd
import osmnx as ox
import pandas as pd

from .common import USER_AGENT, load_city, log, processed_dir, raw_dir, record_source

# Free-flow urban speed assumptions (km/h) by OSM highway class. OSM maxspeed tags are
# legal limits and rarely tagged in Patna, so a single documented table is used instead.
FREE_FLOW_KPH: Dict[str, float] = {
    "motorway": 60, "motorway_link": 45, "trunk": 45, "trunk_link": 35,
    "primary": 40, "primary_link": 30, "secondary": 35, "secondary_link": 28,
    "tertiary": 30, "tertiary_link": 25, "unclassified": 25, "residential": 20,
    "living_street": 10, "service": 15, "road": 20,
}

FEATURE_QUERIES: Dict[str, Dict[str, Union[bool, str, List[str]]]] = {
    "water": {
        "natural": ["water", "wetland"],
        "water": True,
        "waterway": ["river", "riverbank", "canal", "drain", "stream", "ditch"],
        "landuse": ["reservoir", "basin"],
    },
    "green": {
        "leisure": ["park", "garden", "golf_course", "pitch", "stadium", "nature_reserve"],
        "landuse": ["grass", "forest", "meadow", "recreation_ground", "village_green",
                    "farmland", "orchard", "cemetery"],
        "natural": ["wood", "scrub", "grassland", "sand", "beach"],
    },
    "facilities": {
        "amenity": ["hospital", "clinic", "school", "college", "university", "fire_station", "police"],
        "healthcare": ["hospital", "clinic"],
    },
    "places": {
        "place": ["suburb", "neighbourhood", "quarter", "locality", "village", "hamlet", "town"],
        "landuse": ["residential"],
    },
    "landmarks": {
        "tourism": ["attraction", "museum", "zoo"],
        "historic": True,
        "railway": ["station"],
        "aeroway": ["aerodrome"],
        "leisure": ["stadium"],
    },
    "rail": {"railway": ["rail"]},
}

KEEP_COLUMNS = [
    "name", "name:en", "name:hi", "amenity", "healthcare", "natural", "water", "waterway",
    "landuse", "leisure", "place", "tourism", "historic", "railway", "aeroway", "building",
    "beds", "operator", "operator:type", "isced:level", "addr:full", "addr:street", "phone",
    "website", "emergency", "opening_hours", "wikidata",
]


def _configure() -> None:
    ox.settings.use_cache = True
    ox.settings.log_console = False
    ox.settings.requests_timeout = 300
    ox.settings.http_user_agent = USER_AGENT


def _clean_features(gdf: gpd.GeoDataFrame) -> gpd.GeoDataFrame:
    gdf = gdf.reset_index()
    gdf["osm_id"] = gdf["element"].str[0] + gdf["id"].astype(str)
    cols = ["osm_id"] + [c for c in KEEP_COLUMNS if c in gdf.columns] + ["geometry"]
    gdf = gdf[cols].copy()
    gdf.columns = [c.replace(":", "_") for c in gdf.columns]
    return gdf


def fetch_osm(city_id: str) -> None:
    city = load_city(city_id)
    west, south, east, north = city["bbox"]
    bbox = (west, south, east, north)
    raw = raw_dir(city_id)
    out = processed_dir(city_id)
    ox.settings.cache_folder = str(raw / "overpass_cache")
    _configure()

    log.info("Downloading drivable road network...")
    graph = ox.graph_from_bbox(bbox, network_type="drive", simplify=True, retain_all=False,
                               truncate_by_edge=True)
    graph = ox.add_edge_speeds(graph, hwy_speeds=FREE_FLOW_KPH, fallback=20)
    # Override tagged maxspeed so every edge uses the documented free-flow table.
    for _, _, data in graph.edges(data=True):
        hwy = data.get("highway")
        hwy = hwy[0] if isinstance(hwy, list) else hwy
        data["highway"] = hwy
        data["speed_kph"] = float(FREE_FLOW_KPH.get(hwy, 20))
    graph = ox.add_edge_travel_times(graph)
    ox.save_graphml(graph, out / "roads_drive.graphml")
    log.info("Road graph: %s nodes, %s edges", graph.number_of_nodes(), graph.number_of_edges())

    for name, tags in FEATURE_QUERIES.items():
        log.info("Downloading OSM %s...", name)
        with warnings.catch_warnings():
            warnings.simplefilter("ignore")
            try:
                gdf = ox.features_from_bbox(bbox, tags=tags)
            except ox._errors.InsufficientResponseError:  # no features of this kind
                gdf = gpd.GeoDataFrame(columns=["geometry"], geometry="geometry", crs="EPSG:4326")
        if len(gdf):
            gdf = _clean_features(gdf)
        gdf.to_parquet(out / f"osm_{name}.parquet")
        log.info("OSM %s: %s features", name, len(gdf))

    record_source(
        city_id, "openstreetmap",
        provider="OpenStreetMap contributors via Overpass API (OSMnx)",
        url="https://overpass-api.de/api/interpreter", license="ODbL 1.0",
        notes="Drive network + water, green, facilities, places, landmarks, rail. Raw Overpass "
              "responses cached in overpass_cache/.",
        free_flow_speed_assumptions_kph=FREE_FLOW_KPH,
    )


if __name__ == "__main__":  # pragma: no cover
    pd.set_option("display.width", 200)
