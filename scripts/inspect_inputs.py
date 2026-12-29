"""Quick look at acquired inputs: place names, water names, facility types."""
import sys
import warnings

import geopandas as gpd
import pandas as pd

warnings.filterwarnings("ignore")
sys.path.insert(0, "backend")
from pipeline.derive import _read_geoparquet  # noqa: E402

P = "data/processed/patna/"
R = "data/raw/patna/"
pl = gpd.read_parquet(P + "osm_places.parquet")
print("places cols:", [c for c in pl.columns if c in ("name", "name_en", "place", "landuse")])
print(pl[[c for c in ("name", "name_en", "place", "landuse") if c in pl.columns]].fillna("").to_string(max_rows=60))
w = gpd.read_parquet(P + "osm_water.parquet")
print("\nwater named:", w[w["name"].notna()][["osm_id", "name", "waterway", "natural", "water"]].to_string(max_rows=30))
print("\nwater geom types:", w.geom_type.value_counts().to_dict(), "| waterway:", w.get("waterway").value_counts().to_dict())
f = gpd.read_parquet(P + "osm_facilities.parquet")
print("\nfacility amenity:", f["amenity"].value_counts().to_dict())
for k in ("overture_division", "overture_division_area"):
    d = _read_geoparquet(R + k + ".parquet")
    print("\n" + k, d[["name", "subtype"]].to_string())
b = pd.read_parquet(R + "overture_buildings.parquet", columns=["class", "source_dataset"])
print("\nbuilding sources:", b["source_dataset"].value_counts().to_dict())
print("building classes:", b["class"].value_counts(dropna=False).head(12).to_dict())
