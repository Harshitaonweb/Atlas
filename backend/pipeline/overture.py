"""Overture Maps buildings for the study area (OSM + ML-derived footprints)."""
from __future__ import annotations

import time

import duckdb

from .common import load_city, log, raw_dir, record_source

S3_ROOT = "s3://overturemaps-us-west-2/release"


def fetch_buildings(city_id: str) -> None:
    city = load_city(city_id)
    west, south, east, north = city["bbox"]
    release = city["sources"]["overture_release"]
    out = raw_dir(city_id) / "overture_buildings.parquet"
    con = duckdb.connect()
    for ext in ("spatial", "httpfs"):
        con.execute(f"INSTALL {ext}; LOAD {ext};")
    con.execute("SET s3_region='us-west-2'")
    started = time.time()
    log.info("Querying Overture %s buildings (takes a few minutes)...", release)
    con.execute(
        f"""
        COPY (
          SELECT id,
                 names.primary AS name,
                 class, subtype, height, min_height, num_floors, is_underground,
                 sources[1].dataset AS source_dataset,
                 sources[1].record_id AS source_record_id,
                 geometry
          FROM read_parquet('{S3_ROOT}/{release}/theme=buildings/type=building/*', hive_partitioning=1)
          WHERE bbox.xmin > {west} AND bbox.xmax < {east}
            AND bbox.ymin > {south} AND bbox.ymax < {north}
        ) TO '{out}' (FORMAT PARQUET, COMPRESSION ZSTD)
        """
    )
    count = con.execute(f"SELECT count(*) FROM read_parquet('{out}')").fetchone()[0]
    log.info("Overture buildings: %s rows in %.0fs", count, time.time() - started)
    record_source(
        city_id, "overture_buildings",
        provider="Overture Maps Foundation", release=release,
        url=f"{S3_ROOT}/{release}/theme=buildings/type=building/",
        license="ODbL 1.0 (OSM-derived) / CDLA-Permissive-2.0 (ML-derived); see Overture attribution",
        rows=int(count), file=str(out.name),
    )
    fetch_divisions(city_id, con)


def fetch_divisions(city_id: str, con=None) -> None:
    """Named neighbourhood / locality polygons and points (Overture divisions theme)."""
    city = load_city(city_id)
    west, south, east, north = city["bbox"]
    release = city["sources"]["overture_release"]
    if con is None:
        con = duckdb.connect()
        for ext in ("spatial", "httpfs"):
            con.execute(f"INSTALL {ext}; LOAD {ext};")
        con.execute("SET s3_region='us-west-2'")
    raw = raw_dir(city_id)
    for kind in ("division_area", "division"):
        out = raw / f"overture_{kind}.parquet"
        con.execute(
            f"""
            COPY (
              SELECT id, names.primary AS name, subtype, class,
                     {"division_id," if kind == "division_area" else ""} geometry
              FROM read_parquet('{S3_ROOT}/{release}/theme=divisions/type={kind}/*', hive_partitioning=1)
              WHERE bbox.xmin < {east} AND bbox.xmax > {west}
                AND bbox.ymin < {north} AND bbox.ymax > {south}
                AND subtype IN ('neighborhood', 'microhood', 'macrohood', 'locality', 'localadmin', 'county')
            ) TO '{out}' (FORMAT PARQUET)
            """
        )
        rows = con.execute(f"SELECT subtype, count(*) FROM read_parquet('{out}') GROUP BY 1").fetchall()
        log.info("Overture %s: %s", kind, rows)
    record_source(city_id, "overture_divisions", provider="Overture Maps Foundation", release=release,
                  url=f"{S3_ROOT}/{release}/theme=divisions/", license="ODbL 1.0",
                  notes="Neighbourhood/locality names used to label analysis zones.")
