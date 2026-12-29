"""One-off probe: DuckDB spatial MVT function signatures and a tiny round trip."""
import duckdb
import mapbox_vector_tile

con = duckdb.connect()
con.execute("LOAD spatial;")
for name in ("ST_AsMVT", "ST_AsMVTGeom", "ST_TileEnvelope"):
    rows = con.execute(
        "select parameters, parameter_types, return_type, description from duckdb_functions() "
        "where function_name = ?", [name]).fetchall()
    for r in rows:
        print(name, r[0], r[1], "->", r[2])
blob = con.execute("""
    SELECT ST_AsMVT({'geometry': ST_AsMVTGeom(g, ST_Extent(ST_TileEnvelope(14, 12077, 6985)), 4096, 64, true),
                     'id': 7::BIGINT, 'h': 12.5::DOUBLE}, 'buildings', 4096, 'geometry', 'id')
    FROM (SELECT ST_Buffer(ST_Centroid(ST_TileEnvelope(14, 12077, 6985)), 50) AS g)
""").fetchone()[0]
decoded = mapbox_vector_tile.decode(blob)
layer = decoded["buildings"]
print("bytes", len(blob), "features", len(layer["features"]), "id", layer["features"][0].get("id"),
      "props", layer["features"][0]["properties"])
