"""Derive analysis-ready layers from raw sources.

Outputs (data/processed/<city>/):
  buildings.parquet   footprints with height + provenance and population share
  roads.parquet       undirected road segments (display/selection) with traffic-model attributes
  facilities.parquet  normalised public facilities snapped to the road graph
  zones.parquet       ~125 m hex analysis zones: terrain, exposure, population, flood index, access
  pop_history.parquet WorldPop 1 km cells with population 2000-2020
  areas.parquet       named neighbourhood areas (Overture divisions) with aggregated stats
Every modelled column is documented in docs/MODELS.md.
"""
from __future__ import annotations

import json
import math
from pathlib import Path
from typing import Dict, List

import geopandas as gpd
import networkx as nx
import numpy as np
import osmnx as ox
import pandas as pd
import rasterio
import shapely
from rasterio import features as rfeatures
from rasterio.warp import Resampling, calculate_default_transform, reproject
from scipy import ndimage
from scipy.spatial import cKDTree
from shapely.geometry import Polygon, box

from .common import load_city, log, processed_dir, raw_dir

FLOOR_HEIGHT_M = 3.2
WGS84 = "EPSG:4326"

FACILITY_TYPES = {
    "hospital": "hospital", "clinic": "clinic", "school": "school", "college": "higher_education",
    "university": "higher_education", "fire_station": "fire_station", "police": "police",
}
# Facility types used for accessibility analysis and their default service thresholds.
ACCESS_TYPES = {
    "hospital": {"metric": "time", "threshold": 10.0, "unit": "min drive"},
    "clinic": {"metric": "time", "threshold": 8.0, "unit": "min drive"},
    "school": {"metric": "distance", "threshold": 1000.0, "unit": "m network distance"},
    "fire_station": {"metric": "time", "threshold": 8.0, "unit": "min drive"},
    "police": {"metric": "time", "threshold": 10.0, "unit": "min drive"},
}
ACCESS_SPEED_KPH = 15.0  # zone centroid -> nearest road node connector speed

# Flood susceptibility weights. Two hazards are scored separately (expert-judgement weights,
# not calibrated): river (fluvial) flooding and rainfall waterlogging (pluvial).
FLUVIAL_WEIGHTS = {"f_low_height": 0.50, "f_river": 0.35, "f_flat": 0.15}
PLUVIAL_WEIGHTS = {"f_depression": 0.45, "f_impervious": 0.25, "f_drainage_gap": 0.15, "f_flat": 0.10,
                   "f_water": 0.05}
DEFAULT_FLOORS = 2  # assumed storeys for buildings without height/floor tags

RESIDENTIAL_WEIGHT = {  # dasymetric weights by Overture building class
    None: 1.0, "residential": 1.0, "house": 1.0, "apartments": 1.0, "detached": 1.0,
    "semidetached_house": 1.0, "terrace": 1.0, "dormitory": 1.0, "hut": 1.0,
    "commercial": 0.3, "retail": 0.3, "office": 0.2, "industrial": 0.1, "warehouse": 0.05,
    "school": 0.05, "college": 0.05, "university": 0.05, "hospital": 0.1, "religious": 0.05,
    "temple": 0.05, "mosque": 0.05, "church": 0.05, "civic": 0.1, "government": 0.1,
    "public": 0.1, "train_station": 0.0, "transportation": 0.0, "parking": 0.0, "garage": 0.05,
    "roof": 0.0, "service": 0.05, "construction": 0.2,
}


# --------------------------------------------------------------------------------------
# helpers
# --------------------------------------------------------------------------------------
def _read_geoparquet(path: Path) -> gpd.GeoDataFrame:
    try:
        gdf = gpd.read_parquet(path)
        if gdf.crs is None or gdf.crs.to_string() in ("OGC:CRS84", "CRS84"):
            gdf = gdf.set_crs(WGS84, allow_override=True)  # CRS84 = lon/lat WGS84, same axis order
        elif gdf.crs.to_epsg() != 4326:
            gdf = gdf.to_crs(WGS84)
        return gdf
    except ValueError:  # parquet written without GeoParquet metadata -> WKB column
        df = pd.read_parquet(path)
        geom = shapely.from_wkb(df.pop("geometry").values)
        return gpd.GeoDataFrame(df, geometry=geom, crs=WGS84)


def _hex_grid(bounds, radius: float) -> gpd.GeoSeries:
    minx, miny, maxx, maxy = bounds
    dx, dy = 1.5 * radius, math.sqrt(3) * radius
    angles = np.deg2rad(np.arange(0, 360, 60))
    unit = np.c_[np.cos(angles), np.sin(angles)] * radius
    polys = []
    for col in range(int((maxx - minx) / dx) + 2):
        x = minx + col * dx
        yoff = dy / 2 if col % 2 else 0.0
        for row in range(int((maxy - miny) / dy) + 2):
            y = miny + row * dy + yoff
            polys.append(Polygon(unit + [x, y]))
    return gpd.GeoSeries(polys)


def _ramp(values, start, end):
    """Linear 0..1 ramp: 1 at `start`, 0 at `end` (works for increasing or decreasing)."""
    values = np.asarray(values, dtype=float)
    return np.clip((values - end) / (start - end), 0.0, 1.0)


# --------------------------------------------------------------------------------------
# terrain
# --------------------------------------------------------------------------------------
def _terrain(dem_path: Path, crs_utm: str):
    """Reproject the DSM to UTM 30 m and derive a ground-surface approximation.

    Copernicus GLO-30 is a surface model (includes buildings/trees). A grey opening
    (min then max filter, ~210 m) followed by Gaussian smoothing approximates bare ground;
    DSM - ground approximates above-ground object height (nDSM).
    """
    with rasterio.open(dem_path) as src:
        transform, width, height = calculate_default_transform(
            src.crs, crs_utm, src.width, src.height, *src.bounds, resolution=30)
        dsm = np.full((height, width), np.nan, dtype="float32")
        reproject(rasterio.band(src, 1), dsm, src_transform=src.transform, src_crs=src.crs,
                  dst_transform=transform, dst_crs=crs_utm, resampling=Resampling.bilinear,
                  dst_nodata=np.nan)
    fill = np.nanmedian(dsm)
    dsm_filled = np.where(np.isnan(dsm), fill, dsm)
    ground = ndimage.grey_opening(dsm_filled, size=(7, 7))
    ground = ndimage.gaussian_filter(ground, sigma=2)
    gy, gx = np.gradient(ground, 30.0)
    slope = np.degrees(np.arctan(np.hypot(gx, gy)))
    ndsm = np.clip(dsm_filled - ground, 0, None)
    return {"dsm": dsm_filled, "ground": ground, "slope": slope, "ndsm": ndsm,
            "transform": transform, "shape": (height, width)}


def _footprint_heights(path: Path, bld_utm: gpd.GeoDataFrame) -> np.ndarray:
    """Median Open Buildings 2.5D height of the building pixels (presence > 0.3) inside each footprint.

    Footprints smaller than one 4 m pixel fall back to the pixel under their centroid. Returns NaN where
    the raster has no building signal, so the caller can apply the documented default.
    """
    with rasterio.open(path) as ds:
        hb, pb, tr = ds.read(1), ds.read(2), ds.transform
    labels = rfeatures.rasterize(((g, i + 1) for i, g in enumerate(bld_utm.geometry.values)),
                                 out_shape=hb.shape, transform=tr, fill=0, dtype="int32")
    flat = labels.ravel()
    sel = (flat > 0) & (pb.ravel() > 0.3)
    df = pd.DataFrame({"b": flat[sel] - 1, "h": hb.ravel()[sel]})
    med = df.groupby("b")["h"].median()
    out = np.full(len(bld_utm), np.nan)
    out[med.index.values] = med.values
    missing = np.isnan(out)
    if missing.any():
        c = bld_utm.geometry.values[missing]
        cx, cy = shapely.get_x(shapely.centroid(c)), shapely.get_y(shapely.centroid(c))
        cols, rows = ~tr * (cx, cy)
        rows, cols = rows.astype(int), cols.astype(int)
        ok = (rows >= 0) & (rows < hb.shape[0]) & (cols >= 0) & (cols < hb.shape[1])
        vals = np.full(len(c), np.nan)
        vals[ok] = np.where(pb[rows[ok], cols[ok]] > 0.3, hb[rows[ok], cols[ok]], np.nan)
        out[missing] = vals
    # Values below a single storey are model noise for a mapped footprint; cap implausible extremes.
    return np.where(np.isnan(out), np.nan, np.clip(out, 3.0, 150.0))


def _sample(raster: np.ndarray, transform, xs, ys) -> np.ndarray:
    cols, rows = ~transform * (np.asarray(xs), np.asarray(ys))
    rows = np.clip(rows.astype(int), 0, raster.shape[0] - 1)
    cols = np.clip(cols.astype(int), 0, raster.shape[1] - 1)
    return raster[rows, cols]


# --------------------------------------------------------------------------------------
# main
# --------------------------------------------------------------------------------------
def derive_all(city_id: str) -> None:
    city = load_city(city_id)
    raw, out = raw_dir(city_id), processed_dir(city_id)
    utm = city["projected_crs"]
    bbox_poly = box(*city["bbox"])
    bbox_utm = gpd.GeoSeries([bbox_poly], crs=WGS84).to_crs(utm).iloc[0]

    terrain = _terrain(raw / "dem_copernicus_glo30.tif", utm)
    tr = terrain["transform"]

    # ---------------- water, river ----------------
    water = gpd.read_parquet(out / "osm_water.parquet")
    water = water[water.geometry.notna()].to_crs(utm)
    names = city["rivers"][0]["match_names"]
    name_cols = [c for c in ("name", "name_en", "name_hi") if c in water.columns]
    is_river_name = np.zeros(len(water), dtype=bool)
    for col in name_cols:
        is_river_name |= water[col].fillna("").str.contains("|".join(names), case=False).values
    river_polys = water[is_river_name & water.geom_type.isin(["Polygon", "MultiPolygon"])]
    if river_polys.empty:  # fall back to the largest water polygon in the study area
        polys = water[water.geom_type.isin(["Polygon", "MultiPolygon"])]
        river_polys = polys.loc[[polys.area.idxmax()]]
    river_geom = shapely.union_all(river_polys.geometry.values)
    river_geom_clip = river_geom.intersection(bbox_utm.buffer(2000))
    river_mask = rfeatures.rasterize([(river_geom_clip, 1)], out_shape=terrain["shape"],
                                     transform=tr, fill=0).astype(bool)
    river_level = float(np.percentile(terrain["dsm"][river_mask], 10)) if river_mask.any() else \
        float(np.percentile(terrain["ground"], 2))
    log.info("Ganga reference water level from DSM (p10 inside river polygon): %.1f m", river_level)
    drains = water[water.get("waterway").isin(["drain", "canal", "ditch", "stream"])] \
        if "waterway" in water.columns else water.iloc[0:0]

    # ---------------- buildings ----------------
    bld = _read_geoparquet(raw / "overture_buildings.parquet")
    bld = bld[bld.geometry.notna() & bld.geom_type.isin(["Polygon", "MultiPolygon"])]
    if "is_underground" in bld.columns:
        bld = bld[bld["is_underground"] != True]  # noqa: E712
    bld = bld.reset_index(drop=True)
    bld_utm = bld.to_crs(utm)
    area = bld_utm.area.values
    cent = bld_utm.geometry.centroid

    height = np.full(len(bld), np.nan)
    source = np.array(["assumed_default"] * len(bld), dtype=object)
    tag_h = pd.to_numeric(bld.get("height"), errors="coerce").values
    tag_f = pd.to_numeric(bld.get("num_floors"), errors="coerce").values
    has_h, has_f = ~np.isnan(tag_h), ~np.isnan(tag_f)
    height[has_h] = tag_h[has_h]
    source[has_h] = "tagged_height"
    use_f = ~has_h & has_f
    height[use_f] = tag_f[use_f] * FLOOR_HEIGHT_M
    source[use_f] = "tagged_floors"
    est = np.isnan(height)
    h25_path = next(iter(sorted(raw.glob("open_buildings_25d_*_4m.tif"), reverse=True)), None)
    if h25_path is not None and est.any():
        h25 = _footprint_heights(h25_path, bld_utm)
        use25 = est & ~np.isnan(h25)
        height[use25] = h25[use25]
        source[use25] = "open_buildings_25d"
        est = np.isnan(height)
    height[est] = DEFAULT_FLOORS * FLOOR_HEIGHT_M
    floors = np.where(has_f, tag_f, np.maximum(1, np.round(height / FLOOR_HEIGHT_M)))

    bld_out = gpd.GeoDataFrame({
        "building_id": np.arange(len(bld), dtype=np.int64),
        "overture_id": bld["id"].values,
        "name": bld.get("name"),
        "class": bld.get("class"),
        "subtype": bld.get("subtype"),
        "height_m": np.round(height, 1),
        "floors": floors.astype(int),
        "height_source": source,
        "footprint_m2": np.round(area, 1),
        "source_dataset": bld.get("source_dataset"),
        "source_record_id": bld.get("source_record_id"),
    }, geometry=bld.geometry.values, crs=WGS84)
    log.info("Buildings: %s | height sources %s", len(bld_out), pd.Series(source).value_counts().to_dict())

    # ---------------- zones (hex grid) ----------------
    radius = city["analysis"]["zone_hex_radius_m"]
    hexes = _hex_grid(bbox_utm.bounds, radius)
    hexes = hexes[hexes.centroid.within(bbox_utm)].reset_index(drop=True)
    zones = gpd.GeoDataFrame({"zone_id": np.arange(len(hexes), dtype=np.int64)}, geometry=hexes, crs=utm)
    zc = zones.geometry.centroid
    zones["zone_area_m2"] = zones.area

    labels = rfeatures.rasterize(((g, i + 1) for i, g in enumerate(zones.geometry)),
                                 out_shape=terrain["shape"], transform=tr, fill=0, dtype="int32")
    flat = labels.ravel()
    valid = flat > 0
    px = pd.DataFrame({"z": flat[valid] - 1, "ground": terrain["ground"].ravel()[valid],
                       "slope": terrain["slope"].ravel()[valid]})
    agg = px.groupby("z").agg(elev=("ground", "mean"), elev_min=("ground", "min"), slope=("slope", "mean"))
    agg = agg.reindex(zones.zone_id)
    # zones smaller than a pixel footprint fall back to point samples
    missing = agg["elev"].isna().values
    if missing.any():
        agg.loc[missing, "elev"] = _sample(terrain["ground"], tr, zc.x.values[missing], zc.y.values[missing])
        agg.loc[missing, "elev_min"] = agg.loc[missing, "elev"]
        agg.loc[missing, "slope"] = _sample(terrain["slope"], tr, zc.x.values[missing], zc.y.values[missing])
    zones["elev_m"] = agg["elev"].values.round(2)
    zones["elev_min_m"] = agg["elev_min"].values.round(2)
    zones["slope_deg"] = agg["slope"].values.round(3)

    tree = cKDTree(np.c_[zc.x.values, zc.y.values])
    neigh = tree.query_ball_point(np.c_[zc.x.values, zc.y.values], r=city["analysis"]["tpi_radius_m"])
    elev = zones["elev_m"].values
    zones["rel_elev_m"] = np.round([elev[i] - elev[n].mean() for i, n in enumerate(neigh)], 2)
    zones["height_above_river_m"] = np.round(elev - river_level, 2)
    zones["dist_river_m"] = np.round(zc.distance(river_geom).values, 0)
    water_union = shapely.union_all(water.geometry.values)
    zones["dist_water_m"] = np.round(zc.distance(water_union).values, 0)

    # drainage density within 500 m of the zone centroid (km of mapped drains per km2)
    if len(drains):
        drain_lines = drains.geometry.boundary.where(drains.geom_type.str.contains("Polygon"), drains.geometry)
        drain_union = shapely.union_all(drain_lines.values)
        buf = zc.buffer(500)
        zones["drain_km_per_km2"] = np.round(
            buf.intersection(drain_union).length.values / 1000 / (math.pi * 0.25), 3)
    else:
        zones["drain_km_per_km2"] = 0.0

    # building coverage (impervious proxy) and volume
    bjoin = gpd.sjoin(gpd.GeoDataFrame({"b": bld_out.index, "area": area,
                                        "vol": area * bld_out["floors"].values},
                                       geometry=cent.values, crs=utm),
                      zones[["zone_id", "geometry"]], predicate="within", how="inner")
    cov = bjoin.groupby("zone_id").agg(b_area=("area", "sum"), b_count=("b", "count"))
    zones = zones.merge(cov, left_on="zone_id", right_index=True, how="left")
    zones[["b_area", "b_count"]] = zones[["b_area", "b_count"]].fillna(0)
    zones["building_count"] = zones.pop("b_count").astype(int)
    zones["building_coverage"] = np.round(np.clip(zones.pop("b_area") / zones["zone_area_m2"], 0, 1), 3)
    bld_out["zone_id"] = -1
    bld_out.loc[bjoin["b"].values, "zone_id"] = bjoin["zone_id"].values

    # ---------------- population (dasymetric disaggregation of WorldPop 2020 1 km) ----------
    zones, bld_out, pop_meta = _population(city, raw, zones, bld_out, bld_utm, cent, utm)

    # ---------------- flood susceptibility (relative index) ----------------
    zones["f_depression"] = _ramp(zones["rel_elev_m"], -2.5, 1.5)
    zones["f_low_height"] = _ramp(zones["height_above_river_m"], 3.0, 12.0)
    zones["f_river"] = np.exp(-zones["dist_river_m"].values / 1000.0)
    zones["f_flat"] = _ramp(zones["slope_deg"], 0.3, 2.0)
    zones["f_impervious"] = np.clip(zones["building_coverage"] / 0.6, 0, 1)
    zones["f_drainage_gap"] = 1 - np.clip(zones["drain_km_per_km2"] / 4.0, 0, 1)
    zones["f_water"] = np.exp(-zones["dist_water_m"].values / 300.0)
    river_channel = zones.geometry.centroid.within(river_geom).values
    zones["in_river_channel"] = river_channel
    zones["fluvial_index"] = np.round(100 * sum(zones[k] * w for k, w in FLUVIAL_WEIGHTS.items()), 1)
    zones["pluvial_index"] = np.round(100 * sum(zones[k] * w for k, w in PLUVIAL_WEIGHTS.items()), 1)
    zones["flood_index"] = np.maximum(zones["fluvial_index"], zones["pluvial_index"])
    zones["dominant_hazard"] = np.where(zones["fluvial_index"] >= zones["pluvial_index"], "river", "rainfall")
    land = ~river_channel
    p50, p75, p90 = np.percentile(zones.loc[land, "flood_index"], [50, 75, 90])
    zones["flood_class"] = np.select(
        [~land, zones["flood_index"] >= p90, zones["flood_index"] >= p75, zones["flood_index"] >= p50],
        ["river_channel", "very_high", "high", "moderate"], default="low")
    for k in sorted(set(FLUVIAL_WEIGHTS) | set(PLUVIAL_WEIGHTS)):
        zones[k] = zones[k].round(3)

    # ---------------- roads, facilities, accessibility ----------------
    graph = ox.load_graphml(out / "roads_drive.graphml")
    roads, graph = _roads(graph, zones, utm)
    facilities = _facilities(out, graph, utm)
    zones = _accessibility(zones, graph, facilities, utm)

    # ---------------- names ----------------
    zones, areas = _names(raw, out, zones, roads, utm)

    # ---------------- persist ----------------
    zones_wgs = zones.to_crs(WGS84)
    cz = zones_wgs.geometry.centroid
    zones_wgs["lon"], zones_wgs["lat"] = cz.x.round(6), cz.y.round(6)
    zones_wgs.to_parquet(out / "zones.parquet")
    areas.to_parquet(out / "areas.parquet")
    bld_out.to_parquet(out / "buildings.parquet")
    roads.to_parquet(out / "roads.parquet")
    facilities.to_parquet(out / "facilities.parquet")
    ox.save_graphml(graph, out / "roads_drive_annotated.graphml")

    meta = {
        "river_reference_level_m": round(river_level, 2),
        "flood_class_breaks": {"p50": round(float(p50), 1), "p75": round(float(p75), 1), "p90": round(float(p90), 1)},
        "flood_weights": {"fluvial": FLUVIAL_WEIGHTS, "pluvial": PLUVIAL_WEIGHTS},
        "flood_classing": "percentiles of max(fluvial, pluvial) over land zones (river channel excluded)",
        "access_types": ACCESS_TYPES,
        "zone_count": int(len(zones)),
        "zone_hex_radius_m": radius,
        "population": pop_meta,
        "building_height_sources": pd.Series(source).value_counts().to_dict(),
    }
    (out / "derive_meta.json").write_text(json.dumps(meta, indent=2, default=float))
    log.info("Derived %s zones, %s buildings, %s road segments, %s facilities",
             len(zones), len(bld_out), len(roads), len(facilities))


def _population(city, raw: Path, zones, bld_out, bld_utm, cent, utm):
    years = city["sources"]["worldpop_1km_years"]
    cells = None
    for year in years:
        path = raw / f"worldpop_{year}_unconstrained_1km.tif"
        with rasterio.open(path) as src:
            arr = src.read(1, masked=True).filled(0).astype(float)
            arr[arr < 0] = 0
            if cells is None:
                rows, cols = np.indices(arr.shape)
                geoms = []
                for r, c in zip(rows.ravel(), cols.ravel()):
                    x0, y0 = src.transform * (c, r)
                    x1, y1 = src.transform * (c + 1, r + 1)
                    geoms.append(box(min(x0, x1), min(y0, y1), max(x0, x1), max(y0, y1)))
                cells = gpd.GeoDataFrame({"cell_id": np.arange(arr.size)}, geometry=geoms, crs=src.crs)
            cells[f"pop_{year}"] = arr.ravel()
    study = box(*city["bbox"])
    cells = cells[cells.intersects(study)].copy()
    cells["frac_in_study"] = (cells.to_crs(utm).intersection(
        gpd.GeoSeries([study], crs=WGS84).to_crs(utm).iloc[0]).area / cells.to_crs(utm).area).round(4)
    cells.to_parquet(processed_dir(city["id"]) / "pop_history.parquet")

    latest = f"pop_{max(years)}"
    cells_utm = cells.to_crs(utm)
    # building weights: footprint area x floors x residential weight
    cls = bld_out["class"].where(bld_out["class"].notna(), None)
    resw = np.array([RESIDENTIAL_WEIGHT.get(c, 0.5) for c in cls])
    weight = bld_out["footprint_m2"].values * bld_out["floors"].values * resw
    cells_utm["pop_eff"] = cells_utm[latest] * cells_utm["frac_in_study"]
    bcell = gpd.sjoin(gpd.GeoDataFrame({"b": np.arange(len(bld_out)), "w": weight},
                                       geometry=cent.values, crs=utm),
                      cells_utm[["cell_id", "pop_eff", "geometry"]], predicate="within", how="inner")
    wsum = bcell.groupby("cell_id")["w"].transform("sum")
    bcell["pop"] = np.where(wsum > 0, bcell["pop_eff"] * bcell["w"] / wsum, 0)
    bld_out["population_est"] = 0.0
    bld_out.loc[bcell["b"].values, "population_est"] = bcell["pop"].values.round(2)

    # cells with population but no buildings: spread by area overlap
    with_b = set(bcell.loc[bcell["w"] > 0, "cell_id"])
    leftovers = cells_utm[~cells_utm["cell_id"].isin(with_b) & (cells_utm["pop_eff"] > 0)]
    zones["population"] = 0.0
    zpop = bld_out[bld_out["zone_id"] >= 0].groupby("zone_id")["population_est"].sum()
    zones.loc[zpop.index, "population"] = zpop.values
    if len(leftovers):
        leftovers = leftovers.assign(cell_area=leftovers.area)
        inter = gpd.overlay(zones[["zone_id", "geometry"]], leftovers[["cell_id", latest, "cell_area", "geometry"]],
                            how="intersection", keep_geom_type=True)
        inter["share"] = inter.area / inter["cell_area"] * inter[latest]
        add = inter.groupby("zone_id")["share"].sum()
        zones.loc[zones.zone_id.isin(add.index), "population"] += add.reindex(
            zones.loc[zones.zone_id.isin(add.index), "zone_id"]).values
    zones["population"] = zones["population"].round(1)
    zones["pop_density_km2"] = (zones["population"] / (zones["zone_area_m2"] / 1e6)).round(0)
    meta = {
        "method": "WorldPop 1 km (unconstrained, top-down) disaggregated to Overture building "
                  "footprints weighted by footprint area x floors x residential class weight",
        "reference_year": max(years),
        "study_area_total": round(float(zones["population"].sum())),
        "worldpop_cells_total_weighted": round(float((cells[latest] * cells["frac_in_study"]).sum())),
        "history_totals": {str(y): round(float((cells[f"pop_{y}"] * cells["frac_in_study"]).sum()))
                           for y in years},
    }
    return zones, bld_out, meta


def _roads(graph: nx.MultiDiGraph, zones, utm):
    """Undirected display segments + synthetic-traffic attributes on the directed graph."""
    log.info("Computing approximate edge betweenness (k=300) for the synthetic traffic model...")
    simple = nx.DiGraph()
    for u, v, data in graph.edges(data=True):
        w = data.get("travel_time", 1.0)
        if not simple.has_edge(u, v) or simple[u][v]["w"] > w:
            simple.add_edge(u, v, w=w)
    btw = nx.edge_betweenness_centrality(simple, k=min(300, simple.number_of_nodes()),
                                         weight="w", seed=42, normalized=True)
    bmax = max(btw.values()) or 1.0

    edges = ox.graph_to_gdfs(graph, nodes=False).reset_index()
    edges["segment_key"] = [f"{min(u, v)}-{max(u, v)}-{k}" for u, v, k in zip(edges.u, edges.v, edges.key)]
    edges["btw"] = [btw.get((u, v), 0.0) / bmax for u, v in zip(edges.u, edges.v)]
    seg_ids = {k: i for i, k in enumerate(pd.unique(edges["segment_key"]))}
    edges["segment_id"] = edges["segment_key"].map(seg_ids).astype(np.int64)
    for (u, v, k), sid, b in zip(zip(edges.u, edges.v, edges.key), edges.segment_id, edges.btw):
        graph[u][v][k]["segment_id"] = int(sid)
        graph[u][v][k]["btw"] = float(round(b, 5))

    def first(val):
        return val[0] if isinstance(val, list) else val

    seg = edges.sort_values("btw", ascending=False).drop_duplicates("segment_id")
    seg_utm = seg.to_crs(utm)
    mid = seg_utm.geometry.interpolate(0.5, normalized=True)
    zjoin = gpd.sjoin_nearest(gpd.GeoDataFrame({"segment_id": seg.segment_id.values}, geometry=mid.values, crs=utm),
                              zones[["zone_id", "building_coverage", "geometry"]], how="left")
    zjoin = zjoin.drop_duplicates("segment_id").set_index("segment_id")
    oneway = seg.groupby("segment_id").size()  # 1 row per segment after dedupe; use graph instead
    directions = edges.groupby("segment_id").size()
    roads = gpd.GeoDataFrame({
        "segment_id": seg.segment_id.values,
        "u": seg.u.values, "v": seg.v.values, "key": seg.key.values,
        "osm_way_id": [str(first(x)) for x in seg.get("osmid")],
        "name": [first(x) if isinstance(first(x), str) else None for x in seg.get("name", pd.Series([None] * len(seg)))],
        "highway": [first(x) for x in seg.highway],
        "lanes": [first(x) for x in seg.get("lanes", pd.Series([None] * len(seg)))],
        "oneway": (directions.reindex(seg.segment_id).values == 1),
        "bridge": [first(x) == "yes" for x in seg.get("bridge", pd.Series([None] * len(seg)))],
        "length_m": seg["length"].astype(float).round(1).values,
        "speed_kph": seg.speed_kph.values,
        "travel_time_s": seg.travel_time.round(1).values,
        "btw": seg.btw.round(5).values,
        "zone_id": zjoin.reindex(seg.segment_id)["zone_id"].values,
        "context_coverage": zjoin.reindex(seg.segment_id)["building_coverage"].values,
    }, geometry=seg.geometry.values, crs=WGS84)
    del oneway
    return roads, graph


def _facilities(out: Path, graph, utm) -> gpd.GeoDataFrame:
    """OSM facilities (primary) + Overture Places (supplementary), de-duplicated."""
    fac = gpd.read_parquet(out / "osm_facilities.parquet")
    fac = fac[fac.geometry.notna()].copy()
    amen = fac["amenity"] if "amenity" in fac.columns else pd.Series([None] * len(fac), index=fac.index)
    hc = fac["healthcare"] if "healthcare" in fac.columns else pd.Series([None] * len(fac), index=fac.index)
    fac["type"] = amen.map(FACILITY_TYPES).fillna(hc.map(FACILITY_TYPES))
    fac = fac[fac["type"].notna()].copy()
    fac["source"] = "openstreetmap"
    fac["source_ref"] = fac["osm_id"]
    fac["confidence"] = np.nan
    fac_utm = fac.to_crs(utm)
    fac_utm = fac_utm.set_geometry(fac_utm.geometry.representative_point())

    ov_path = out.parents[1] / "raw" / out.name / "overture_places_facilities.parquet"
    if ov_path.exists():
        ov = gpd.read_parquet(ov_path).to_crs(utm)
        ov = ov.rename(columns={"address": "addr_full"})
        ov["source"] = "overture_places"
        ov["source_ref"] = ov["id"]
        ov["osm_id"] = None
        fac_utm = pd.concat([fac_utm, ov[["name", "type", "source", "source_ref", "confidence", "addr_full",
                                          "osm_id", "geometry"]]], ignore_index=True)
        fac_utm = gpd.GeoDataFrame(fac_utm, geometry="geometry", crs=utm)

    # de-duplicate: same type and (same normalised name within 250 m, or any name within 60 m).
    # OSM rows sort first so they win over Overture duplicates.
    fac_utm["name_key"] = fac_utm["name"].fillna("").str.lower().str.replace(r"[^a-z0-9 ]", "", regex=True).str.strip()
    fac_utm["_order"] = (fac_utm["source"] != "openstreetmap").astype(int)
    keep, seen = [], []
    for idx, row in fac_utm.sort_values(["_order", "source_ref"]).iterrows():
        dup = False
        for t, nk, g in seen:
            if t == row["type"] and g.distance(row.geometry) < (250 if nk and nk == row["name_key"] else 60):
                dup = True
                break
        if not dup:
            keep.append(idx)
            seen.append((row["type"], row["name_key"], row.geometry))
    fac_utm = fac_utm.loc[keep].drop(columns=["_order"])
    log.info("Facilities by source after de-duplication: %s", fac_utm["source"].value_counts().to_dict())
    nodes = ox.graph_to_gdfs(graph, edges=False).to_crs(utm)
    ntree = cKDTree(np.c_[nodes.geometry.x.values, nodes.geometry.y.values])
    dist, idx = ntree.query(np.c_[fac_utm.geometry.x.values, fac_utm.geometry.y.values])
    fac_utm["node"] = nodes.index.values[idx]
    fac_utm["snap_dist_m"] = dist.round(1)
    fac_wgs = fac_utm.drop(columns=["name_key"]).to_crs(WGS84).reset_index(drop=True)
    fac_wgs.insert(0, "facility_id", np.arange(len(fac_wgs), dtype=np.int64))
    log.info("Facilities by type: %s", fac_wgs["type"].value_counts().to_dict())
    return fac_wgs


def _accessibility(zones, graph, facilities, utm):
    nodes = ox.graph_to_gdfs(graph, edges=False).to_crs(utm)
    ntree = cKDTree(np.c_[nodes.geometry.x.values, nodes.geometry.y.values])
    zc = zones.geometry.centroid
    dist, idx = ntree.query(np.c_[zc.x.values, zc.y.values])
    zones["node"] = nodes.index.values[idx]
    zones["node_dist_m"] = dist.round(1)
    no_access = dist > 600
    connector_min = dist / (ACCESS_SPEED_KPH * 1000 / 60)
    rev = graph.reverse(copy=False)
    for ftype, spec in ACCESS_TYPES.items():
        srcs = set(facilities.loc[facilities["type"] == ftype, "node"])
        if not srcs:
            zones[f"access_{ftype}_min"] = np.nan
            zones[f"access_{ftype}_m"] = np.nan
            continue
        tt = nx.multi_source_dijkstra_path_length(rev, srcs, weight="travel_time")
        dd = nx.multi_source_dijkstra_path_length(rev, srcs, weight="length")
        zones[f"access_{ftype}_min"] = np.round(
            np.array([tt.get(n, np.nan) for n in zones["node"]]) / 60 + connector_min, 2)
        zones[f"access_{ftype}_m"] = np.round(np.array([dd.get(n, np.nan) for n in zones["node"]]) + dist, 0)
        zones.loc[no_access, [f"access_{ftype}_min", f"access_{ftype}_m"]] = np.nan
    zones["road_access"] = ~no_access
    return zones


def _names(raw: Path, out: Path, zones, roads, utm):
    """Label each zone with the nearest named locality point (GeoNames PPL/PPLX + OSM suburbs)
    within 1.5 km, and the nearest named road within 400 m. Extents are approximate."""
    pts: List[gpd.GeoDataFrame] = []
    gn_path = raw / "geonames_localities.parquet"
    if gn_path.exists():
        gn = gpd.read_parquet(gn_path)
        gn = gn[~gn["feature_code"].isin(["PPLA", "PPLA2", "PPLC"])]
        pts.append(gpd.GeoDataFrame({"name": gn["asciiname"].values, "source": "geonames",
                                     "feature_code": gn["feature_code"].values,
                                     "source_ref": gn["geonameid"].astype(str).values},
                                    geometry=gn.geometry.values, crs=WGS84))
    places_path = out / "osm_places.parquet"
    if places_path.exists():
        pl = gpd.read_parquet(places_path)
        if "place" in pl.columns:
            pl = pl[pl["place"].isin(["suburb", "neighbourhood"]) & pl["name"].notna()]
            pts.append(gpd.GeoDataFrame({"name": pl.get("name_en").fillna(pl["name"]).values if "name_en" in pl
                                         else pl["name"].values, "source": "openstreetmap",
                                         "feature_code": pl["place"].values, "source_ref": pl["osm_id"].values},
                                        geometry=pl.geometry.representative_point().values, crs=WGS84))
    localities = pd.concat(pts, ignore_index=True) if pts else gpd.GeoDataFrame(
        columns=["name", "source", "feature_code", "source_ref", "geometry"], geometry="geometry", crs=WGS84)
    localities = gpd.GeoDataFrame(localities, geometry="geometry", crs=WGS84)
    localities["name_key"] = localities["name"].str.lower().str.replace(" ", "")
    localities = localities.sort_values("source", ascending=False).drop_duplicates("name_key").drop(columns="name_key")
    localities.insert(0, "locality_id", np.arange(len(localities), dtype=np.int64))
    localities.to_parquet(out / "localities.parquet")

    zc = gpd.GeoDataFrame(zones[["zone_id"]], geometry=zones.geometry.centroid, crs=utm)
    zones["area_name"] = "Unnamed area"
    zones["name_method"] = None
    if len(localities):
        lp = localities.to_crs(utm)
        tree = cKDTree(np.c_[lp.geometry.x.values, lp.geometry.y.values])
        d, i = tree.query(np.c_[zc.geometry.x.values, zc.geometry.y.values])
        near = d < 1500
        zones.loc[near, "area_name"] = lp["name"].values[i[near]]
        zones.loc[near, "name_method"] = "nearest_locality_point"
    named_roads = roads[roads["name"].notna()].to_crs(utm)
    if len(named_roads):
        hit = gpd.sjoin_nearest(zc, named_roads[["name", "geometry"]], how="left", max_distance=400)
        hit = hit.drop_duplicates("zone_id").set_index("zone_id")
        zones["near_road"] = hit.reindex(zones["zone_id"])["name"].values
    else:
        zones["near_road"] = None
    # aggregate named areas
    grp = zones.groupby("area_name")
    areas = grp.agg(zones=("zone_id", "count"), population=("population", "sum"),
                    flood_index_mean=("flood_index", "mean"), building_count=("building_count", "sum"))
    for col in [c for c in zones.columns if c.startswith("access_") and c.endswith("_min")]:
        areas[f"{col}_popw"] = grp.apply(
            lambda g, c=col: np.average(g[c].fillna(g[c].max()), weights=g["population"] + 1e-6))
    geom = zones.dissolve("area_name").geometry
    areas = gpd.GeoDataFrame(areas.reset_index(), geometry=geom.reindex(areas.index).values, crs=utm).to_crs(WGS84)
    areas = areas.round(3)
    log.info("Named areas: %s (zones unnamed: %s)", len(areas), int((zones["area_name"] == "Unnamed area").sum()))
    return zones, areas
