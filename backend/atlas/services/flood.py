"""Flood intelligence.

1. Static susceptibility (pipeline): two relative indices per ~125 m zone.
   fluvial (river) = 0.50 low height above the Ganga reference level + 0.35 river proximity + 0.15 flatness
   pluvial (rain)  = 0.45 local depression + 0.25 building coverage + 0.15 mapped-drain gap
                     + 0.10 flatness + 0.05 water-body proximity
   flood_index = max(fluvial, pluvial); classes are percentiles over land zones
   (>= P90 very high, P75-P90 high, P50-P75 moderate, < P50 low). This is a relative ranking within
   the study area, not a probability or a forecast.

2. Hypothetical rainfall scenario (this module): SCS Curve Number runoff per zone, scaled by a
   topographic accumulation factor and reduced by an assumed drainage capacity. It estimates where
   excess water is most likely to pond. It does not route water between zones or model river levels.
"""
from __future__ import annotations

from typing import Any, Dict, List, Optional

import numpy as np
import pandas as pd

from ..runtime import get_runtime
from .sources import meta

FACTOR_INFO = {
    "f_low_height": ("Low height above river level", "fluvial",
                     "1 at <= 3 m above the DSM Ganga reference level, 0 at >= 12 m"),
    "f_river": ("Proximity to the Ganga", "fluvial", "exp(-distance / 1 km)"),
    "f_flat": ("Flat terrain (poor natural drainage)", "both", "1 at <= 0.3 deg mean slope, 0 at >= 2 deg"),
    "f_depression": ("Local depression", "pluvial",
                     "zone elevation relative to the 1 km neighbourhood mean: 1 at <= -2.5 m, 0 at >= +1.5 m"),
    "f_impervious": ("Building coverage (impervious proxy)", "pluvial", "footprint share / 0.6, capped at 1"),
    "f_drainage_gap": ("Few mapped drains nearby", "pluvial", "1 - (OSM drain km per km2 within 500 m / 4)"),
    "f_water": ("Proximity to ponds and channels", "pluvial", "exp(-distance / 300 m)"),
}
CLASS_ORDER = ["low", "moderate", "high", "very_high"]
PRESETS = {
    "moderate": {"rain_mm_24h": 50.0, "label": "Moderate (50 mm / 24 h, IMD 'moderate')"},
    "heavy": {"rain_mm_24h": 115.0, "label": "Heavy (115 mm / 24 h, IMD 'heavy')"},
    "extreme": {"rain_mm_24h": 250.0, "label": "Extreme (250 mm / 24 h, above IMD 'extremely heavy' 204.5 mm)"},
}
POND_CLASSES = [(5, "none"), (25, "low"), (75, "moderate"), (150, "high"), (float("inf"), "severe")]
STATIC_LIMITATIONS = [
    "Relative screening index with expert-judgement weights; not calibrated against observed flood extents.",
    "Elevation comes from a 30 m surface model whose vertical error (~2-4 m) is similar to Patna's local relief.",
    "Mapped drains in OpenStreetMap are very incomplete, so the drainage factor carries a low weight.",
    "Embankments, sump pumps and the drainage network's real capacity are not represented.",
]


def _land() -> pd.DataFrame:
    z = get_runtime().zones
    return z[~z["in_river_channel"]]


def _exposure(zone_ids: List[int]) -> Dict[str, Any]:
    rt = get_runtime()
    ids = set(int(i) for i in zone_ids)
    z = rt.zones.loc[list(ids)] if ids else rt.zones.iloc[0:0]
    fac = rt.facilities[rt.facilities["zone_id"].isin(ids)]
    roads = rt.roads[rt.roads["zone_id"].isin(ids)]
    return {
        "zones": len(ids),
        "area_km2": round(float(z["zone_area_m2"].sum() / 1e6), 2),
        "population": int(round(float(z["population"].sum()))),
        "buildings": int(z["building_count"].sum()),
        "road_km": round(float(roads["length_m"].sum() / 1000), 1),
        "facilities_by_type": {k: int(v) for k, v in fac["type"].value_counts().items()},
        "facilities": [{"facility_id": int(r.facility_id), "name": r["name"], "type": r["type"],
                        "zone_id": int(r.zone_id), "lon": round(r.geometry.x, 6), "lat": round(r.geometry.y, 6)}
                       for _, r in fac.sort_values("type").head(60).iterrows()],
    }


def summary(limit: int = 12) -> Dict[str, Any]:
    rt = get_runtime()
    land = _land()
    counts = land["flood_class"].value_counts()
    pop = land.groupby("flood_class")["population"].sum()
    distribution = [{"class": c, "zones": int(counts.get(c, 0)), "population": int(round(float(pop.get(c, 0))))}
                    for c in CLASS_ORDER]
    high = land[land["flood_class"].isin(["high", "very_high"])]
    people = land[land["population"] >= 100]
    hotspots = people.sort_values(["flood_index", "population"], ascending=False).head(limit)
    by_area = land.groupby("area_name").apply(lambda g: pd.Series({
        "zones": len(g), "population": g["population"].sum(),
        "pop_high_or_very_high": g.loc[g["flood_class"].isin(["high", "very_high"]), "population"].sum(),
        "pluvial_mean": np.average(g["pluvial_index"], weights=g["population"] + 1),
        "fluvial_mean": np.average(g["fluvial_index"], weights=g["population"] + 1),
        "lon": g["lon"].mean(), "lat": g["lat"].mean(),
    }), include_groups=False)
    by_area = by_area[by_area.index != "Unnamed area"].sort_values("pop_high_or_very_high", ascending=False)
    return {
        "distribution": distribution,
        "breaks": rt.meta["flood_class_breaks"],
        "hotspot_zones": [_zone_brief(r) for _, r in hotspots.iterrows()],
        "area_ranking": [{"area": name, "zones": int(r.zones), "population": int(round(r.population)),
                          "population_in_high_or_very_high": int(round(r.pop_high_or_very_high)),
                          "share_high": round(float(r.pop_high_or_very_high / max(r.population, 1)), 3),
                          "pluvial_index_popw": round(float(r.pluvial_mean), 1),
                          "fluvial_index_popw": round(float(r.fluvial_mean), 1),
                          "lon": round(float(r.lon), 5), "lat": round(float(r.lat), 5)}
                         for name, r in by_area.head(limit).iterrows()],
        "exposure_high_or_very_high": _exposure(high.index.tolist()),
        "high_zone_ids": [int(i) for i in high.index],
        "very_high_zone_ids": [int(i) for i in land.index[land["flood_class"] == "very_high"]],
        "method": {"weights": rt.meta["flood_weights"], "classing": rt.meta.get("flood_classing"),
                   "factors": {k: {"label": v[0], "hazard": v[1], "transform": v[2]} for k, v in FACTOR_INFO.items()},
                   "river_reference_level_m": rt.meta["river_reference_level_m"]},
        "meta": meta("estimated", ["copernicus_dem", "openstreetmap", "overture_buildings", "worldpop"],
                     assumptions=["Ground elevation approximated from the DSM by a ~210 m morphological opening.",
                                  "Building footprints stand in for impervious surface (roads excluded)."],
                     limitations=STATIC_LIMITATIONS,
                     label="Flood vulnerability assessment (relative), not a flood forecast"),
    }


def _zone_brief(r) -> Dict[str, Any]:
    return {"zone_id": int(r.zone_id), "area": r.area_name, "near_road": r.near_road,
            "flood_index": float(r.flood_index), "flood_class": r.flood_class, "dominant_hazard": r.dominant_hazard,
            "fluvial_index": float(r.fluvial_index), "pluvial_index": float(r.pluvial_index),
            "population": int(round(float(r.population))), "rel_elev_m": float(r.rel_elev_m),
            "height_above_river_m": float(r.height_above_river_m), "dist_river_m": float(r.dist_river_m),
            "lon": float(r.lon), "lat": float(r.lat)}


def zone_detail(zone_id: int) -> Optional[Dict[str, Any]]:
    rt = get_runtime()
    if zone_id not in rt.zones.index:
        return None
    r = rt.zones.loc[zone_id]
    weights = rt.meta["flood_weights"]
    contributions = []
    for key, (label, hazard, transform) in FACTOR_INFO.items():
        for haz, wset in (("fluvial", weights["fluvial"]), ("pluvial", weights["pluvial"])):
            if key in wset:
                contributions.append({"factor": key, "label": label, "hazard": haz, "value": float(r[key]),
                                      "weight": wset[key], "points": round(100 * float(r[key]) * wset[key], 1),
                                      "transform": transform})
    land = _land()
    pct = float((land["flood_index"] < r.flood_index).mean() * 100) if not r.in_river_channel else 100.0
    return {
        **_zone_brief(r),
        "percentile": round(pct, 1),
        "inputs": {"elev_m": float(r.elev_m), "slope_deg": float(r.slope_deg), "building_coverage": float(r.building_coverage),
                   "drain_km_per_km2": float(r.drain_km_per_km2), "dist_water_m": float(r.dist_water_m),
                   "building_count": int(r.building_count)},
        "contributions": contributions,
        "in_river_channel": bool(r.in_river_channel),
        "meta": meta("estimated", ["copernicus_dem", "openstreetmap", "overture_buildings"],
                     limitations=STATIC_LIMITATIONS),
    }


def _pond_class(mm: np.ndarray) -> np.ndarray:
    out = np.empty(mm.shape, dtype=object)
    lo = -np.inf
    for limit, label in POND_CLASSES:
        out[(mm >= lo) & (mm < limit)] = label
        lo = limit
    return out


def runoff_mm(rain_mm: float, imperviousness: np.ndarray, cn_pervious: float = 80.0) -> np.ndarray:
    """SCS Curve Number direct runoff (mm) for a 24 h rainfall depth (AMC II, Ia = 0.2 S)."""
    cn = 98.0 * imperviousness + cn_pervious * (1 - imperviousness)
    s = 25400.0 / cn - 254.0
    ia = 0.2 * s
    excess = np.clip(rain_mm - ia, 0, None)
    return np.where(rain_mm > ia, excess ** 2 / (excess + s), 0.0)


def rainfall_scenario(rain_mm_24h: float, drainage_mm_24h: float = 50.0, cn_pervious: float = 80.0,
                      include_zones: bool = True) -> Dict[str, Any]:
    land = _land()
    imp = land["building_coverage"].values.astype(float)
    q = runoff_mm(rain_mm_24h, imp, cn_pervious)
    accumulation = 0.5 + 1.5 * land["f_depression"].values
    pond = np.clip(q * accumulation - drainage_mm_24h, 0, None)
    cls = _pond_class(pond)
    frame = pd.DataFrame({"zone_id": land.index.values, "runoff_mm": q.round(1), "ponding_mm": pond.round(1),
                          "class": cls, "population": land["population"].values}, index=land.index)
    dist = []
    for _, label in POND_CLASSES:
        sel = frame["class"] == label
        dist.append({"class": label, "zones": int(sel.sum()), "population": int(round(float(frame.loc[sel, "population"].sum())))})
    affected = frame.index[frame["class"].isin(["high", "severe"])].tolist()
    by_area = land.assign(pond=pond, pclass=cls).groupby("area_name").apply(lambda g: pd.Series({
        "population_high_or_severe": g.loc[g["pclass"].isin(["high", "severe"]), "population"].sum(),
        "mean_ponding_mm": np.average(g["pond"], weights=g["population"] + 1),
    }), include_groups=False)
    by_area = by_area[by_area.index != "Unnamed area"].sort_values("population_high_or_severe", ascending=False)
    result: Dict[str, Any] = {
        "params": {"rain_mm_24h": rain_mm_24h, "drainage_mm_24h": drainage_mm_24h, "cn_pervious": cn_pervious},
        "distribution": dist,
        "affected_zone_ids": [int(i) for i in affected],
        "exposure_high_or_severe": _exposure(affected),
        "area_ranking": [{"area": n, "population_high_or_severe": int(round(r.population_high_or_severe)),
                          "mean_ponding_mm_popw": round(float(r.mean_ponding_mm), 1)}
                         for n, r in by_area.head(10).iterrows()],
        "mean_runoff_mm": round(float(np.average(q, weights=land["population"] + 1)), 1),
        "meta": meta("hypothetical", ["copernicus_dem", "overture_buildings", "worldpop"],
                     assumptions=[
                         f"SCS Curve Number runoff, AMC II, Ia = 0.2S, CN = 98 on building footprints and {cn_pervious:g} elsewhere.",
                         "Accumulation factor 0.5 (local ridge) to 2.0 (local depression) from the depression factor.",
                         f"Uniform drainage removal of {drainage_mm_24h:g} mm over 24 h (assumed; real capacity unknown).",
                         "Rainfall is uniform over the study area for 24 h.",
                     ],
                     limitations=["Indicative ponding potential for screening, not a water-depth forecast.",
                                  "No flow routing between zones, no river backwater or embankment failure.",
                                  "River-channel zones are excluded."],
                     classes={label: f"< {limit:g} mm" for limit, label in POND_CLASSES}),
    }
    if include_zones:
        result["zones"] = {"id": frame["zone_id"].astype(int).tolist(), "ponding_mm": frame["ponding_mm"].tolist(),
                           "class": frame["class"].tolist()}
    return result


def compare_presets(drainage_mm_24h: float = 50.0) -> List[Dict[str, Any]]:
    rows = []
    for key, preset in PRESETS.items():
        res = rainfall_scenario(preset["rain_mm_24h"], drainage_mm_24h, include_zones=False)
        exp = res["exposure_high_or_severe"]
        rows.append({"preset": key, "label": preset["label"], "rain_mm_24h": preset["rain_mm_24h"],
                     "zones_high_or_severe": exp["zones"], "population_high_or_severe": exp["population"],
                     "facilities_high_or_severe": sum(exp["facilities_by_type"].values()),
                     "road_km_high_or_severe": exp["road_km"]})
    return rows
