"""Probe: Overture places schema/categories near Patna, and GeoNames locality names."""
import io
import time
import zipfile

import duckdb
import httpx

BBOX = (85.07, 25.575, 85.20, 25.655)
t = time.time()
con = duckdb.connect()
for ext in ("spatial", "httpfs"):
    con.execute(f"LOAD {ext};")
con.execute("SET s3_region='us-west-2'")
src = "read_parquet('s3://overturemaps-us-west-2/release/2026-12-16.0/theme=places/type=place/*', hive_partitioning=1)"
cols = con.execute(f"DESCRIBE SELECT * FROM {src} LIMIT 0").fetchall()
print("place columns:", [(c[0], c[1][:60]) for c in cols], flush=True)
w, s, e, n = BBOX
has_cat = any(c[0] == "categories" for c in cols)
cat_expr = "categories.primary" if has_cat else "basic_category"
rows = con.execute(f"""
    SELECT {cat_expr} AS cat, count(*) AS n, round(avg(confidence), 2) AS conf
    FROM {src}
    WHERE bbox.xmin > {w} AND bbox.xmax < {e} AND bbox.ymin > {s} AND bbox.ymax < {n}
      AND ({cat_expr} ILIKE '%school%' OR {cat_expr} ILIKE '%hospital%' OR {cat_expr} ILIKE '%fire%'
           OR {cat_expr} ILIKE '%police%' OR {cat_expr} ILIKE '%clinic%' OR {cat_expr} ILIKE '%college%')
    GROUP BY 1 ORDER BY 2 DESC
""").fetchall()
print("overture facility-like categories:", rows, round(time.time() - t), "s", flush=True)

r = httpx.get("https://download.geonames.org/export/dump/IN.zip", timeout=120)
print("geonames IN.zip bytes", len(r.content))
with zipfile.ZipFile(io.BytesIO(r.content)) as z:
    names = []
    with z.open("IN.txt") as fh:
        for line in io.TextIOWrapper(fh, encoding="utf-8"):
            p = line.rstrip("\n").split("\t")
            lat, lon = float(p[4]), float(p[5])
            if s <= lat <= n and w <= lon <= e and p[6] == "P":
                names.append((p[1], p[7]))
print("geonames populated places in bbox:", len(names))
print(sorted(names)[:80])
