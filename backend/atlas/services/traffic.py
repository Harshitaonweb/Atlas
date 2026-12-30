"""SYNTHETIC traffic demonstration model.

No traffic observations are available for Patna in this build, so congestion is generated from:
  * an assumed weekday/weekend time-of-day demand profile,
  * road-class capacity weights, and
  * network centrality (approximate edge betweenness on the real OSM road graph) and nearby
    building density, which concentrate demand on through-routes in built-up areas.
Speeds use the BPR function  v = v_free / (1 + 0.15 (v/c)^4).
Outputs are always labelled `synthetic`. The data-source layer can swap in a real feed later.
"""
from __future__ import annotations

import datetime as dt
from functools import lru_cache
from typing import Any, Dict, List, Optional

import numpy as np
import pandas as pd

from ..runtime import get_runtime
from .sources import meta

WEEKDAY_PROFILE = [0.10, 0.07, 0.05, 0.05, 0.07, 0.15, 0.32, 0.58, 0.85, 1.00, 0.95, 0.82,
                   0.76, 0.74, 0.77, 0.84, 0.94, 1.00, 0.97, 0.84, 0.64, 0.44, 0.28, 0.17]
WEEKEND_FACTOR = 0.78
CAPACITY = {"motorway": 1.2, "trunk": 1.0, "primary": 0.9, "secondary": 0.75, "tertiary": 0.6,
            "unclassified": 0.45, "residential": 0.35, "living_street": 0.25, "service": 0.3}
LEVELS = ["low", "moderate", "heavy", "severe"]
ASSUMPTIONS = [
    "Demand profile: assumed double-peak weekday curve (peaks 09-10 h and 17-18 h); weekends x0.78.",
    "Capacity weights by OSM road class; free-flow speeds from the documented class table.",
    "Demand concentrates on roads with high network betweenness and dense surrounding buildings.",
    "Speeds from the BPR volume-delay function with alpha=0.15, beta=4.",
]
LIMITATIONS = ["SYNTHETIC: no traffic observations are used. Patterns show plausible structure, "
               "not actual conditions, incidents or speeds."]


@lru_cache()
def _static() -> pd.DataFrame:
    roads = get_runtime().roads
    frame = pd.DataFrame({
        "segment_id": roads["segment_id"].values,
        "name": roads["name"].values,
        "highway": roads["highway"].values,
        "length_m": roads["length_m"].values,
        "speed_kph": roads["speed_kph"].values,
        "pct": roads["btw"].rank(pct=True).values,
        "cap": roads["highway"].map(CAPACITY).fillna(0.35).values,
        "land": 0.7 + 0.6 * np.clip(roads["context_coverage"].fillna(0).values / 0.5, 0, 1),
    })
    return frame


def _profile(hour: int, weekend: bool) -> float:
    return WEEKDAY_PROFILE[hour % 24] * (WEEKEND_FACTOR if weekend else 1.0)


def _compute(hour: int, weekend: bool) -> pd.DataFrame:
    s = _static().copy()
    demand = _profile(hour, weekend) * (0.2 + 1.0 * s["pct"] ** 3) * s["land"]
    s["vc"] = np.round(0.9 * demand / s["cap"], 3)
    s["speed_kph_model"] = np.round(np.maximum(5.0, s["speed_kph"] / (1 + 0.15 * s["vc"] ** 4)), 1)
    s["level"] = np.select([s["vc"] < 0.6, s["vc"] < 0.85, s["vc"] < 1.0], [0, 1, 2], default=3)
    return s


def _now_local() -> dt.datetime:
    tz = dt.timezone(dt.timedelta(hours=5, minutes=30)) if get_runtime().city["timezone"] == "Asia/Kolkata" \
        else dt.timezone.utc
    return dt.datetime.now(tz)


def snapshot(hour: Optional[int] = None, weekend: Optional[bool] = None, include_segments: bool = True) -> Dict[str, Any]:
    now = _now_local()
    hour = now.hour if hour is None else int(hour) % 24
    weekend = (now.weekday() >= 5) if weekend is None else bool(weekend)
    s = _compute(hour, weekend)
    km = s["length_m"] / 1000
    share = {LEVELS[i]: round(float(km[s["level"] == i].sum() / km.sum()), 3) for i in range(4)}
    named = s[s["name"].notna()].copy()
    named["w"] = named["length_m"] + 1e-6
    agg = named.groupby("name").apply(lambda g: pd.Series({
        "vc": float(np.average(g["vc"], weights=g["w"])),
        "speed_kph": float(np.average(g["speed_kph_model"], weights=g["w"])),
        "length_km": float(g["length_m"].sum() / 1000),
        "segment_ids": g.sort_values("vc", ascending=False)["segment_id"].head(25).tolist(),
    }), include_groups=False)
    agg = agg[agg["length_km"] >= 0.3].sort_values("vc", ascending=False)
    hotspots = [{"road": name, "vc": round(r.vc, 2), "level": LEVELS[min(3, int(np.searchsorted([0.6, 0.85, 1.0], r.vc, side="right")))],
                 "modelled_speed_kph": round(r.speed_kph, 1), "length_km": round(r.length_km, 2),
                 "segment_ids": [int(x) for x in r.segment_ids]}
                for name, r in agg.head(10).iterrows()]
    out: Dict[str, Any] = {
        "hour": hour, "weekend": weekend,
        "summary": {
            "share_of_road_km": share,
            "network_mean_speed_kph": round(float(np.average(s["speed_kph_model"], weights=s["length_m"])), 1),
            "free_flow_mean_speed_kph": round(float(np.average(s["speed_kph"], weights=s["length_m"])), 1),
            "segments": int(len(s)),
        },
        "hotspots": hotspots,
        "meta": meta("synthetic", ["atlas_traffic_synthetic", "openstreetmap"], ASSUMPTIONS, LIMITATIONS,
                     levels={"low": "v/c < 0.6", "moderate": "0.6-0.85", "heavy": "0.85-1.0", "severe": "> 1.0"}),
    }
    if include_segments:
        out["segments"] = {"id": s["segment_id"].astype(int).tolist(), "level": s["level"].astype(int).tolist(),
                           "vc": s["vc"].round(2).tolist()}
    return out


def profile_24h(weekend: Optional[bool] = None) -> Dict[str, Any]:
    now = _now_local()
    weekend = (now.weekday() >= 5) if weekend is None else weekend
    rows: List[Dict[str, Any]] = []
    for h in range(24):
        s = _compute(h, weekend)
        km = s["length_m"]
        rows.append({"hour": h,
                     "heavy_or_severe_share": round(float(km[s["level"] >= 2].sum() / km.sum()), 3),
                     "mean_speed_kph": round(float(np.average(s["speed_kph_model"], weights=km)), 1)})
    return {"weekend": weekend, "current_hour": now.hour, "hours": rows,
            "meta": meta("synthetic", ["atlas_traffic_synthetic"], ASSUMPTIONS, LIMITATIONS,
                         note="Projection of the same synthetic model across the day, not a validated forecast.")}


def segment(segment_id: int, hour: Optional[int] = None) -> Optional[Dict[str, Any]]:
    now = _now_local()
    hour = now.hour if hour is None else hour
    s = _compute(hour, now.weekday() >= 5)
    row = s[s["segment_id"] == segment_id]
    if row.empty:
        return None
    r = row.iloc[0]
    return {"hour": hour, "vc": float(r.vc), "level": LEVELS[int(r.level)],
            "modelled_speed_kph": float(r.speed_kph_model), "free_flow_kph": float(r.speed_kph), "kind": "synthetic"}
