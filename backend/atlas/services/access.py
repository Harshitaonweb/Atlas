"""Infrastructure accessibility and facility simulations on the OSM drive network.

Travel times use free-flow speeds by road class (no congestion) plus a 15 km/h connector from
each zone centroid to the nearest road node. Only facilities present in OSM / Overture Places are
counted, so missing facilities make access look worse than it really is.
"""
from __future__ import annotations

import math
from typing import Any, Dict, List, Optional

import networkx as nx
import numpy as np
import pandas as pd
from shapely.geometry import Point, shape

from ..runtime import get_runtime
from .sources import meta

TYPE_LABELS = {"hospital": "Hospitals", "clinic": "Clinics", "school": "Schools", "fire_station": "Fire stations",
               "police": "Police stations", "higher_education": "Colleges & universities"}
ACCESS_ASSUMPTIONS = [
    "Free-flow drive times by OSM road class (no congestion), plus a 15 km/h connector from zone centre to road.",
    "Schools are measured as network distance along drivable roads (footpaths are not in the network).",
    "Population: WorldPop 2020 (1 km) disaggregated to building footprints.",
]
ACCESS_LIMITATIONS = [
    "Only mapped facilities are counted; OSM/Overture coverage of schools, clinics and fire stations is incomplete.",
    "Facility capacity (beds, staff, enrolment) is unknown, so every facility counts equally.",
]


def _threshold_text(ftype: str) -> str:
    spec = get_runtime().access_types[ftype]
    return f"{spec['threshold']:g} {spec['unit']}"


def _frame(ftype: str, access=None) -> pd.DataFrame:
    rt = get_runtime()
    frame = rt.zone_access(ftype, access or rt.baseline_access[ftype])
    frame["population"] = rt.zones["population"].values
    frame["area_name"] = rt.zones["area_name"].values
    frame["road_access"] = rt.zones["road_access"].values
    frame["covered"] = rt.covered(ftype, frame) & frame["road_access"]
    return frame


def _metric(ftype: str, frame: pd.DataFrame) -> pd.Series:
    return frame["minutes"] if get_runtime().access_types[ftype]["metric"] == "time" else frame["metres"]


def coverage(ftype: str, limit: int = 15) -> Dict[str, Any]:
    rt = get_runtime()
    if ftype not in rt.access_types:
        raise ValueError(f"unknown facility type {ftype}")
    n_fac = int((rt.facilities["type"] == ftype).sum())
    frame = _frame(ftype)
    pop = frame["population"].sum()
    if n_fac == 0:
        return {"type": ftype, "facilities": 0, "available": False,
                "message": f"No {TYPE_LABELS[ftype].lower()} are mapped in the study area, so access cannot be computed.",
                "meta": meta("estimated", ["openstreetmap", "overture_places"], limitations=ACCESS_LIMITATIONS)}
    m = _metric(ftype, frame)
    valid = frame["road_access"] & m.notna()
    pop_valid = frame.loc[valid, "population"]
    under = frame[valid & ~frame["covered"]].sort_values("population", ascending=False)
    by_area = frame[valid].groupby("area_name").apply(lambda g: pd.Series({
        "population": g["population"].sum(),
        "uncovered_population": g.loc[~g["covered"], "population"].sum(),
        "mean_access": np.average(_metric(ftype, g), weights=g["population"] + 1e-6),
    }), include_groups=False)
    by_area = by_area[by_area.index != "Unnamed area"].sort_values("uncovered_population", ascending=False)
    unit = "min" if rt.access_types[ftype]["metric"] == "time" else "m"
    return {
        "type": ftype, "label": TYPE_LABELS[ftype], "facilities": n_fac, "available": True,
        "threshold": _threshold_text(ftype), "unit": unit,
        "population_total": int(round(pop)),
        "population_covered": int(round(frame.loc[frame["covered"], "population"].sum())),
        "share_covered": round(float(frame.loc[frame["covered"], "population"].sum() / max(pop, 1)), 3),
        "mean_access_popw": round(float(np.average(m[valid], weights=pop_valid + 1e-6)), 2),
        "p90_access": round(float(np.percentile(m[valid], 90)), 2),
        "zones_without_road_access": int((~frame["road_access"]).sum()),
        "underserved_zones": [{"zone_id": int(i), "area": r.area_name, "population": int(round(r.population)),
                               "access": round(float(_metric(ftype, frame).loc[i]), 1)}
                              for i, r in under.head(limit).iterrows()],
        "underserved_zone_ids": [int(i) for i in under.index],
        "area_ranking": [{"area": n, "population": int(round(r.population)),
                          "uncovered_population": int(round(r.uncovered_population)),
                          "mean_access": round(float(r.mean_access), 1)} for n, r in by_area.head(limit).iterrows()],
        "meta": meta("estimated", ["openstreetmap", "overture_places", "worldpop"], ACCESS_ASSUMPTIONS, ACCESS_LIMITATIONS),
    }


def nearest(lon: float, lat: float, ftype: str, k: int = 5) -> Dict[str, Any]:
    rt = get_runtime()
    node, snap = rt.nearest_node(lon, lat)
    dist, paths = nx.single_source_dijkstra(rt.graph, node, cutoff=3600, weight="travel_time")
    fac = rt.facilities[rt.facilities["type"] == ftype]
    rows = []
    for _, f in fac.iterrows():
        n = int(f["node"])
        if n in dist:
            straight = rt.to_utm.transform(lon, lat), rt.to_utm.transform(f.geometry.x, f.geometry.y)
            rows.append({"facility_id": int(f.facility_id), "name": f["name"] or f"Unnamed {ftype}",
                         "type": ftype, "source": f["source"], "drive_min": round(dist[n] / 60 + snap / 250, 1),
                         "straight_line_m": round(math.dist(straight[0], straight[1])),
                         "lon": round(f.geometry.x, 6), "lat": round(f.geometry.y, 6), "_node": n})
    rows.sort(key=lambda r: r["drive_min"])
    rows = rows[:k]
    route = None
    if rows:
        best = rows[0]["_node"]
        stats = rt.path_stats(paths[best])
        route = {"type": "Feature", "properties": {"to": rows[0]["name"], **stats},
                 "geometry": {"type": "LineString", "coordinates": rt.path_coords(paths[best])}}
    for r in rows:
        r.pop("_node")
    return {"origin": {"lon": lon, "lat": lat, "snap_m": round(snap, 1)}, "type": ftype, "results": rows,
            "route_to_nearest": route,
            "meta": meta("estimated", ["openstreetmap", "overture_places"], ACCESS_ASSUMPTIONS, ACCESS_LIMITATIONS)}


def new_facility(ftype: str, lon: float, lat: float, name: str = "Hypothetical facility") -> Dict[str, Any]:
    rt = get_runtime()
    if ftype not in rt.access_types:
        raise ValueError(f"unknown facility type {ftype}")
    if not rt.in_study_area(lon, lat):
        raise ValueError("Location is outside the study area")
    node, snap = rt.nearest_node(lon, lat)
    base = _frame(ftype)
    sim = _frame(ftype, rt.compute_access(ftype, extra_nodes=[node]))
    mb, ms = _metric(ftype, base), _metric(ftype, sim)
    delta = (ms - mb).fillna(0)
    improved = sim.index[(delta < -0.05) & sim["road_access"]]
    newly = sim.index[sim["covered"] & ~base["covered"]]
    valid = base["road_access"] & mb.notna() & ms.notna()
    w = base.loc[valid, "population"] + 1e-6
    unit = "min" if rt.access_types[ftype]["metric"] == "time" else "m"
    return {
        "params": {"type": ftype, "lon": lon, "lat": lat, "name": name, "snapped_node": node, "snap_m": round(snap, 1)},
        "baseline": {"population_covered": int(round(base.loc[base["covered"], "population"].sum())),
                     "mean_access_popw": round(float(np.average(mb[valid], weights=w)), 2)},
        "simulated": {"population_covered": int(round(sim.loc[sim["covered"], "population"].sum())),
                      "mean_access_popw": round(float(np.average(ms[valid], weights=w)), 2)},
        "unit": unit, "threshold": _threshold_text(ftype),
        "population_newly_covered": int(round(sim.loc[newly, "population"].sum())),
        "catchment_population": int(round(sim.loc[improved, "population"].sum())),
        "zones_improved": int(len(improved)),
        "improved_zones": {"id": [int(i) for i in improved], "delta": [round(float(delta.loc[i]), 2) for i in improved]},
        "newly_covered_zone_ids": [int(i) for i in newly],
        "meta": meta("hypothetical", ["openstreetmap", "overture_places", "worldpop"], ACCESS_ASSUMPTIONS,
                     ACCESS_LIMITATIONS + ["Hypothetical site: land availability, cost and capacity are not assessed."]),
    }


def select_zones(selection: Dict[str, Any]) -> List[int]:
    """Resolve a selection: {zone_ids}, {area_name}, {polygon: GeoJSON}, {lon, lat, radius_m} or {all}."""
    rt = get_runtime()
    if selection.get("zone_ids"):
        return [int(z) for z in selection["zone_ids"] if int(z) in rt.zones.index]
    if selection.get("area_name"):
        name = str(selection["area_name"]).lower()
        return [int(i) for i in rt.zones.index[rt.zones["area_name"].str.lower() == name]]
    if selection.get("polygon"):
        poly = shape(selection["polygon"])
        pts = rt.zones.geometry.centroid
        return [int(i) for i in rt.zones.index[pts.within(poly)]]
    if selection.get("lon") is not None and selection.get("lat") is not None:
        return rt.zones_within(float(selection["lon"]), float(selection["lat"]), float(selection.get("radius_m", 1000)))
    return [int(i) for i in rt.zones.index]


def _catchments(ftype: str, populations: pd.Series) -> pd.DataFrame:
    """Assign each zone to its nearest facility (network time) and sum population per facility."""
    rt = get_runtime()
    fac = rt.facilities[rt.facilities["type"] == ftype]
    if fac.empty:
        return pd.DataFrame(columns=["facility_id", "population"])
    node_to_fac = {}
    for _, f in fac.iterrows():
        node_to_fac.setdefault(int(f["node"]), int(f.facility_id))
    _, paths = nx.multi_source_dijkstra(rt.rev, set(node_to_fac), weight="travel_time")
    zone_fac = [node_to_fac.get(paths[int(n)][0]) if int(n) in paths else None for n in rt.zones["node"]]
    frame = pd.DataFrame({"facility_id": zone_fac, "population": populations.values}, index=rt.zones.index)
    return frame


def population_growth(growth_pct: float, selection: Dict[str, Any], people_per_facility_norm: Optional[Dict[str, float]] = None) -> Dict[str, Any]:
    rt = get_runtime()
    ids = select_zones(selection)
    if not ids:
        raise ValueError("Selection contains no analysis zones")
    factor = 1 + growth_pct / 100.0
    base_pop = rt.zones["population"]
    sim_pop = base_pop.copy()
    sim_pop.loc[ids] = sim_pop.loc[ids] * factor
    results = []
    for ftype in ("hospital", "clinic", "school", "police", "fire_station"):
        n_fac = int((rt.facilities["type"] == ftype).sum())
        if n_fac == 0:
            results.append({"type": ftype, "label": TYPE_LABELS[ftype], "facilities": 0, "available": False})
            continue
        frame = _frame(ftype)
        cat = _catchments(ftype, base_pop)
        cat["sim_population"] = sim_pop.values
        serving = cat.loc[ids, "facility_id"].dropna().astype(int).unique()
        load_base = cat.groupby("facility_id")["population"].sum()
        load_sim = cat.groupby("facility_id")["sim_population"].sum()
        sel_cov = frame.loc[ids, "covered"]
        uncovered_base = float(base_pop.loc[ids][~sel_cov].sum())
        uncovered_sim = float(sim_pop.loc[ids][~sel_cov].sum())
        row = {
            "type": ftype, "label": TYPE_LABELS[ftype], "facilities": n_fac, "available": True,
            "facilities_serving_selection": int(len(serving)),
            "people_per_facility_serving_baseline": int(round(load_base.reindex(serving).mean())) if len(serving) else None,
            "people_per_facility_serving_simulated": int(round(load_sim.reindex(serving).mean())) if len(serving) else None,
            "city_people_per_facility": int(round(base_pop.sum() / n_fac)),
            "uncovered_population_baseline": int(round(uncovered_base)),
            "uncovered_population_simulated": int(round(uncovered_sim)),
            "threshold": _threshold_text(ftype),
        }
        if people_per_facility_norm and ftype in people_per_facility_norm:
            norm = float(people_per_facility_norm[ftype])
            sel_base, sel_sim = float(base_pop.loc[ids].sum()), float(sim_pop.loc[ids].sum())
            row["norm_people_per_facility"] = norm
            row["facilities_indicated_baseline"] = math.ceil(sel_base / norm)
            row["facilities_indicated_simulated"] = math.ceil(sel_sim / norm)
        results.append(row)
    names = rt.zones.loc[ids, "area_name"].value_counts()
    return {
        "params": {"growth_pct": growth_pct, "selection": {k: v for k, v in selection.items() if k != "polygon"},
                   "zones": len(ids)},
        "selection_areas": [n for n in names.index[:6] if n != "Unnamed area"],
        "population_baseline": int(round(float(base_pop.loc[ids].sum()))),
        "population_simulated": int(round(float(sim_pop.loc[ids].sum()))),
        "by_facility_type": results,
        "zone_ids": ids,
        "meta": meta("hypothetical", ["worldpop", "openstreetmap", "overture_places"],
                     ACCESS_ASSUMPTIONS + [f"Population of the selected zones multiplied by {factor:.2f}; "
                                           "added residents follow the existing spatial pattern."],
                     ACCESS_LIMITATIONS + ["Travel times stay at free-flow; added traffic from growth is not modelled."]),
    }


def optimal_sites(ftype: str, count: int = 3, candidates: int = 60) -> Dict[str, Any]:
    """Greedy maximal-coverage search for new facility sites among the most underserved zones."""
    rt = get_runtime()
    spec = rt.access_types[ftype]
    frame = _frame(ftype)
    covered = frame["covered"].copy()
    pool = frame[frame["road_access"] & ~covered].sort_values("population", ascending=False).head(candidates)
    if pool.empty:
        return {"type": ftype, "sites": [], "message": "All populated zones already meet the threshold."}
    weight = "travel_time" if spec["metric"] == "time" else "length"
    # Reachable nodes within the threshold from each candidate (reverse graph = trips towards the site).
    cutoff = spec["threshold"] * 60 if spec["metric"] == "time" else spec["threshold"]
    zone_nodes = rt.zones["node"].astype(int)
    node_zones: Dict[int, List[int]] = {}
    for zid, n in zone_nodes.items():
        node_zones.setdefault(int(n), []).append(int(zid))
    reach: Dict[int, set] = {}
    for zid in pool.index:
        src = int(zone_nodes.loc[zid])
        lengths = nx.single_source_dijkstra_path_length(rt.rev, src, cutoff=cutoff, weight=weight)
        reach[int(zid)] = {z for n in lengths for z in node_zones.get(n, [])}
    pop = frame["population"]
    sites = []
    total_before = float(pop[covered].sum())
    for _ in range(count):
        best, gain = None, 0.0
        for zid, zs in reach.items():
            g = float(pop.loc[[z for z in zs if not covered.loc[z]]].sum()) if zs else 0.0
            if g > gain:
                best, gain = zid, g
        if best is None or gain <= 0:
            break
        newly = [z for z in reach[best] if not covered.loc[z]]
        covered.loc[newly] = True
        r = rt.zones.loc[best]
        sites.append({"rank": len(sites) + 1, "zone_id": int(best), "area": r.area_name, "near_road": r.near_road,
                      "lon": float(r.lon), "lat": float(r.lat), "population_newly_covered": int(round(gain)),
                      "zones_newly_covered": len(newly)})
        del reach[best]
    return {
        "type": ftype, "label": TYPE_LABELS[ftype], "threshold": _threshold_text(ftype), "sites": sites,
        "population_covered_before": int(round(total_before)),
        "population_covered_after": int(round(float(pop[covered].sum()))),
        "meta": meta("hypothetical", ["openstreetmap", "overture_places", "worldpop"],
                     ACCESS_ASSUMPTIONS + [f"Greedy maximal-coverage search over the {len(pool)} most populated "
                                           "underserved zones; sites are zone centres."],
                     ACCESS_LIMITATIONS + ["Indicative only: land availability, cost and demand are not assessed."]),
    }


def compare_areas(a: str, b: str) -> Dict[str, Any]:
    rt = get_runtime()
    out = []
    for name in (a, b):
        ids = select_zones({"area_name": name})
        if not ids:
            out.append({"area": name, "found": False})
            continue
        z = rt.zones.loc[ids]
        w = z["population"] + 1e-6
        row = {"area": z["area_name"].iloc[0], "found": True, "zones": len(ids),
               "population": int(round(float(z["population"].sum()))),
               "area_km2": round(float(z["zone_area_m2"].sum() / 1e6), 2),
               "flood_index_popw": round(float(np.average(z["flood_index"], weights=w)), 1),
               "share_high_flood": round(float(z.loc[z["flood_class"].isin(["high", "very_high"]), "population"].sum() / w.sum()), 3),
               "facilities": {k: int(v) for k, v in rt.facilities[rt.facilities["zone_id"].isin(ids)]["type"].value_counts().items()},
               "access": {}}
        for ftype in rt.access_types:
            frame = _frame(ftype).loc[ids]
            m = _metric(ftype, frame)
            ok = m.notna() & frame["road_access"]
            if ok.any():
                row["access"][ftype] = {"mean_popw": round(float(np.average(m[ok], weights=frame.loc[ok, "population"] + 1e-6)), 1),
                                        "share_covered": round(float(frame.loc[frame["covered"], "population"].sum() / w.sum()), 3),
                                        "unit": "min" if rt.access_types[ftype]["metric"] == "time" else "m"}
        out.append(row)
    return {"areas": out, "meta": meta("estimated", ["openstreetmap", "overture_places", "worldpop", "copernicus_dem"],
                                       ACCESS_ASSUMPTIONS, ACCESS_LIMITATIONS +
                                       ["Area extents are approximate: zones are named after the nearest locality point."])}


def point_in_zone(lon: float, lat: float) -> Optional[int]:
    return get_runtime().zone_at(lon, lat)


__all__ = ["coverage", "nearest", "new_facility", "population_growth", "optimal_sites", "compare_areas",
           "select_zones", "point_in_zone", "TYPE_LABELS", "Point"]
