"""Build data/<city>.duckdb: spatial tables (EPSG:4326 + EPSG:3857), R-tree indexes, search index.

The schema mirrors db/postgis/schema.sql so the store can be moved to PostGIS later.
"""
from __future__ import annotations

import json
import os
import pickle
import unicodedata
from typing import Iterable, List, Optional

import duckdb
import geopandas as gpd
import numpy as np
import osmnx as ox
import pandas as pd
import shapely

from .common import DATA, load_city, log, processed_dir, raw_dir


def _sanitize(df: pd.DataFrame) -> pd.DataFrame:
    for col in df.columns:
        if df[col].dtype == object:
            df[col] = df[col].map(lambda v: None if v is None or (isinstance(v, float) and np.isnan(v))
                                  else (", ".join(map(str, v)) if isinstance(v, (list, tuple)) else str(v)))
        elif str(df[col].dtype).startswith(("Int", "Float", "boolean")):
            df[col] = df[col].astype(object).where(df[col].notna(), None)
    return df


def _put(con, table: str, gdf: gpd.GeoDataFrame, drop: Iterable[str] = ()) -> None:
    gdf = gdf[gdf.geometry.notna()].copy()
    merc = gdf.geometry.to_crs(3857)
    df = _sanitize(pd.DataFrame(gdf.drop(columns=["geometry", *[d for d in drop if d in gdf.columns]])))
    df["wkb"] = shapely.to_wkb(gdf.geometry.values)
    df["wkb3857"] = shapely.to_wkb(merc.values)
    bounds = merc.bounds
    df["minx"], df["miny"], df["maxx"], df["maxy"] = (bounds[c].values for c in ("minx", "miny", "maxx", "maxy"))
    x0, y0, x1, y1 = merc.total_bounds
    con.register("src_df", df)
    con.execute(f"DROP TABLE IF EXISTS {table}")
    # Hilbert ordering keeps nearby features in the same row groups, so bbox filters on
    # minx/miny/maxx/maxy can skip most of the table (DuckDB zone maps).
    con.execute(
        f"CREATE TABLE {table} AS SELECT * EXCLUDE (wkb, wkb3857), "
        f"ST_GeomFromWKB(wkb) AS geom, ST_GeomFromWKB(wkb3857) AS geom_3857 FROM src_df "
        f"ORDER BY ST_Hilbert(ST_GeomFromWKB(wkb3857), "
        f"{{'min_x': {x0}, 'min_y': {y0}, 'max_x': {x1 + 1}, 'max_y': {y1 + 1}}}::BOX_2D)")
    con.unregister("src_df")
    con.execute(f"CREATE INDEX {table}_rtree ON {table} USING RTREE (geom_3857)")
    log.info("table %-12s %8d rows", table, len(df))


def _norm(text: str) -> str:
    text = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode()
    return " ".join(text.lower().replace("-", " ").split())


def _search_rows(kind: str, table: str, gdf: gpd.GeoDataFrame, id_col: str, name_col: str = "name",
                 detail: Optional[pd.Series] = None) -> List[dict]:
    rows = []
    if name_col not in gdf.columns or gdf.empty:
        return rows
    named = gdf[gdf[name_col].notna() & (gdf[name_col].astype(str).str.strip() != "")]
    if named.empty:
        return rows
    pts = named.geometry.to_crs(3857).representative_point().to_crs(4326)
    for (idx, row), pt in zip(named.iterrows(), pts):
        rows.append({"name": str(row[name_col]).strip(), "name_norm": _norm(str(row[name_col])),
                     "kind": kind, "ref_table": table, "ref_id": str(row[id_col]),
                     "detail": None if detail is None else (None if pd.isna(detail.get(idx)) else str(detail.get(idx))),
                     "lon": round(pt.x, 6), "lat": round(pt.y, 6)})
    return rows


def build_database(city_id: str) -> None:
    city = load_city(city_id)
    out = processed_dir(city_id)
    final = DATA / f"{city_id}.duckdb"
    tmp = DATA / f"{city_id}.building.duckdb"
    tmp.unlink(missing_ok=True)
    con = duckdb.connect(str(tmp))
    con.execute("INSTALL spatial; LOAD spatial;")

    zones = gpd.read_parquet(out / "zones.parquet")
    buildings = gpd.read_parquet(out / "buildings.parquet")
    roads = gpd.read_parquet(out / "roads.parquet")
    facilities = gpd.read_parquet(out / "facilities.parquet")
    areas = gpd.read_parquet(out / "areas.parquet")
    water = gpd.read_parquet(out / "osm_water.parquet")
    green = gpd.read_parquet(out / "osm_green.parquet")
    rail = gpd.read_parquet(out / "osm_rail.parquet")
    landmarks = gpd.read_parquet(out / "osm_landmarks.parquet")
    pop_history = gpd.read_parquet(out / "pop_history.parquet")
    localities_path = out / "localities.parquet"
    localities = gpd.read_parquet(localities_path) if localities_path.exists() else None

    for frame in (water, green, rail, landmarks):
        frame.insert(0, "fid", np.arange(len(frame), dtype=np.int64))
    water["kind"] = water.get("waterway").fillna(water.get("water")).fillna(water.get("natural")).fillna(
        water.get("landuse")).fillna("water")
    green["kind"] = green.get("leisure").fillna(green.get("landuse")).fillna(green.get("natural")).fillna("green")
    landmarks["kind"] = (landmarks.get("tourism").fillna(landmarks.get("railway"))
                         .fillna(landmarks.get("aeroway")).fillna(landmarks.get("leisure"))
                         .fillna(landmarks.get("historic")).fillna("landmark"))

    codes = {"low": 0, "moderate": 1, "high": 2, "very_high": 3, "river_channel": 4}
    zclass = zones.set_index("zone_id")["flood_class"].map(codes)
    buildings["flood_code"] = buildings["zone_id"].map(zclass).fillna(-1).astype(int)
    _put(con, "buildings", buildings)
    _put(con, "roads", roads)
    _put(con, "zones", zones)
    _put(con, "areas", areas)
    _put(con, "facilities", facilities)
    _put(con, "water", water[["fid", "osm_id", "name", "kind", "geometry"]])
    _put(con, "green", green[["fid", "osm_id", "name", "kind", "geometry"]])
    _put(con, "rail", rail[[c for c in ("fid", "osm_id", "name", "railway", "geometry") if c in rail.columns]])
    _put(con, "landmarks", landmarks[[c for c in ("fid", "osm_id", "name", "kind", "geometry") if c in landmarks.columns]])
    _put(con, "pop_history", pop_history)
    if localities is not None:
        _put(con, "localities", localities)

    rows: List[dict] = []
    rows += _search_rows("facility", "facilities", facilities, "facility_id", detail=facilities["type"])
    rows += _search_rows("landmark", "landmarks", landmarks, "osm_id", detail=landmarks["kind"])
    rows += _search_rows("water", "water", water, "osm_id", detail=water["kind"])
    rows += _search_rows("park", "green", green, "osm_id", detail=green["kind"])
    rows += _search_rows("building", "buildings", buildings, "building_id", detail=buildings["class"])
    if localities is not None:
        rows += _search_rows("locality", "localities", localities, "locality_id", detail=localities["feature_code"])
    rows += _search_rows("area", "areas", areas[areas["area_name"] != "Unnamed area"], "area_name", name_col="area_name")
    road_names = roads[roads["name"].notna()].dissolve("name", as_index=False)
    rows += _search_rows("road", "roads", road_names, "name", detail=road_names["highway"])
    search = pd.DataFrame(rows).drop_duplicates(["name_norm", "kind", "ref_id"])
    con.register("search_df", search)
    con.execute("CREATE TABLE search_index AS SELECT * FROM search_df")
    con.unregister("search_df")
    log.info("search_index %d rows", len(search))

    manifest = json.loads((raw_dir(city_id) / "manifest.json").read_text())
    meta = json.loads((out / "derive_meta.json").read_text())
    con.execute("CREATE TABLE dataset_manifest (key VARCHAR PRIMARY KEY, meta JSON)")
    for key, value in manifest.items():
        con.execute("INSERT INTO dataset_manifest VALUES (?, ?)", [key, json.dumps(value)])
    con.execute("CREATE TABLE city (id VARCHAR PRIMARY KEY, config JSON, derive_meta JSON)")
    con.execute("INSERT INTO city VALUES (?, ?, ?)", [city_id, json.dumps(city), json.dumps(meta)])
    con.execute("CHECKPOINT")
    con.close()
    os.replace(tmp, final)

    # Fast-loading routing graph for the API (trusted local artefact).
    graph = ox.load_graphml(out / "roads_drive_annotated.graphml")
    with open(out / "graph.pkl", "wb") as fh:
        pickle.dump(graph, fh, protocol=pickle.HIGHEST_PROTOCOL)
    log.info("Database written to %s (%.1f MB)", final, final.stat().st_size / 1e6)
