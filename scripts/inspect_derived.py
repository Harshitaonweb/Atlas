"""Sanity checks on derived layers (heights, population, flood index, access, names)."""
import json
import warnings

import geopandas as gpd
import numpy as np

warnings.filterwarnings("ignore")
P = "data/processed/patna/"
b = gpd.read_parquet(P + "buildings.parquet")
est = b[b.height_source == "assumed_default"]
print("floors (estimated) distribution:", est.floors.value_counts().sort_index().head(12).to_dict())
print("footprint m2 p10/p50/p90:", np.percentile(b.footprint_m2, [10, 50, 90]).round(0))
z = gpd.read_parquet(P + "zones.parquet")
print("zones", len(z), "pop total", round(z.population.sum()), "density p50/p90",
      np.percentile(z.pop_density_km2, [50, 90]).round(0))
for c in ["elev_m", "rel_elev_m", "height_above_river_m", "slope_deg", "dist_river_m", "building_coverage",
          "drain_km_per_km2", "fluvial_index", "pluvial_index", "flood_index"]:
    print(f"{c:22s} p5/p50/p95", np.nanpercentile(z[c], [5, 50, 95]).round(2))
print("flood classes", z.flood_class.value_counts().to_dict(), "in river", int(z.in_river_channel.sum()))
for c in [c for c in z.columns if c.startswith("access_")]:
    print(f"{c:26s} p50/p90/max", np.nanpercentile(z[c], [50, 90, 100]).round(1), "nan", int(z[c].isna().sum()))
top = z[~z.in_river_channel].nlargest(12, "flood_index")[["zone_id", "area_name", "near_road", "flood_index",
                                                           "rel_elev_m", "height_above_river_m", "population"]]
print(top.to_string())
a = gpd.read_parquet(P + "areas.parquet")
print(a.sort_values("population", ascending=False).head(15)[["area_name", "zones", "population",
                                                             "flood_index_mean"]].to_string())
print(json.dumps(json.load(open(P + "derive_meta.json"))["population"], indent=1))
