"""REST API routes. Every route returns SafeJSON (NaN -> null, NumPy -> Python) or binary tiles."""
from __future__ import annotations

import json
import math
from typing import Any, Dict, List, Optional

import numpy as np
from fastapi import APIRouter, HTTPException, Query, Response
from pydantic import BaseModel, Field

from . import __version__
from .ai import orchestrator
from .runtime import get_runtime
from .services import access, environment, flood, insight, routing, tiles, traffic


def _clean(obj: Any) -> Any:
    if isinstance(obj, dict):
        return {str(k): _clean(v) for k, v in obj.items()}
    if isinstance(obj, (list, tuple, set)):
        return [_clean(v) for v in obj]
    if isinstance(obj, float):
        return None if (math.isnan(obj) or math.isinf(obj)) else obj
    if isinstance(obj, np.ndarray):
        return _clean(obj.tolist())
    if isinstance(obj, np.generic):
        return _clean(obj.item())
    if hasattr(obj, "isoformat"):
        return obj.isoformat()
    return obj


class SafeJSON(Response):
    media_type = "application/json"

    def render(self, content: Any) -> bytes:
        return json.dumps(_clean(content), ensure_ascii=False, separators=(",", ":")).encode("utf-8")


router = APIRouter(prefix="/api")


def _rt():
    try:
        return get_runtime()
    except FileNotFoundError as exc:
        raise HTTPException(503, detail=str(exc))


def _provider(fn, *args):
    try:
        return SafeJSON(fn(*args))
    except environment.ProviderUnavailable as exc:
        raise HTTPException(503, detail=f"Provider unavailable and no cached data: {exc}")


def _bad(fn, *args, **kwargs):
    try:
        return SafeJSON(fn(*args, **kwargs))
    except ValueError as exc:
        raise HTTPException(400, detail=str(exc))


# ----------------------------------------------------------------------------- platform


@router.get("/health")
def health():
    try:
        rt = get_runtime()
        return SafeJSON({"status": "ok", "version": __version__, "city": rt.city_id,
                         "datasets": {"zones": len(rt.zones), "facilities": len(rt.facilities), "road_segments": len(rt.roads)},
                         "ai": orchestrator.status()["mode"]})
    except FileNotFoundError as exc:
        return SafeJSON({"status": "degraded", "version": __version__, "error": str(exc)}, status_code=503)


@router.get("/cities")
def cities():
    rt = _rt()
    return SafeJSON([{"id": rt.city_id, "name": rt.city["name"], "state": rt.city["state"], "country": rt.city["country"]}])


@router.get("/cities/current")
def city_config():
    rt = _rt()
    return SafeJSON({**rt.city, "derive": {k: rt.meta[k] for k in ("flood_class_breaks", "access_types", "zone_hex_radius_m")}})


@router.get("/overview")
def overview():
    _rt()
    return SafeJSON(insight.overview())


@router.get("/sources")
def sources():
    _rt()
    return SafeJSON(insight.data_sources())


@router.get("/alerts")
def alerts():
    _rt()
    return SafeJSON(insight.alerts())


@router.get("/search")
def search(q: str = Query(..., min_length=1, max_length=120), limit: int = Query(12, ge=1, le=30)):
    _rt()
    return SafeJSON({"query": q, "results": insight.search(q, limit)})


# ----------------------------------------------------------------------------- tiles & layers


@router.get("/tiles/{z}/{x}/{y}.pbf")
def tile(z: int, x: int, y: int):
    _rt()
    if z < 0 or z > 22 or x < 0 or y < 0 or x >= 2 ** z or y >= 2 ** z:
        raise HTTPException(400, detail="invalid tile")
    data = tiles.render_tile(z, x, y)
    headers = {"Cache-Control": "public, max-age=86400"}
    if not data:
        return Response(status_code=204, headers=headers)
    return Response(content=data, media_type="application/x-protobuf", headers=headers)


@router.get("/layers/zones")
def zones_layer():
    rt = _rt()
    return Response(content=rt.zones_geojson(), media_type="application/geo+json",
                    headers={"Cache-Control": "public, max-age=3600"})


@router.get("/layers/facilities")
def facilities_layer():
    rt = _rt()
    feats = []
    for _, f in rt.facilities.iterrows():
        feats.append({"type": "Feature", "id": int(f.facility_id),
                      "properties": {"facility_id": int(f.facility_id), "name": f["name"], "type": f["type"],
                                     "source": f["source"], "zone_id": int(f["zone_id"])},
                      "geometry": {"type": "Point", "coordinates": [round(f.geometry.x, 6), round(f.geometry.y, 6)]}})
    return SafeJSON({"type": "FeatureCollection", "features": feats})


@router.get("/layers/localities")
def localities_layer():
    rt = _rt()
    if rt.localities is None:
        return SafeJSON({"type": "FeatureCollection", "features": []})
    feats = [{"type": "Feature", "properties": {"name": r["name"], "source": r["source"]},
              "geometry": {"type": "Point", "coordinates": [round(r.geometry.x, 6), round(r.geometry.y, 6)]}}
             for _, r in rt.localities.iterrows()]
    return SafeJSON({"type": "FeatureCollection", "features": feats})


# ----------------------------------------------------------------------------- features


@router.get("/features/at")
def feature_at(lon: float, lat: float):
    _rt()
    return SafeJSON(insight.at_point(lon, lat))


@router.get("/features/{kind}/{fid}")
def feature(kind: str, fid: int):
    _rt()
    fn = {"building": insight.building, "road": insight.road, "facility": insight.facility, "zone": insight.zone}.get(kind)
    if fn is None:
        raise HTTPException(404, detail="unknown feature kind")
    res = fn(fid)
    if res is None:
        raise HTTPException(404, detail=f"{kind} {fid} not found")
    return SafeJSON(res)


# ----------------------------------------------------------------------------- environment


@router.get("/environment/weather")
def weather():
    _rt()
    return _provider(environment.weather)


@router.get("/environment/air-quality")
def air_quality():
    _rt()
    return _provider(environment.air_quality)


@router.get("/environment/rainfall-history")
def rainfall_history(years: int = Query(30, ge=1, le=80)):
    _rt()
    return _provider(environment.rainfall_history, years)


@router.get("/environment/recorded")
def recorded(kind: str = Query("weather_current", pattern="^(weather_current|air_current)$"), limit: int = Query(200, ge=1, le=2000)):
    rt = _rt()
    return SafeJSON({"kind": kind, "observations": rt.ops.observations(rt.city_id, kind, limit),
                     "note": "Readings stored by ATLAS each time the provider was queried (model values)."})


# ----------------------------------------------------------------------------- analysis


@router.get("/traffic/synthetic")
def traffic_snapshot(hour: Optional[int] = Query(None, ge=0, le=23), weekend: Optional[bool] = None):
    _rt()
    return SafeJSON(traffic.snapshot(hour, weekend))


@router.get("/traffic/profile")
def traffic_profile(weekend: Optional[bool] = None):
    _rt()
    return SafeJSON(traffic.profile_24h(weekend))


@router.get("/analysis/flood")
def flood_summary(limit: int = Query(12, ge=1, le=50)):
    _rt()
    return SafeJSON(flood.summary(limit))


@router.get("/analysis/flood/presets")
def flood_presets(drainage_mm_24h: float = Query(50, ge=0, le=500)):
    _rt()
    return SafeJSON({"presets": flood.PRESETS, "comparison": flood.compare_presets(drainage_mm_24h)})


@router.get("/analysis/access")
def access_coverage(facility_type: str = Query("hospital")):
    _rt()
    return _bad(access.coverage, facility_type)


@router.get("/analysis/nearest")
def nearest(lon: float, lat: float, facility_type: str = "hospital", k: int = Query(5, ge=1, le=20)):
    _rt()
    return _bad(access.nearest, lon, lat, facility_type, k)


@router.get("/analysis/compare")
def compare(a: str, b: str):
    _rt()
    return SafeJSON(access.compare_areas(a, b))


@router.get("/analysis/optimal-sites")
def optimal_sites(facility_type: str = "hospital", count: int = Query(3, ge=1, le=8)):
    _rt()
    return _bad(access.optimal_sites, facility_type, count)


@router.get("/analysis/areas")
def areas():
    rt = _rt()
    return SafeJSON({"areas": sorted([n for n in rt.zones["area_name"].unique() if n != "Unnamed area"])})


# ----------------------------------------------------------------------------- simulations


class ClosureRequest(BaseModel):
    segment_ids: List[int] = Field(..., min_length=1, max_length=50)


class RainfallRequest(BaseModel):
    rain_mm_24h: float = Field(..., ge=0, le=1000)
    drainage_mm_24h: float = Field(50, ge=0, le=500)
    cn_pervious: float = Field(80, ge=30, le=98)


class GrowthRequest(BaseModel):
    growth_pct: float = Field(..., ge=-50, le=500)
    selection: Dict[str, Any] = Field(default_factory=dict)
    people_per_facility_norm: Optional[Dict[str, float]] = None


class FacilityRequest(BaseModel):
    facility_type: str
    lon: float
    lat: float
    name: Optional[str] = None


@router.post("/simulations/road-closure")
def sim_closure(req: ClosureRequest):
    _rt()
    return _bad(routing.simulate_closure, req.segment_ids)


@router.post("/simulations/rainfall")
def sim_rainfall(req: RainfallRequest):
    _rt()
    res = flood.rainfall_scenario(req.rain_mm_24h, req.drainage_mm_24h, req.cn_pervious)
    res["preset_comparison"] = flood.compare_presets(req.drainage_mm_24h)
    return SafeJSON(res)


@router.post("/simulations/population-growth")
def sim_growth(req: GrowthRequest):
    _rt()
    return _bad(access.population_growth, req.growth_pct, req.selection, req.people_per_facility_norm)


@router.post("/simulations/new-facility")
def sim_facility(req: FacilityRequest):
    _rt()
    return _bad(access.new_facility, req.facility_type, req.lon, req.lat, req.name or "Hypothetical facility")


class ScenarioSave(BaseModel):
    type: str = Field(..., pattern="^(road_closure|rainfall|population_growth|new_facility|time_machine)$")
    name: str = Field(..., min_length=1, max_length=120)
    params: Dict[str, Any]
    summary: Dict[str, Any] = Field(default_factory=dict)
    result: Dict[str, Any] = Field(default_factory=dict)


@router.get("/scenarios")
def list_scenarios():
    rt = _rt()
    return SafeJSON({"scenarios": rt.ops.list_scenarios(rt.city_id)})


@router.post("/scenarios")
def save_scenario(req: ScenarioSave):
    rt = _rt()
    return SafeJSON(rt.ops.save_scenario(rt.city_id, req.type, req.name, req.params, req.summary, req.result))


@router.get("/scenarios/{sid}")
def get_scenario(sid: str):
    rt = _rt()
    s = rt.ops.get_scenario(sid)
    if not s:
        raise HTTPException(404, detail="scenario not found")
    return SafeJSON(s)


@router.delete("/scenarios/{sid}")
def delete_scenario(sid: str):
    rt = _rt()
    if not rt.ops.delete_scenario(sid):
        raise HTTPException(404, detail="scenario not found")
    return SafeJSON({"deleted": sid})


# ----------------------------------------------------------------------------- time machine & reports


@router.get("/time-machine")
def time_machine(target_year: int = Query(2035, ge=2021, le=2060), annual_growth_pct: Optional[float] = Query(None, ge=-5, le=15)):
    _rt()
    return SafeJSON(insight.time_machine(target_year, annual_growth_pct))


@router.post("/reports")
def make_report(focus: str = Query("infrastructure priorities", max_length=80)):
    _rt()
    return SafeJSON(insight.report(focus))


# ----------------------------------------------------------------------------- ATLAS AI


class ChatMessage(BaseModel):
    role: str = Field(..., pattern="^(user|assistant)$")
    content: str = Field(..., min_length=1, max_length=4000)


class ChatRequest(BaseModel):
    messages: List[ChatMessage] = Field(..., min_length=1, max_length=30)
    context: Dict[str, Any] = Field(default_factory=dict)


@router.get("/ai/status")
def ai_status():
    return SafeJSON(orchestrator.status())


@router.post("/ai/chat")
def ai_chat(req: ChatRequest):
    _rt()
    return SafeJSON(orchestrator.chat([m.model_dump() for m in req.messages], req.context))
