"""Locality names (GeoNames) and supplementary facilities (Overture Places)."""
from __future__ import annotations

import io
import zipfile

import duckdb
import geopandas as gpd
from shapely.geometry import Point

from .common import cache_dir, download, load_city, log, raw_dir, record_source

GEONAMES_URL = "https://download.geonames.org/export/dump/{iso2}.zip"
# Overture taxonomy -> ATLAS facility type. Pre-schools and coaching ("specialty_school")
# are excluded; colleges are kept separately as higher education.
OVERTURE_CATEGORIES = {
    "hospital": "hospital",
    "primary_care_or_general_clinic": "clinic",
    "pediatric_clinic": "clinic",
    "elementary_school": "school",
    "middle_school": "school",
    "high_school": "school",
    "college_university": "higher_education",
    "police_station": "police",
    "fire_station": "fire_station",
}
MIN_CONFIDENCE = 0.75


def fetch_places(city_id: str) -> None:
    city = load_city(city_id)
    west, south, east, north = city["bbox"]
    raw = raw_dir(city_id)

    # ---- GeoNames populated places (PPL*) -------------------------------------------
    iso2 = {"IND": "IN"}.get(city["country_iso3"], city["country_iso3"][:2])
    archive = cache_dir() / f"geonames_{iso2}.zip"
    download(GEONAMES_URL.format(iso2=iso2), archive)
    rows = []
    with zipfile.ZipFile(archive) as zf, zf.open(f"{iso2}.txt") as fh:
        for line in io.TextIOWrapper(fh, encoding="utf-8"):
            p = line.rstrip("\n").split("\t")
            lat, lon = float(p[4]), float(p[5])
            if p[6] == "P" and south - 0.01 <= lat <= north + 0.01 and west - 0.01 <= lon <= east + 0.01:
                rows.append({"geonameid": int(p[0]), "name": p[1], "asciiname": p[2],
                             "feature_code": p[7], "population": int(p[14] or 0), "geometry": Point(lon, lat)})
    archive.unlink(missing_ok=True)
    gn = gpd.GeoDataFrame(rows, geometry="geometry", crs="EPSG:4326")
    gn.to_parquet(raw / "geonames_localities.parquet")
    log.info("GeoNames populated places: %s", len(gn))
    record_source(city_id, "geonames", provider="GeoNames", url=GEONAMES_URL.format(iso2=iso2),
                  license="CC BY 4.0", rows=len(gn),
                  notes="Populated-place points (PPL, PPLX) used to name analysis zones.")

    # ---- Overture places (facility categories only) ---------------------------------
    release = city["sources"]["overture_release"]
    con = duckdb.connect()
    for ext in ("spatial", "httpfs"):
        con.execute(f"INSTALL {ext}; LOAD {ext};")
    con.execute("SET s3_region='us-west-2'")
    cats = ", ".join(f"'{c}'" for c in OVERTURE_CATEGORIES)
    df = con.execute(f"""
        SELECT id, names.primary AS name, basic_category AS category, confidence,
               operating_status, addresses[1].freeform AS address, sources[1].dataset AS source_dataset,
               ST_X(geometry) AS lon, ST_Y(geometry) AS lat
        FROM read_parquet('s3://overturemaps-us-west-2/release/{release}/theme=places/type=place/*',
                          hive_partitioning=1)
        WHERE bbox.xmin > {west} AND bbox.xmax < {east} AND bbox.ymin > {south} AND bbox.ymax < {north}
          AND basic_category IN ({cats}) AND confidence >= {MIN_CONFIDENCE}
          AND coalesce(operating_status, 'open') = 'open'
    """).df()
    gdf = gpd.GeoDataFrame(df.drop(columns=["lon", "lat"]),
                           geometry=gpd.points_from_xy(df["lon"], df["lat"]), crs="EPSG:4326")
    gdf["type"] = gdf["category"].map(OVERTURE_CATEGORIES)
    gdf.to_parquet(raw / "overture_places_facilities.parquet")
    log.info("Overture facility places (confidence >= %.2f): %s", MIN_CONFIDENCE,
             gdf["type"].value_counts().to_dict())
    record_source(city_id, "overture_places", provider="Overture Maps Foundation (Places)", release=release,
                  url=f"s3://overturemaps-us-west-2/release/{release}/theme=places/",
                  license="CDLA-Permissive-2.0", rows=len(gdf),
                  notes=f"Facility categories only, confidence >= {MIN_CONFIDENCE}; supplements OSM.")
