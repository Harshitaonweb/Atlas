"""One-off probe: can DuckDB spatial read Overture buildings for central Patna?"""
import time

import duckdb

t = time.time()
con = duckdb.connect()
for ext in ("spatial", "httpfs"):
    con.execute(f"INSTALL {ext}; LOAD {ext};")
con.execute("SET s3_region='us-west-2'")
print("extensions loaded", round(time.time() - t, 1), "s", flush=True)
fns = con.execute(
    "select distinct function_name from duckdb_functions() "
    "where function_name ilike 'st_asmvt%' or function_name ilike 'st_tileenvelope%'"
).fetchall()
print("mvt functions:", fns, flush=True)
q = """
SELECT count(*) AS n, count(height) AS with_height, count(num_floors) AS with_floors
FROM read_parquet('s3://overturemaps-us-west-2/release/2026-12-16.0/theme=buildings/type=building/*',
                  hive_partitioning=1)
WHERE bbox.xmin > 85.07 AND bbox.xmax < 85.20 AND bbox.ymin > 25.575 AND bbox.ymax < 25.655
"""
print("overture buildings:", con.execute(q).fetchall(), round(time.time() - t, 1), "s", flush=True)
