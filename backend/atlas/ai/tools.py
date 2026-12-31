"""Tool registry for ATLAS AI.

Each tool calls the same services as the REST API and returns:
  summary      compact figures for the language model (or the rule-based composer)
  evidence     what the UI shows in the evidence panel (kind, sources, assumptions, limitations)
  map_actions  instructions for the 3D map (set mode, highlight zones, fly to, show GeoJSON)
"""
from __future__ import annotations

import time
from dataclasses import dataclass, field
from typing import Any, Callable, Dict, List, Optional

from ..runtime import get_runtime
from ..services import access, environment, flood, insight, routing, traffic

FACILITY_TYPES = ["hospital", "clinic", "school", "fire_station", "police"]


@dataclass
class ToolResult:
    summary: Dict[str, Any]
    title: str
    meta: Dict[str, Any]
    map_actions: List[Dict[str, Any]] = field(default_factory=list)
    data: Optional[Dict[str, Any]] = None


@dataclass
class Tool:
    name: str
    description: str
    parameters: Dict[str, Any]
    fn: Callable[[Dict[str, Any], Dict[str, Any]], ToolResult]


def _ctx_point(args: Dict[str, Any], ctx: Dict[str, Any]):
    lon, lat = args.get("lon"), args.get("lat")
    if lon is None or lat is None:
        sel = (ctx or {}).get("selection") or {}
        lon, lat = sel.get("lon"), sel.get("lat")
    if (lon is None or lat is None) and args.get("place"):
        hits = insight.search(str(args["place"]), limit=1)
        if hits:
            lon, lat = hits[0]["lon"], hits[0]["lat"]
    return (float(lon), float(lat)) if lon is not None and lat is not None else (None, None)


# ----------------------------------------------------------------------------- tools


def geographic_query(args, ctx) -> ToolResult:
    hits = insight.search(str(args.get("query", "")), limit=int(args.get("limit", 6)))
    actions = []
    if hits:
        actions.append({"type": "fly_to", "center": [hits[0]["lon"], hits[0]["lat"]], "zoom": 15.5})
        actions.append({"type": "markers", "items": [{"lon": h["lon"], "lat": h["lat"], "label": h["name"]} for h in hits]})
    zone = None
    if hits:
        zid = get_runtime().zone_at(hits[0]["lon"], hits[0]["lat"])
        if zid is not None:
            z = get_runtime().zones.loc[zid]
            zone = {"zone_id": zid, "area": z.area_name, "flood_class": z.flood_class, "population_est": round(float(z.population))}
    return ToolResult({"matches": hits, "zone_of_first_match": zone}, "Location lookup",
                      {"kind": "reference", "sources": [{"name": "OpenStreetMap / Overture / GeoNames search index"}],
                       "assumptions": [], "limitations": ["Searches names in the local study-area index only."]}, actions)


def traffic_analysis(args, ctx) -> ToolResult:
    snap = traffic.snapshot(args.get("hour"), args.get("weekend"), include_segments=False)
    prof = traffic.profile_24h(args.get("weekend"))
    peak = max(prof["hours"], key=lambda h: h["heavy_or_severe_share"])
    summary = {"hour": snap["hour"], "weekend": snap["weekend"], "data_kind": "SYNTHETIC (no traffic observations)",
               "share_of_road_km": snap["summary"]["share_of_road_km"],
               "network_mean_speed_kph": snap["summary"]["network_mean_speed_kph"],
               "hotspots": [{k: h[k] for k in ("road", "level", "vc", "modelled_speed_kph")} for h in snap["hotspots"][:6]],
               "synthetic_peak_hour": peak}
    actions = [{"type": "set_mode", "mode": "traffic"}, {"type": "set_traffic_hour", "hour": snap["hour"]}]
    if snap["hotspots"]:
        actions.append({"type": "highlight_segments", "ids": [i for h in snap["hotspots"][:5] for i in h["segment_ids"]]})
    return ToolResult(summary, "Traffic (synthetic model)", snap["meta"], actions)


def environmental_analysis(args, ctx) -> ToolResult:
    summary: Dict[str, Any] = {}
    metas = []
    try:
        w = environment.weather()
        summary["weather_now"] = {k: w["current"][k] for k in ("time", "temperature_c", "humidity_pct", "precip_mm", "wind_kph", "conditions")}
        summary["daily"] = [{k: d[k] for k in ("date", "precip_sum_mm", "tmax_c", "tmin_c", "rain_class", "is_forecast")} for d in w["daily"]]
        summary["weather_provider_status"] = w["provider_status"]["status"]
        metas.append(w["meta"])
    except environment.ProviderUnavailable as exc:
        summary["weather_error"] = str(exc)[:160]
    try:
        a = environment.air_quality()
        c = a["current"]
        summary["air_now"] = {"time": c["time"], "pm2_5": c["pm2_5"], "pm10": c["pm10"], "naqi": c["naqi"]["index"],
                              "naqi_category": c["naqi"]["category"], "dominant": c["naqi"]["dominant"]}
        summary["air_daily_naqi"] = a["daily"]
        metas.append(a["meta"])
    except environment.ProviderUnavailable as exc:
        summary["air_error"] = str(exc)[:160]
    if args.get("include_rainfall_history"):
        try:
            h = environment.rainfall_history(30)
            summary["wettest_days_era5"] = h["wettest_days"][:6]
            metas.append(h["meta"])
        except environment.ProviderUnavailable:
            pass
    summary["spatial_resolution_note"] = "Air quality: one CAMS model cell (~45 km) covers the city; no within-city hotspots can be resolved."
    merged = {"kind": "modelled", "sources": [s for m in metas for s in m["sources"]],
              "assumptions": [x for m in metas for x in m["assumptions"]],
              "limitations": [x for m in metas for x in m["limitations"]]}
    return ToolResult(summary, "Weather & air quality", merged, [{"type": "set_mode", "mode": "environmental"}])


def flood_vulnerability(args, ctx) -> ToolResult:
    zid = args.get("zone_id")
    if zid is None and args.get("use_selection"):
        sel = (ctx or {}).get("selection") or {}
        zid = sel.get("zone_id")
        if zid is None and sel.get("lon") is not None:
            zid = get_runtime().zone_at(sel["lon"], sel["lat"])
    if zid is not None:
        d = flood.zone_detail(int(zid))
        if d is None:
            raise ValueError(f"zone {zid} not found")
        top = sorted(d["contributions"], key=lambda c: c["points"], reverse=True)[:5]
        summary = {"zone_id": d["zone_id"], "area": d["area"], "flood_index": d["flood_index"], "class": d["flood_class"],
                   "percentile_in_study_area": d["percentile"], "dominant_hazard": d["dominant_hazard"],
                   "fluvial_index": d["fluvial_index"], "pluvial_index": d["pluvial_index"],
                   "rel_elev_m": d["rel_elev_m"], "height_above_river_m": d["height_above_river_m"],
                   "dist_river_m": d["dist_river_m"], "top_contributions": top, "population_est": d["population"]}
        actions = [{"type": "set_mode", "mode": "flood"}, {"type": "highlight_zones", "ids": [d["zone_id"]], "style": "selected"},
                   {"type": "fly_to", "center": [d["lon"], d["lat"]], "zoom": 15.5}]
        return ToolResult(summary, f"Flood factors — zone {d['zone_id']}", d["meta"], actions)
    s = flood.summary(limit=int(args.get("limit", 8)))
    summary = {"label": s["meta"]["label"], "distribution": s["distribution"],
               "areas_by_population_in_high_or_very_high": s["area_ranking"][:8],
               "top_zones": [{k: z[k] for k in ("zone_id", "area", "flood_index", "dominant_hazard", "population")} for z in s["hotspot_zones"][:6]],
               "exposure_high_or_very_high": {k: v for k, v in s["exposure_high_or_very_high"].items() if k != "facilities"},
               "weights": s["method"]["weights"]}
    actions = [{"type": "set_mode", "mode": "flood"},
               {"type": "highlight_zones", "ids": s["very_high_zone_ids"], "style": "risk"}]
    if s["area_ranking"]:
        a = s["area_ranking"][0]
        actions.append({"type": "fly_to", "center": [a["lon"], a["lat"]], "zoom": 13.6})
    return ToolResult(summary, "Flood vulnerability assessment", s["meta"], actions)


def infrastructure_lookup(args, ctx) -> ToolResult:
    ftype = args.get("facility_type", "hospital")
    lon, lat = _ctx_point(args, ctx)
    if lon is None:
        counts = get_runtime().facilities["type"].value_counts().to_dict()
        return ToolResult({"counts_by_type": {k: int(v) for k, v in counts.items()},
                           "note": "No location given; returning counts. Select a point or name a place for nearest-facility lookup."},
                          "Facility inventory", {"kind": "reference", "sources": [{"name": "OpenStreetMap"}, {"name": "Overture Places"}],
                                                 "assumptions": [], "limitations": access.ACCESS_LIMITATIONS},
                          [{"type": "set_mode", "mode": "infrastructure"}])
    n = access.nearest(lon, lat, ftype, k=int(args.get("limit", 5)))
    actions = [{"type": "set_mode", "mode": "infrastructure"},
               {"type": "markers", "items": [{"lon": r["lon"], "lat": r["lat"], "label": f"{r['name']} · {r['drive_min']} min"} for r in n["results"]]},
               {"type": "fly_to", "center": [lon, lat], "zoom": 14.5}]
    if n["route_to_nearest"]:
        actions.append({"type": "show_routes", "geojson": {"type": "FeatureCollection", "features": [
            {**n["route_to_nearest"], "properties": {**n["route_to_nearest"]["properties"], "role": "alternative"}}]}})
    return ToolResult({"origin": n["origin"], "facility_type": ftype, "nearest": n["results"]},
                      f"Nearest {access.TYPE_LABELS.get(ftype, ftype).lower()}", n["meta"], actions)


def accessibility_analysis(args, ctx) -> ToolResult:
    if args.get("compare_areas"):
        a, b = (list(args["compare_areas"]) + ["", ""])[:2]
        c = access.compare_areas(a, b)
        return ToolResult(c, f"Comparison: {a} vs {b}", c["meta"], [{"type": "set_mode", "mode": "infrastructure"}])
    ftype = args.get("facility_type", "hospital")
    if args.get("suggest_sites"):
        s = access.optimal_sites(ftype, count=int(args.get("count", 3)))
        actions = [{"type": "set_mode", "mode": "infrastructure"},
                   {"type": "markers", "items": [{"lon": x["lon"], "lat": x["lat"], "label": f"Candidate {x['rank']}: +{x['population_newly_covered']:,}"} for x in s.get("sites", [])]}]
        if s.get("sites"):
            actions.append({"type": "fly_to", "center": [s["sites"][0]["lon"], s["sites"][0]["lat"]], "zoom": 13.5})
        return ToolResult({k: v for k, v in s.items() if k != "meta"}, f"Candidate sites — {access.TYPE_LABELS.get(ftype, ftype)}",
                          s.get("meta", {"kind": "hypothetical", "sources": [], "assumptions": [], "limitations": []}), actions)
    c = access.coverage(ftype, limit=8)
    if not c.get("available"):
        return ToolResult(c, f"Access — {access.TYPE_LABELS.get(ftype, ftype)}", c["meta"], [{"type": "set_mode", "mode": "infrastructure"}])
    summary = {k: c[k] for k in ("type", "facilities", "threshold", "population_total", "population_covered", "share_covered",
                                 "mean_access_popw", "unit", "p90_access")}
    summary["areas_with_most_uncovered_residents"] = c["area_ranking"][:6]
    actions = [{"type": "set_mode", "mode": "infrastructure"}, {"type": "set_access_type", "facility_type": ftype},
               {"type": "highlight_zones", "ids": c["underserved_zone_ids"][:800], "style": "gap"}]
    return ToolResult(summary, f"Access — {access.TYPE_LABELS.get(ftype, ftype)}", c["meta"], actions)


def scenario_simulation(args, ctx) -> ToolResult:
    kind = args.get("scenario")
    p = args.get("params") or {}
    sel = (ctx or {}).get("selection") or {}
    if kind == "road_closure":
        ids = p.get("segment_ids") or ([sel["segment_id"]] if sel.get("segment_id") is not None else [])
        if not ids and p.get("road_name"):
            rt = get_runtime()
            m = rt.roads[rt.roads["name"].fillna("").str.lower() == str(p["road_name"]).lower()]
            ids = m.sort_values("btw", ascending=False)["segment_id"].head(1).tolist()
        if not ids:
            raise ValueError("No road selected. Click a road segment on the map (or name a road) first.")
        r = routing.simulate_closure(ids)
        summary = {k: r[k] for k in ("closed", "detour", "trip_sample")}
        summary["hospital_access"] = {k: v for k, v in r["hospital_access"].items() if k != "zones"}
        actions = [{"type": "open_simulation", "simulation": "road_closure", "result": r}]
        return ToolResult(summary, "Road closure simulation", r["meta"], actions, data=r)
    if kind == "rainfall":
        mm = float(p.get("rain_mm_24h") or flood.PRESETS.get(p.get("preset", "extreme"), flood.PRESETS["extreme"])["rain_mm_24h"])
        r = flood.rainfall_scenario(mm, float(p.get("drainage_mm_24h", 50)))
        summary = {"params": r["params"], "distribution": r["distribution"], "areas": r["area_ranking"][:6],
                   "exposure_high_or_severe": {k: v for k, v in r["exposure_high_or_severe"].items() if k != "facilities"},
                   "preset_comparison": flood.compare_presets(float(p.get("drainage_mm_24h", 50)))}
        actions = [{"type": "open_simulation", "simulation": "rainfall", "result": r}]
        return ToolResult(summary, f"Rainfall scenario — {mm:g} mm / 24 h", r["meta"], actions, data=r)
    if kind == "population_growth":
        selection = p.get("selection") or ({"area_name": p["area_name"]} if p.get("area_name") else
                                           ({"lon": sel["lon"], "lat": sel["lat"], "radius_m": 1000} if sel.get("lon") else {"all": True}))
        r = access.population_growth(float(p.get("growth_pct", 20)), selection)
        summary = {k: r[k] for k in ("params", "selection_areas", "population_baseline", "population_simulated", "by_facility_type")}
        actions = [{"type": "open_simulation", "simulation": "population_growth", "result": r}]
        return ToolResult(summary, f"Population growth +{float(p.get('growth_pct', 20)):g}%", r["meta"], actions, data=r)
    if kind == "new_facility":
        lon, lat = _ctx_point(p, ctx)
        if lon is None:
            raise ValueError("Pick a location on the map (or name a place) for the hypothetical facility.")
        r = access.new_facility(p.get("facility_type", "hospital"), lon, lat)
        summary = {k: r[k] for k in ("params", "baseline", "simulated", "unit", "threshold", "population_newly_covered",
                                     "catchment_population", "zones_improved")}
        actions = [{"type": "open_simulation", "simulation": "new_facility", "result": r}]
        return ToolResult(summary, "New facility simulation", r["meta"], actions, data=r)
    raise ValueError("scenario must be one of road_closure, rainfall, population_growth, new_facility")


def generate_report(args, ctx) -> ToolResult:
    r = insight.report(str(args.get("focus", "infrastructure priorities")))
    summary = {k: r[k] for k in ("title", "observations", "problem_areas", "interventions", "limitations")}
    actions = [{"type": "set_mode", "mode": "flood"}, {"type": "highlight_zones", "ids": r["highlight_zone_ids"], "style": "risk"},
               {"type": "open_report", "report": r}]
    if r["candidate_sites"]:
        actions.append({"type": "markers", "items": [{"lon": s["lon"], "lat": s["lat"], "label": f"Candidate hospital site {s['rank']}"} for s in r["candidate_sites"]]})
    return ToolResult(summary, r["title"], r["meta"], actions, data=r)


TOOLS: Dict[str, Tool] = {t.name: t for t in [
    Tool("geographic_query", "Find places, roads, landmarks or facilities by name in the study area; returns coordinates and the flood class of the location.",
         {"type": "object", "properties": {"query": {"type": "string"}, "limit": {"type": "integer"}}, "required": ["query"]}, geographic_query),
    Tool("traffic_analysis", "SYNTHETIC traffic demonstration model for an hour of day: congestion shares, modelled speeds, hotspot roads. Not observed traffic.",
         {"type": "object", "properties": {"hour": {"type": "integer", "minimum": 0, "maximum": 23}, "weekend": {"type": "boolean"}}}, traffic_analysis),
    Tool("environmental_analysis", "Current and forecast weather, modelled air quality with CPCB NAQI estimate, optional 30-year rainfall extremes (ERA5).",
         {"type": "object", "properties": {"include_rainfall_history": {"type": "boolean"}}}, environmental_analysis),
    Tool("flood_vulnerability", "Relative flood susceptibility (river and rainfall waterlogging) by area and zone, exposure of people and facilities, or factor breakdown for one zone.",
         {"type": "object", "properties": {"zone_id": {"type": "integer"}, "use_selection": {"type": "boolean", "description": "explain the zone at the user's selected location"},
                                           "limit": {"type": "integer"}}}, flood_vulnerability),
    Tool("infrastructure_lookup", "Nearest facilities of a type from a location by drive time (uses the user's selection if no coordinates).",
         {"type": "object", "properties": {"facility_type": {"type": "string", "enum": FACILITY_TYPES}, "lon": {"type": "number"},
                                           "lat": {"type": "number"}, "place": {"type": "string"}, "limit": {"type": "integer"}}}, infrastructure_lookup),
    Tool("accessibility_analysis", "Population coverage and underserved areas for a facility type; or compare two named areas; or suggest new facility sites (maximal coverage).",
         {"type": "object", "properties": {"facility_type": {"type": "string", "enum": FACILITY_TYPES},
                                           "compare_areas": {"type": "array", "items": {"type": "string"}, "minItems": 2, "maxItems": 2},
                                           "suggest_sites": {"type": "boolean"}, "count": {"type": "integer"}}}, accessibility_analysis),
    Tool("scenario_simulation", "Run a what-if: road_closure (selected road or road_name), rainfall (rain_mm_24h or preset moderate/heavy/extreme), population_growth (growth_pct, area_name), new_facility (facility_type at selected point or place).",
         {"type": "object", "properties": {"scenario": {"type": "string", "enum": ["road_closure", "rainfall", "population_growth", "new_facility"]},
                                           "params": {"type": "object"}}, "required": ["scenario"]}, scenario_simulation),
    Tool("generate_report", "Compile an evidence-backed priorities report (observations, problem areas, interventions, assumptions, limitations).",
         {"type": "object", "properties": {"focus": {"type": "string"}}}, generate_report),
]}


def run_tool(name: str, args: Dict[str, Any], ctx: Dict[str, Any]) -> Dict[str, Any]:
    started = time.time()
    tool = TOOLS.get(name)
    if tool is None:
        return {"tool": name, "args": args, "status": "error", "error": f"unknown tool {name}", "duration_ms": 0}
    try:
        res = tool.fn(args or {}, ctx or {})
        return {"tool": name, "args": args, "status": "ok", "title": res.title, "summary": res.summary, "meta": res.meta,
                "map_actions": res.map_actions, "duration_ms": int((time.time() - started) * 1000)}
    except (ValueError, KeyError) as exc:
        return {"tool": name, "args": args, "status": "error", "error": str(exc), "duration_ms": int((time.time() - started) * 1000)}
