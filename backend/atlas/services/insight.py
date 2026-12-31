"""City overview, feature inspection, search, alerts, time machine and reports."""
from __future__ import annotations

import datetime as dt
import json
import math
import re
from typing import Any, Dict, List, Optional

import numpy as np
import pandas as pd

from ..runtime import get_runtime
from ..store import utcnow
from . import access, environment, flood, traffic
from .sources import SOURCES, meta

# ----------------------------------------------------------------------------- overview


def overview() -> Dict[str, Any]:
    rt = get_runtime()
    sp = rt.spatial
    b = sp.one("SELECT count(*) AS n, "
               "sum(CASE WHEN height_source IN ('tagged_height', 'tagged_floors') THEN 1 ELSE 0 END) AS with_height, "
               "sum(CASE WHEN height_source = 'open_buildings_25d' THEN 1 ELSE 0 END) AS height_estimated, "
               "sum(footprint_m2) AS footprint FROM buildings")
    by_src = sp.rows("SELECT source_dataset AS source, count(*) AS n FROM buildings GROUP BY 1 ORDER BY 2 DESC")
    roads = rt.roads
    fac = rt.facilities
    west, south, east, north = rt.city["bbox"]
    x0, y0 = rt.to_utm.transform(west, south)
    x1, y1 = rt.to_utm.transform(east, north)
    land = rt.zones[~rt.zones["in_river_channel"]]
    return {
        "city": {"id": rt.city_id, "name": rt.city["name"], "state": rt.city["state"], "country": rt.city["country"],
                 "study_area": rt.city["study_area_name"], "bbox": rt.city["bbox"]},
        "area_km2": round(abs(x1 - x0) * abs(y1 - y0) / 1e6, 1),
        "zones": int(len(rt.zones)),
        "buildings": {"count": int(b["n"]), "with_recorded_height": int(b["with_height"] or 0),
                      "with_estimated_height": int(b["height_estimated"] or 0),
                      "footprint_km2": round(float(b["footprint"]) / 1e6, 2), "by_source": by_src},
        "roads": {"segments": int(len(roads)), "km": round(float(roads["length_m"].sum() / 1000), 1),
                  "by_class_km": {k: round(float(v / 1000), 1) for k, v in roads.groupby("highway")["length_m"].sum().sort_values(ascending=False).head(8).items()}},
        "facilities": {"count": int(len(fac)), "by_type": {k: int(v) for k, v in fac["type"].value_counts().items()},
                       "by_source": {k: int(v) for k, v in fac["source"].value_counts().items()}},
        "population": {"estimate": int(round(float(rt.zones["population"].sum()))),
                       "reference_year": rt.meta["population"]["reference_year"], "kind": "estimated"},
        "monitoring": {"ground_stations_connected": 0,
                       "environment_feeds": ["Open-Meteo forecast (modelled)", "Open-Meteo CAMS air quality (modelled)"],
                       "traffic_feeds": [], "note": "No ground sensors are connected; environmental values are model data."},
        "flood": {"zones_high_or_very_high": int(land["flood_class"].isin(["high", "very_high"]).sum()),
                  "population_high_or_very_high": int(round(float(land.loc[land["flood_class"].isin(["high", "very_high"]), "population"].sum())))},
        "data_snapshot": {k: v.get("retrieved_at") for k, v in rt.provenance().items()},
        "meta": meta("reference", ["openstreetmap", "overture_buildings", "overture_places", "worldpop", "copernicus_dem"]),
    }


# ----------------------------------------------------------------------------- inspection


def _clean(d: Dict[str, Any]) -> Dict[str, Any]:
    out = {}
    for k, v in d.items():
        if isinstance(v, float) and math.isnan(v):
            v = None
        elif isinstance(v, (np.integer,)):
            v = int(v)
        elif isinstance(v, (np.floating,)):
            v = None if np.isnan(v) else float(v)
        elif isinstance(v, (np.bool_,)):
            v = bool(v)
        out[k] = v
    return out


def building(building_id: int) -> Optional[Dict[str, Any]]:
    rt = get_runtime()
    row = rt.spatial.one(
        "SELECT * EXCLUDE (geom, geom_3857), ST_X(ST_Centroid(geom)) AS lon, ST_Y(ST_Centroid(geom)) AS lat "
        "FROM buildings WHERE building_id = ?", [int(building_id)])
    if not row:
        return None
    row = _clean(row)
    zone = flood.zone_detail(int(row["zone_id"])) if row.get("zone_id", -1) >= 0 else None
    near = access.nearest(row["lon"], row["lat"], "hospital", k=3)
    return {"building": row,
            "height_note": {"tagged_height": "Height recorded in source data.",
                            "tagged_floors": "Height = recorded floors x 3.2 m.",
                            "open_buildings_25d": "Estimated: median Google Open Buildings 2.5D height (2023, ~4 m grid, "
                                                  "derived from Sentinel-2) over this footprint. A model estimate, not a "
                                                  "survey; not validated in this city.",
                            "assumed_default": "No height recorded; rendered at an assumed 2 floors (6.4 m)."}[row["height_source"]],
            "zone": zone, "nearest_hospitals": near["results"],
            "meta": meta("reference", ["overture_buildings", "open_buildings_25d", "worldpop"],
                         limitations=["Population per building is a dasymetric estimate, not a count."])}


def road(segment_id: int) -> Optional[Dict[str, Any]]:
    rt = get_runtime()
    if segment_id not in rt.roads.index:
        return None
    r = rt.roads.loc[segment_id]
    coords = [[round(x, 6), round(y, 6)] for x, y in r.geometry.coords]
    return {"road": _clean({"segment_id": int(segment_id), "name": r["name"], "highway": r["highway"], "lanes": r["lanes"],
                            "oneway": bool(r["oneway"]), "bridge": bool(r["bridge"]), "length_m": float(r["length_m"]),
                            "free_flow_kph": float(r["speed_kph"]), "travel_time_s": float(r["travel_time_s"]),
                            "osm_way_id": r["osm_way_id"], "zone_id": r["zone_id"],
                            "betweenness_rank_pct": round(float((rt.roads["btw"] < r["btw"]).mean() * 100), 1)}),
            "geometry": {"type": "LineString", "coordinates": coords},
            "synthetic_traffic": traffic.segment(int(segment_id)),
            "meta": meta("reference", ["openstreetmap"],
                         assumptions=["Free-flow speed from the ATLAS road-class table, not the legal limit."])}


def facility(facility_id: int) -> Optional[Dict[str, Any]]:
    rt = get_runtime()
    if facility_id not in rt.facilities.index:
        return None
    f = rt.facilities.loc[facility_id]
    props = {k: f[k] for k in rt.facilities.columns if k not in ("geometry",)}
    return {"facility": _clean({**props, "lon": round(f.geometry.x, 6), "lat": round(f.geometry.y, 6)}),
            "zone": flood.zone_detail(int(f["zone_id"])) if int(f["zone_id"]) >= 0 else None,
            "meta": meta("reference", ["openstreetmap" if f["source"] == "openstreetmap" else "overture_places"])}


def zone(zone_id: int) -> Optional[Dict[str, Any]]:
    rt = get_runtime()
    detail = flood.zone_detail(zone_id)
    if detail is None:
        return None
    r = rt.zones.loc[zone_id]
    acc = {}
    for ftype, spec in rt.access_types.items():
        mins, metres = r.get(f"access_{ftype}_min"), r.get(f"access_{ftype}_m")
        acc[ftype] = {"minutes": None if pd.isna(mins) else float(mins), "metres": None if pd.isna(metres) else float(metres),
                      "threshold": f"{spec['threshold']:g} {spec['unit']}"}
    return {"zone": detail, "population": float(r.population), "pop_density_km2": float(r.pop_density_km2),
            "access": acc, "road_access": bool(r.road_access),
            "facilities": {k: int(v) for k, v in rt.facilities[rt.facilities["zone_id"] == zone_id]["type"].value_counts().items()}}


def at_point(lon: float, lat: float) -> Dict[str, Any]:
    rt = get_runtime()
    zid = rt.zone_at(lon, lat)
    b = rt.spatial.one(
        "SELECT building_id FROM buildings WHERE ST_Contains(geom, ST_Point(?, ?)) LIMIT 1", [lon, lat])
    return {"lon": lon, "lat": lat, "in_study_area": rt.in_study_area(lon, lat),
            "zone": zone(zid) if zid is not None else None,
            "building_id": int(b["building_id"]) if b else None}


# ----------------------------------------------------------------------------- search

COORD_RE = re.compile(r"^\s*(-?\d+(?:\.\d+)?)\s*[, ]\s*(-?\d+(?:\.\d+)?)\s*$")
KIND_RANK = {"area": 0, "locality": 0, "landmark": 1, "facility": 2, "road": 3, "water": 4, "park": 5, "building": 6}


def search(q: str, limit: int = 12) -> List[Dict[str, Any]]:
    q = (q or "").strip()
    if not q:
        return []
    m = COORD_RE.match(q)
    if m:
        a, b = float(m.group(1)), float(m.group(2))
        lat, lon = (a, b) if abs(a) <= 90 and abs(b) > 90 or a < b else (b, a)
        return [{"name": f"{lat:.5f}, {lon:.5f}", "kind": "coordinates", "lon": lon, "lat": lat, "ref_table": None, "ref_id": None}]
    norm = " ".join(q.lower().split())
    rows = get_runtime().spatial.rows(
        "SELECT name, kind, ref_table, ref_id, detail, lon, lat, "
        "CASE WHEN name_norm = ? THEN 0 WHEN starts_with(name_norm, ?) THEN 1 ELSE 2 END AS score "
        "FROM search_index WHERE name_norm LIKE ? ORDER BY score, length(name) LIMIT ?",
        [norm, norm, f"%{norm}%", limit * 3])
    rows.sort(key=lambda r: (r["score"], KIND_RANK.get(r["kind"], 9), len(r["name"])))
    seen, out = set(), []
    for r in rows:
        key = (r["name"].lower(), r["kind"])
        if key in seen:
            continue
        seen.add(key)
        r.pop("score")
        out.append(r)
    return out[:limit]


# ----------------------------------------------------------------------------- alerts


def alerts() -> Dict[str, Any]:
    """Alerts derived only from provider data with explicit thresholds. Nothing is invented."""
    rt = get_runtime()
    items: List[Dict[str, Any]] = []
    providers: Dict[str, str] = {}
    centre = {"type": "Point", "coordinates": rt.city["center"]}
    try:
        w = environment.weather()
        providers["weather"] = w["provider_status"]["status"]
        for d in w["daily"]:
            if not d["is_forecast"] or d["precip_sum_mm"] is None:
                continue
            mm = d["precip_sum_mm"]
            if mm >= 64.5:
                sev = "critical" if mm >= 204.5 else "warning"
                land = rt.zones[~rt.zones["in_river_channel"]]
                hv = land[land["flood_class"].isin(["high", "very_high"])]
                items.append({"id": f"rain-{d['date']}", "category": "weather", "severity": sev,
                              "title": f"{d['rain_class']} rainfall forecast for {d['date']}",
                              "description": f"Model forecast of {mm:.0f} mm in 24 h (IMD '{d['rain_class'].lower()}' "
                                             f"class). {len(hv)} zones with {int(hv['population'].sum()):,} residents "
                                             "rank high or very high for flood susceptibility.",
                              "location": centre, "timestamp": w["provider_status"]["fetched_at"],
                              "source": "Open-Meteo forecast (model)", "kind": "forecast"})
            if d["tmax_c"] is not None and d["tmax_c"] >= 40:
                items.append({"id": f"heat-{d['date']}", "category": "weather", "severity": "warning",
                              "title": f"Forecast maximum {d['tmax_c']:.0f} °C on {d['date']}",
                              "description": "Model forecast at or above 40 °C. This is not an IMD heatwave declaration.",
                              "location": centre, "timestamp": w["provider_status"]["fetched_at"],
                              "source": "Open-Meteo forecast (model)", "kind": "forecast"})
        if w["provider_status"]["status"] == "stale":
            items.append(_stale_alert("weather", w["provider_status"]))
    except environment.ProviderUnavailable as exc:
        providers["weather"] = "unavailable"
        items.append(_down_alert("Weather", str(exc)))
    try:
        a = environment.air_quality()
        providers["air_quality"] = a["provider_status"]["status"]
        n = a["current"]["naqi"]
        if n["index"] is not None and n["index"] > 200:
            items.append({"id": "aqi-now", "category": "environmental",
                          "severity": "critical" if n["index"] > 300 else "warning",
                          "title": f"Estimated NAQI {int(n['index'])} ({n['category']})",
                          "description": f"Computed from CAMS model concentrations; dominant pollutant "
                                         f"{n['dominant'].replace('_', '.').upper()}. Not a CPCB station reading.",
                          "location": centre, "timestamp": a["provider_status"]["fetched_at"],
                          "source": "Open-Meteo / CAMS (model)", "kind": "modelled"})
        if a["provider_status"]["status"] == "stale":
            items.append(_stale_alert("air quality", a["provider_status"]))
    except environment.ProviderUnavailable as exc:
        providers["air_quality"] = "unavailable"
        items.append(_down_alert("Air quality", str(exc)))
    order = {"critical": 0, "warning": 1, "info": 2}
    items.sort(key=lambda i: order[i["severity"]])
    return {"alerts": items, "providers": providers, "generated_at": utcnow(),
            "rules": ["Forecast daily rain >= 64.5 mm (IMD heavy) -> warning; >= 204.5 mm -> critical",
                      "Forecast max temperature >= 40 °C -> warning",
                      "Estimated NAQI > 200 (Poor) -> warning; > 300 -> critical",
                      "Provider unavailable or stale -> info"]}


def _stale_alert(name: str, status: Dict[str, Any]) -> Dict[str, Any]:
    return {"id": f"stale-{name}", "category": "system", "severity": "info",
            "title": f"Showing cached {name} data", "description": f"Provider unreachable; data from {status['fetched_at']}.",
            "location": None, "timestamp": utcnow(), "source": "ATLAS", "kind": "system"}


def _down_alert(name: str, error: str) -> Dict[str, Any]:
    return {"id": f"down-{name.lower()}", "category": "system", "severity": "info",
            "title": f"{name} provider unavailable", "description": error[:180], "location": None,
            "timestamp": utcnow(), "source": "ATLAS", "kind": "system"}


# ----------------------------------------------------------------------------- data sources


def data_sources() -> Dict[str, Any]:
    rt = get_runtime()
    prov = rt.provenance()
    snapshot = {"openstreetmap": "openstreetmap", "overture_buildings": "overture_buildings",
                "overture_places": "overture_places", "copernicus_dem": "dem_copernicus_glo30",
                "geonames": "geonames", "worldpop": "worldpop_2020_unconstrained_1km"}
    out = []
    for key, src in SOURCES.items():
        entry = dict(src, key=key)
        if key in snapshot and snapshot[key] in prov:
            entry["retrieved_at"] = prov[snapshot[key]].get("retrieved_at")
        cached = rt.ops.cache_get(key)
        if cached:
            entry["last_fetch"] = cached["fetched_at"]
        out.append(entry)
    return {"sources": out}


# ----------------------------------------------------------------------------- time machine


def time_machine(target_year: int = 2035, annual_growth_pct: Optional[float] = None) -> Dict[str, Any]:
    rt = get_runtime()
    cells = rt.pop_history
    years = [int(c[4:]) for c in cells.columns if c.startswith("pop_")]
    frac = cells["frac_in_study"].values
    totals = {y: float((cells[f"pop_{y}"].values * frac).sum()) for y in years}
    y0, y1 = years[0], years[-1]
    cagr_hist = (totals[y1] / totals[y0]) ** (1 / (y1 - y0)) - 1
    last = years[-2]
    cagr_recent = (totals[y1] / totals[last]) ** (1 / (y1 - last)) - 1
    rate = cagr_recent if annual_growth_pct is None else annual_growth_pct / 100.0
    horizon = target_year - y1
    projected_total = totals[y1] * (1 + rate) ** horizon
    cell_rate = np.where(cells[f"pop_{last}"].values > 0,
                         (cells[f"pop_{y1}"].values / np.maximum(cells[f"pop_{last}"].values, 1)) ** (1 / (y1 - last)) - 1, rate)
    if annual_growth_pct is not None:
        cell_rate = np.full(len(cells), rate)
    projected_cells = cells[f"pop_{y1}"].values * (1 + cell_rate) ** horizon
    # facility load at the projected population (same facilities, same access)
    load = []
    for ftype in ("hospital", "school", "police"):
        n = int((rt.facilities["type"] == ftype).sum())
        if n:
            load.append({"type": ftype, "facilities": n, "people_per_facility_2020": int(totals[y1] / n),
                         f"people_per_facility_{target_year}": int(projected_total / n)})
    features = []
    for (_, c), proj in zip(cells.iterrows(), projected_cells):
        props = {"cell_id": int(c.cell_id), "frac_in_study": float(c.frac_in_study)}
        for y in years:
            props[f"pop_{y}"] = round(float(c[f"pop_{y}"]), 1)
        props[f"pop_{target_year}"] = round(float(proj), 1)
        x0, y0b, x1, y1b = c.geometry.bounds
        features.append({"type": "Feature", "properties": props,
                         "geometry": {"type": "Polygon", "coordinates": [[[x0, y0b], [x1, y0b], [x1, y1b], [x0, y1b], [x0, y0b]]]}})
    return {
        "historical_years": years,
        "totals": [{"year": y, "population": int(round(t)), "kind": "estimated"} for y, t in totals.items()] +
                  [{"year": target_year, "population": int(round(projected_total)), "kind": "hypothetical"}],
        "cagr_2000_2020": round(cagr_hist * 100, 2), "cagr_recent": round(cagr_recent * 100, 2),
        "projection": {"target_year": target_year, "annual_growth_pct": round(rate * 100, 2),
                       "method": "per-cell recent growth rate" if annual_growth_pct is None else "uniform user-defined rate",
                       "population": int(round(projected_total))},
        "facility_load": load,
        "cells": {"type": "FeatureCollection", "features": features},
        "meta": meta("estimated", ["worldpop"],
                     assumptions=["Historical: WorldPop 1 km unconstrained estimates 2000-2020 (counts weighted by "
                                  "each cell's share inside the study area).",
                                  f"Future: compound growth to {target_year}; facilities and roads unchanged."],
                     limitations=["WorldPop years are model estimates, not census counts.",
                                  f"The {target_year} layer is a hypothetical scenario, not a forecast."]),
    }


# ----------------------------------------------------------------------------- report


def report(focus: str = "infrastructure priorities") -> Dict[str, Any]:
    """Evidence-backed priorities report assembled from ATLAS analyses (deterministic)."""
    rt = get_runtime()
    fl = flood.summary(limit=8)
    acc = {t: access.coverage(t, limit=6) for t in ("hospital", "school", "fire_station", "police")}
    sites = access.optimal_sites("hospital", count=3)
    tr = traffic.snapshot(hour=18, weekend=False, include_segments=False)
    env_lines: List[str] = []
    try:
        aq = environment.air_quality()
        n = aq["current"]["naqi"]
        if n["index"] is not None:
            env_lines.append(f"Estimated NAQI {int(n['index'])} ({n['category']}), dominant {n['dominant']} "
                             f"(CAMS model via Open-Meteo, {aq['current']['time']}).")
    except environment.ProviderUnavailable:
        env_lines.append("Air-quality provider unavailable when the report was generated.")
    try:
        hist = environment.rainfall_history(30)
        top = hist["wettest_days"][:3]
        env_lines.append("Wettest days since " + hist["period"]["start"][:4] + " (ERA5): " +
                         ", ".join(f"{d['date']} ({d['mm']:.0f} mm)" for d in top) + ".")
    except environment.ProviderUnavailable:
        pass
    obs: List[str] = []
    exp = fl["exposure_high_or_very_high"]
    obs.append(f"{exp['zones']} of {int((~rt.zones['in_river_channel']).sum())} land zones rank high or very high for "
               f"flood susceptibility; they hold about {exp['population']:,} residents (estimate) and "
               f"{sum(exp['facilities_by_type'].values())} mapped facilities.")
    for t, c in acc.items():
        if c.get("available"):
            obs.append(f"{c['label']}: {c['share_covered'] * 100:.0f}% of residents are within {c['threshold']} "
                       f"of a mapped facility ({c['facilities']} mapped).")
        else:
            obs.append(c["message"])
    hs = tr["hotspots"][:3]
    if hs:
        obs.append("Synthetic traffic model (18:00 weekday) concentrates congestion on " +
                   ", ".join(h["road"] for h in hs) + " (demonstration only).")
    problems = [{"area": a["area"], "issue": "flood susceptibility",
                 "evidence": f"{a['population_in_high_or_very_high']:,} residents in high/very-high zones "
                             f"(pluvial index {a['pluvial_index_popw']}, fluvial {a['fluvial_index_popw']})"}
                for a in fl["area_ranking"][:5]]
    for t in ("hospital", "fire_station"):
        c = acc[t]
        if c.get("available"):
            for a in c["area_ranking"][:3]:
                if a["uncovered_population"] > 0:
                    problems.append({"area": a["area"], "issue": f"{c['label'].lower()} access",
                                     "evidence": f"{a['uncovered_population']:,} residents beyond {c['threshold']}"})
    interventions = []
    if fl["area_ranking"]:
        names = ", ".join(a["area"] for a in fl["area_ranking"][:3])
        interventions.append({"priority": 1, "action": f"Survey drainage capacity and pumping in {names}",
                              "rationale": "Largest resident populations in high/very-high susceptibility zones.",
                              "evidence": "flood_vulnerability"})
    if sites.get("sites"):
        s = sites["sites"][0]
        interventions.append({"priority": 2, "action": f"Assess a health facility site near {s['area']}"
                                                       f"{' (' + s['near_road'] + ')' if s.get('near_road') else ''}",
                              "rationale": f"Greedy coverage search: +{s['population_newly_covered']:,} residents within "
                                           f"{sites['threshold']}.", "evidence": "optimal_sites"})
    if not acc["fire_station"].get("available") or acc["fire_station"].get("facilities", 0) < 3:
        interventions.append({"priority": 3, "action": "Verify and map fire stations before planning emergency cover",
                              "rationale": f"Only {acc['fire_station'].get('facilities', 0)} fire stations are mapped in the "
                                           "study area; the data gap blocks response-time analysis.", "evidence": "data_gap"})
    interventions.append({"priority": len(interventions) + 1,
                          "action": "Connect ground-truth feeds (CPCB stations, traffic counts, drain inventory)",
                          "rationale": "Air quality is a single ~45 km model cell, traffic is synthetic, and mapped "
                                       "drains are sparse.", "evidence": "data_gap"})
    limitations = sorted(set(fl["meta"]["limitations"] + acc["hospital"]["meta"]["limitations"] + tr["meta"]["limitations"]))
    md = [f"# ATLAS report: {focus.title()}", f"*{rt.city['name']}, {rt.city['study_area_name']} — generated {utcnow()}*", "",
          "## Key observations", *[f"- {o}" for o in obs], *[f"- {e}" for e in env_lines], "",
          "## Identified problem areas", *[f"- **{p['area']}** — {p['issue']}: {p['evidence']}" for p in problems], "",
          "## Suggested interventions", *[f"{i['priority']}. **{i['action']}** — {i['rationale']}" for i in interventions], "",
          "## Model assumptions", *[f"- {a}" for a in fl["meta"]["assumptions"] + acc["hospital"]["meta"]["assumptions"]], "",
          "## Data limitations", *[f"- {l}" for l in limitations], "",
          "## Sources", *[f"- {SOURCES[k]['name']} — {SOURCES[k]['attribution']}" for k in
                          ("openstreetmap", "overture_buildings", "overture_places", "worldpop", "copernicus_dem", "open_meteo_air", "open_meteo_archive")]]
    return {"title": f"ATLAS report: {focus.title()}", "observations": obs + env_lines, "problem_areas": problems,
            "interventions": interventions, "candidate_sites": sites.get("sites", []),
            "assumptions": fl["meta"]["assumptions"] + acc["hospital"]["meta"]["assumptions"],
            "limitations": limitations, "markdown": "\n".join(md),
            "highlight_zone_ids": fl["very_high_zone_ids"][:500],
            "meta": meta("estimated", ["openstreetmap", "overture_buildings", "overture_places", "worldpop", "copernicus_dem"],
                         note="Recommendations are rule-based from the analyses above; they are prompts for "
                              "investigation, not engineering decisions.")}


def to_json(obj: Any) -> str:
    return json.dumps(obj, default=str)


__all__ = ["overview", "building", "road", "facility", "zone", "at_point", "search", "alerts", "data_sources",
           "time_machine", "report", "dt"]
