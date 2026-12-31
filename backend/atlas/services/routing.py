"""Road-closure simulation on the OSM drive network (NetworkX shortest paths).

The closed segments are removed from a graph *view*; baseline and closed networks are compared for:
  * the detour between the two ends of the closure,
  * a population-weighted sample of origin-destination trips around the closure,
  * drive time from every zone to the nearest hospital.
This is route-change analysis at free-flow speeds. It does not reassign traffic volumes or predict
congestion on the alternative roads.
"""
from __future__ import annotations

import random
from typing import Any, Dict, List, Tuple

import networkx as nx
import numpy as np

from ..runtime import get_runtime
from .sources import meta

ORIGINS = 24
RADIUS_M = 3000


def _removed_edges(segment_ids: List[int]) -> List[Tuple[int, int, int]]:
    rt = get_runtime()
    edges: List[Tuple[int, int, int]] = []
    for sid in segment_ids:
        edges.extend(rt.edges_by_segment.get(int(sid), []))
    return edges


def _segment_geojson(segment_ids: List[int]) -> Dict[str, Any]:
    rt = get_runtime()
    feats = []
    for sid in segment_ids:
        if sid in rt.roads.index:
            r = rt.roads.loc[sid]
            feats.append({"type": "Feature", "properties": {"segment_id": int(sid), "name": r["name"], "highway": r["highway"]},
                          "geometry": {"type": "LineString", "coordinates": [[round(x, 6), round(y, 6)] for x, y in r.geometry.coords]}})
    return {"type": "FeatureCollection", "features": feats}


def _route_feature(path: List[int], graph, role: str, **props: Any) -> Dict[str, Any]:
    rt = get_runtime()
    return {"type": "Feature", "properties": {"role": role, **rt.path_stats(path, graph), **props},
            "geometry": {"type": "LineString", "coordinates": rt.path_coords(path, graph)}}


def simulate_closure(segment_ids: List[int], seed: int = 7) -> Dict[str, Any]:
    rt = get_runtime()
    segment_ids = [int(s) for s in segment_ids if int(s) in rt.roads.index]
    if not segment_ids:
        raise ValueError("No valid road segments selected")
    removed = _removed_edges(segment_ids)
    closed = nx.restricted_view(rt.graph, [], removed)
    closed_rev = nx.restricted_view(rt.rev, [], [(v, u, k) for u, v, k in removed])
    seg = rt.roads.loc[segment_ids[0]]
    mid = seg.geometry.interpolate(0.5, normalized=True)

    # 1) detour between the segment ends
    detours = []
    for u, v, k in removed:
        base_t = rt.graph[u][v][k].get("travel_time", 0.0)
        base_d = rt.graph[u][v][k].get("length", 0.0)
        try:
            t, path = nx.single_source_dijkstra(closed, u, v, weight="travel_time")
            stats = rt.path_stats(path, closed)
            detours.append({"from_node": u, "to_node": v, "baseline_time_s": round(base_t, 1), "baseline_m": round(base_d, 1),
                            "detour_time_s": stats["time_s"], "detour_m": stats["distance_m"], "path": path})
        except nx.NetworkXNoPath:
            detours.append({"from_node": u, "to_node": v, "baseline_time_s": round(base_t, 1),
                            "baseline_m": round(base_d, 1), "detour_time_s": None, "detour_m": None, "path": None})
    main = max(detours, key=lambda d: (d["detour_time_s"] or 1e9) - d["baseline_time_s"])
    routes: List[Dict[str, Any]] = []
    if main["path"]:
        routes.append(_route_feature(main["path"], closed, "alternative", label="Alternative between closure ends"))

    # 2) OD sample weighted by population within RADIUS_M of the closure
    zids = rt.zones_within(mid.x, mid.y, RADIUS_M)
    z = rt.zones.loc[zids]
    z = z[z["road_access"] & (z["population"] > 0)]
    rng = random.Random(seed)
    weights = z["population"].values.astype(float)
    picks = []
    if len(z):
        idx = list(range(len(z)))
        for _ in range(min(ORIGINS, len(z))):
            i = rng.choices(idx, weights=weights, k=1)[0]
            picks.append(int(z.iloc[i]["node"]))
    nodes = list(dict.fromkeys(picks))
    pairs, affected, unreachable, deltas = 0, 0, 0, []
    worst = None
    for o in nodes:
        base = nx.single_source_dijkstra_path_length(rt.graph, o, cutoff=1500, weight="travel_time")
        clos = nx.single_source_dijkstra_path_length(closed, o, cutoff=1500, weight="travel_time")
        for d in nodes:
            if d == o or d not in base:
                continue
            pairs += 1
            if d not in clos:
                unreachable += 1
                continue
            delta = clos[d] - base[d]
            if delta > 1.0:
                affected += 1
                deltas.append(delta)
                if worst is None or delta > worst[2]:
                    worst = (o, d, delta)
    if worst:
        o, d, _ = worst
        bpath = nx.dijkstra_path(rt.graph, o, d, weight="travel_time")
        cpath = nx.dijkstra_path(closed, o, d, weight="travel_time")
        routes.append(_route_feature(bpath, rt.graph, "baseline_trip", label="Most affected sampled trip (before)"))
        routes.append(_route_feature(cpath, closed, "modified_trip", label="Most affected sampled trip (after closure)"))

    # 3) hospital access change
    hosp_base = rt.zone_access("hospital", rt.baseline_access["hospital"])
    hosp_closed = rt.zone_access("hospital", rt.compute_access("hospital", graph_rev=closed_rev))
    hdelta = (hosp_closed["minutes"] - hosp_base["minutes"])
    worse = hdelta[hdelta > 0.25].sort_values(ascending=False)
    pop = rt.zones["population"]
    return {
        "params": {"segment_ids": segment_ids},
        "closed": {"segments": len(segment_ids), "name": seg["name"], "highway": seg["highway"],
                   "length_m": round(float(rt.roads.loc[segment_ids, "length_m"].sum()), 1),
                   "directed_edges_removed": len(removed)},
        "detour": {"baseline_time_s": main["baseline_time_s"], "baseline_m": main["baseline_m"],
                   "detour_time_s": main["detour_time_s"], "detour_m": main["detour_m"],
                   "extra_time_s": None if main["detour_time_s"] is None else round(main["detour_time_s"] - main["baseline_time_s"], 1),
                   "extra_m": None if main["detour_m"] is None else round(main["detour_m"] - main["baseline_m"], 1)},
        "trip_sample": {"origins": len(nodes), "pairs": pairs, "affected_pairs": affected,
                        "unreachable_pairs": unreachable,
                        "share_affected": round(affected / pairs, 3) if pairs else 0.0,
                        "mean_extra_s": round(float(np.mean(deltas)), 1) if deltas else 0.0,
                        "max_extra_s": round(float(np.max(deltas)), 1) if deltas else 0.0,
                        "radius_m": RADIUS_M},
        "hospital_access": {"zones_slower": int(len(worse)),
                            "population_slower": int(round(float(pop.loc[worse.index].sum()))),
                            "max_extra_min": round(float(worse.max()), 2) if len(worse) else 0.0,
                            "zones": {"id": [int(i) for i in worse.index[:400]],
                                      "delta_min": [round(float(v), 2) for v in worse.values[:400]]}},
        "closed_geojson": _segment_geojson(segment_ids),
        "routes": {"type": "FeatureCollection", "features": routes},
        "meta": meta("hypothetical", ["openstreetmap", "worldpop"],
                     assumptions=["Free-flow travel times by road class; closed segments removed in both directions.",
                                  f"Trip sample: up to {ORIGINS} population-weighted origins within {RADIUS_M / 1000:g} km, "
                                  "all pairs between them (fixed random seed for repeatability).",
                                  "Hospital access recomputed on the closed network for every zone."],
                     limitations=["Route-change analysis, not a traffic-flow prediction: diverted traffic, "
                                  "queueing and signal timing are not modelled.",
                                  "Turn restrictions are only as complete as OSM tagging."]),
    }
