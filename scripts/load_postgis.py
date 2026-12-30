"""Copy a built city (data/processed/<city>/*.parquet) into PostgreSQL + PostGIS.

Usage (from repo root, with backend/requirements-postgis.txt installed):
    export ATLAS_PG_URL=postgresql+psycopg2://atlas:atlas@localhost:5432/atlas
    backend/venv/bin/python scripts/load_postgis.py --city patna

Creates the schema from db/postgis/schema.sql, then appends rows. The FastAPI backend still reads the
DuckDB file; switching its SpatialStore to PostGIS is the next step (see docs/HANDOFF.md).
NOTE: written for the PostGIS migration path but not run in the original development environment,
which had no PostGIS server available.
"""
from __future__ import annotations

import argparse
import json
import os
from pathlib import Path

import geopandas as gpd
import pandas as pd
from shapely.geometry import box
from sqlalchemy import create_engine, text

ROOT = Path(__file__).resolve().parents[1]
TABLES = ["buildings", "roads", "facilities", "zones", "pop_history", "localities"]


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--city", default="patna")
    args = ap.parse_args()
    url = os.environ.get("ATLAS_PG_URL")
    if not url:
        raise SystemExit("Set ATLAS_PG_URL, e.g. postgresql+psycopg2://atlas:atlas@localhost:5432/atlas")
    engine = create_engine(url)
    processed = ROOT / "data" / "processed" / args.city
    city = json.loads((ROOT / "config" / "cities" / f"{args.city}.json").read_text())
    meta = json.loads((processed / "derive_meta.json").read_text())
    manifest = json.loads((ROOT / "data" / "raw" / args.city / "manifest.json").read_text())

    with engine.begin() as con:
        con.execute(text((ROOT / "db" / "postgis" / "schema.sql").read_text()))
        for t in reversed(TABLES + ["water", "green", "data_sources"]):
            con.execute(text(f"DELETE FROM atlas.{t} WHERE city_id = :c"), {"c": args.city})
        con.execute(text("DELETE FROM atlas.cities WHERE id = :c"), {"c": args.city})
        con.execute(text("INSERT INTO atlas.cities VALUES (:id, :n, :s, :co, :cfg, :dm, ST_GeomFromText(:wkt, 4326))"),
                    {"id": args.city, "n": city["name"], "s": city.get("state"), "co": city["country"],
                     "cfg": json.dumps(city), "dm": json.dumps(meta), "wkt": box(*city["bbox"]).wkt})
        for key, value in manifest.items():
            con.execute(text("INSERT INTO atlas.data_sources VALUES (:c, :k, :m)"),
                        {"c": args.city, "k": key, "m": json.dumps(value)})

    for name in TABLES:
        gdf = gpd.read_parquet(processed / f"{name}.parquet")
        gdf.insert(0, "city_id", args.city)
        gdf = gdf.rename_geometry("geom")
        if name == "facilities":
            extra = [c for c in gdf.columns if c not in {"city_id", "facility_id", "type", "name", "source", "source_ref",
                                                          "confidence", "node", "snap_dist_m", "geom"}]
            gdf["attributes"] = pd.Series(gdf[extra].astype(str).to_dict(orient="records")).map(json.dumps).values
            gdf = gdf.drop(columns=extra)
        gdf.to_postgis(name, engine, schema="atlas", if_exists="append", index=False)
        print(f"loaded atlas.{name}: {len(gdf)} rows")
    for name, src in (("water", "osm_water"), ("green", "osm_green")):
        gdf = gpd.read_parquet(processed / f"{src}.parquet")[["osm_id", "name", "geometry"]].rename_geometry("geom")
        gdf.insert(0, "fid", range(len(gdf)))
        gdf.insert(0, "city_id", args.city)
        gdf["kind"] = None
        gdf.to_postgis(name, engine, schema="atlas", if_exists="append", index=False)
        print(f"loaded atlas.{name}: {len(gdf)} rows")


if __name__ == "__main__":
    main()
