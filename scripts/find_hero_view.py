"""Find the densest cluster of tall buildings (for the opening camera shot)."""
import duckdb

con = duckdb.connect("data/patna.duckdb", read_only=True)
con.execute("LOAD spatial;")
rows = con.execute("""
    WITH b AS (
      SELECT ST_X(ST_Centroid(geom)) AS lon, ST_Y(ST_Centroid(geom)) AS lat, height_m, footprint_m2
      FROM buildings WHERE height_source = 'open_buildings_25d'
    ), cells AS (
      SELECT round(lon / 0.004) * 0.004 AS clon, round(lat / 0.004) * 0.004 AS clat,
             count(*) FILTER (WHERE height_m >= 15) AS tall, avg(height_m) AS mean_h, count(*) AS n
      FROM b GROUP BY 1, 2
    )
    SELECT clon, clat, tall, round(mean_h, 1) AS mean_h, n FROM cells ORDER BY tall DESC LIMIT 8
""").fetchall()
for r in rows:
    near = con.execute("SELECT name, kind FROM search_index WHERE kind IN ('area','locality','landmark','road') "
                       "ORDER BY (lon - ?)^2 + (lat - ?)^2 LIMIT 2", [r[0], r[1]]).fetchall()
    print(r, near)
print("tallest:", con.execute("SELECT round(height_m,1), floors, ST_X(ST_Centroid(geom)), ST_Y(ST_Centroid(geom)) "
                              "FROM buildings ORDER BY height_m DESC LIMIT 5").fetchall())
