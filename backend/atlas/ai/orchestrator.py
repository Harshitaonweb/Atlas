"""ATLAS AI orchestrator.

LLM mode  (API key configured): the model plans tool calls, ATLAS executes them, the model writes
          the answer from tool outputs only.
Rule mode (no key): keyword intent routing to the same tools and a templated answer built from
          the returned figures. The response says which mode produced it.
"""
from __future__ import annotations

import re
import time
from typing import Any, Dict, List, Optional, Tuple

from ..runtime import get_runtime
from . import llm
from .tools import FACILITY_TYPES, TOOLS, run_tool

SYSTEM_PROMPT = """You are ATLAS AI, the analyst inside ATLAS, an urban digital twin of {city} ({study_area}).
You answer with the platform's analytical tools. Rules:
- Every number you state must come from a tool result in this conversation. Never estimate or invent figures.
- Call tools before answering factual questions. Prefer one or two well-chosen tools.
- Say what kind of data a figure is: modelled (weather/air), estimated (population, flood index),
  synthetic (traffic: no observations exist), hypothetical (simulations). The flood index is a relative
  susceptibility ranking, not a flood forecast.
- Mention the main assumptions and limitations briefly. If data is missing, say so plainly.
- Be concise: at most ~170 words, short paragraphs or bullets, name the areas.
The user's current map selection (may be empty): {selection}"""

TYPE_WORDS = {"hospital": "hospital", "clinic": "clinic", "school": "school", "fire": "fire_station", "police": "police"}


def _selection_text(ctx: Dict[str, Any]) -> str:
    sel = (ctx or {}).get("selection")
    if not sel:
        return "none"
    keep = {k: sel.get(k) for k in ("kind", "name", "zone_id", "segment_id", "building_id", "facility_id", "lon", "lat") if sel.get(k) is not None}
    return str(keep)


def _ftype(text: str) -> Optional[str]:
    for word, ftype in TYPE_WORDS.items():
        if word in text:
            return ftype
    return None


def _area_names() -> List[str]:
    names = get_runtime().zones["area_name"].unique().tolist()
    return sorted([n for n in names if n != "Unnamed area"], key=len, reverse=True)


def _find_areas(text: str) -> List[str]:
    low = text.lower()
    hits = []
    for name in _area_names():
        if name.lower() in low and not any(name.lower() in h.lower() for h in hits):
            hits.append(name)
    return hits


def plan_rules(question: str, ctx: Dict[str, Any]) -> List[Tuple[str, Dict[str, Any]]]:
    q = question.lower()
    sel = (ctx or {}).get("selection") or {}
    pct = re.search(r"(\d+(?:\.\d+)?)\s*(%|percent)", q)
    mm = re.search(r"(\d+(?:\.\d+)?)\s*mm", q)
    ftype = _ftype(q)
    areas = _find_areas(question)
    calls: List[Tuple[str, Dict[str, Any]]] = []
    if re.search(r"report|prioriti|recommend|improvement|what should the city", q):
        return [("generate_report", {"focus": "infrastructure priorities"})]
    if re.search(r"\bclos(e|ed|ure|ing)\b|block(ed)?\b", q) and re.search(r"road|street|segment|path|this", q):
        return [("scenario_simulation", {"scenario": "road_closure", "params": {}})]
    if re.search(r"compare", q) and len(areas) >= 2:
        return [("accessibility_analysis", {"compare_areas": areas[:2]})]
    if pct and re.search(r"population|people|grow|increase|residents", q):
        params: Dict[str, Any] = {"growth_pct": float(pct.group(1))}
        if areas:
            params["area_name"] = areas[0]
        return [("scenario_simulation", {"scenario": "population_growth", "params": params})]
    if re.search(r"where should|new (hospital|school|clinic|police|fire)|build|construct|best (site|location)", q):
        return [("accessibility_analysis", {"facility_type": ftype or "hospital", "suggest_sites": True})]
    if re.search(r"why", q) and re.search(r"vulnerab|flood|risk", q) and (sel or areas):
        if sel:
            return [("flood_vulnerability", {"use_selection": True})]
        return [("geographic_query", {"query": areas[0]}), ("flood_vulnerability", {"limit": 8})]
    if re.search(r"flood|waterlog|inundat|vulnerab|drain|monsoon|extreme rain|heavy rain|rainfall", q):
        calls.append(("flood_vulnerability", {"limit": 8}))
        if re.search(r"extreme|heavy|scenario|mm|if .*rain", q):
            rain = float(mm.group(1)) if mm else (250.0 if "extreme" in q else 115.0)
            calls.append(("scenario_simulation", {"scenario": "rainfall", "params": {"rain_mm_24h": rain}}))
        return calls
    if re.search(r"nearest|closest|near me|near here|nearby|how far", q) and ftype:
        args: Dict[str, Any] = {"facility_type": ftype}
        place = re.search(r"(?:closest to|nearest to|near to|near|around|from|to)\s+(?!me\b|here\b|this\b)([^?.!,]+)", question, re.I)
        if not sel and (areas or place):
            args["place"] = areas[0] if areas else place.group(1).strip()
        return [("infrastructure_lookup", args)]
    if re.search(r"air|aqi|pollut|pm2|pm10|smog|weather|temperature|humid|forecast", q):
        return [("environmental_analysis", {"include_rainfall_history": "history" in q or "past" in q})]
    if re.search(r"traffic|congest|jam|commute|speed", q):
        hour = re.search(r"\b(\d{1,2})\s*(am|pm|h|:00)", q)
        args = {}
        if hour:
            h = int(hour.group(1)) % 12 + (12 if hour.group(2) == "pm" else 0) if hour.group(2) in ("am", "pm") else int(hour.group(1))
            args["hour"] = h
        return [("traffic_analysis", args)]
    if re.search(r"access|coverage|underserved|infrastructure|facilit|need better|lack", q):
        return [("accessibility_analysis", {"facility_type": ftype or "hospital"}),
                *([("accessibility_analysis", {"facility_type": "school"})] if not ftype else [])]
    if ftype:
        return [("infrastructure_lookup", {"facility_type": ftype, **({"place": areas[0]} if areas else {})})]
    if areas or len(q.split()) <= 4:
        return [("geographic_query", {"query": areas[0] if areas else question})]
    return []


def _fmt_int(v: Any) -> str:
    try:
        return f"{int(round(float(v))):,}"
    except (TypeError, ValueError):
        return "n/a"


def compose_rules(question: str, results: List[Dict[str, Any]]) -> str:
    if not results:
        return ("I could not map that question to an ATLAS analysis. I can analyse flood vulnerability, rainfall "
                "scenarios, facility access and gaps, nearest facilities, road closures, population growth, weather "
                "and modelled air quality, the synthetic traffic model, or compile a priorities report.")
    parts: List[str] = []
    for r in results:
        if r["status"] != "ok":
            parts.append(f"⚠ {r['tool'].replace('_', ' ')}: {r['error']}")
            continue
        s, t = r["summary"], r["tool"]
        if t == "flood_vulnerability" and "areas_by_population_in_high_or_very_high" in s:
            top = s["areas_by_population_in_high_or_very_high"][:5]
            exp = s["exposure_high_or_very_high"]
            lines = [f"{i + 1}. **{a['area']}** — {_fmt_int(a['population_in_high_or_very_high'])} residents in high/very-high zones "
                     f"(rainfall index {a['pluvial_index_popw']}, river index {a['fluvial_index_popw']})" for i, a in enumerate(top)]
            parts.append("**Flood vulnerability (relative index, not a forecast).** Areas with the most residents in high or "
                         "very-high susceptibility zones:\n" + "\n".join(lines) +
                         f"\n\nAcross the study area {exp['zones']} zones (~{_fmt_int(exp['population'])} residents, "
                         f"{exp['road_km']} km of road) rank high or very high.")
        elif t == "flood_vulnerability":
            top = ", ".join(f"{c['label'].lower()} ({c['points']} pts)" for c in s["top_contributions"][:3])
            parts.append(f"**Zone {s['zone_id']} ({s['area']})** scores {s['flood_index']} — class *{s['class'].replace('_', ' ')}*, "
                         f"higher than {s['percentile_in_study_area']}% of land zones. Dominant hazard: {s['dominant_hazard']}. "
                         f"Main contributors: {top}. It sits {s['rel_elev_m']} m relative to its 1 km surroundings and "
                         f"{s['height_above_river_m']} m above the Ganga reference level, {_fmt_int(s['dist_river_m'])} m from the river.")
        elif t == "scenario_simulation" and "preset_comparison" in s:
            e = s["exposure_high_or_severe"]
            comp = "; ".join(f"{p['rain_mm_24h']:g} mm → {_fmt_int(p['population_high_or_severe'])} residents" for p in s["preset_comparison"])
            areas = ", ".join(a["area"] for a in s["areas"][:4])
            parts.append(f"**Hypothetical {s['params']['rain_mm_24h']:g} mm / 24 h rainfall** (SCS-CN screening model, "
                         f"{s['params']['drainage_mm_24h']:g} mm drainage assumed): {e['zones']} zones with ~{_fmt_int(e['population'])} "
                         f"residents and {sum(e['facilities_by_type'].values())} facilities show high or severe ponding potential, "
                         f"concentrated in {areas}. Scenario comparison: {comp}.")
        elif t == "scenario_simulation" and "detour" in s:
            d, ts, h = s["detour"], s["trip_sample"], s["hospital_access"]
            extra = "no alternative route exists" if d["extra_time_s"] is None else f"+{d['extra_time_s'] / 60:.1f} min / +{_fmt_int(d['extra_m'])} m"
            parts.append(f"**Closing {s['closed']['name'] or 'the selected segment'}** ({s['closed']['highway']}, {s['closed']['length_m']:.0f} m): "
                         f"detour between its ends {extra}. In a sample of {ts['pairs']} trips within {ts['radius_m'] / 1000:g} km, "
                         f"{ts['affected_pairs']} are longer (mean +{ts['mean_extra_s'] / 60:.1f} min, max +{ts['max_extra_s'] / 60:.1f} min). "
                         f"Hospital access gets slower for {h['zones_slower']} zones (~{_fmt_int(h['population_slower'])} residents). "
                         "This is free-flow route analysis, not a traffic-flow prediction.")
        elif t == "scenario_simulation" and "by_facility_type" in s:
            rows = [f"{x['label']}: {_fmt_int(x['people_per_facility_serving_baseline'])} → {_fmt_int(x['people_per_facility_serving_simulated'])} people per serving facility"
                    for x in s["by_facility_type"] if x.get("available")]
            where = ", ".join(s["selection_areas"]) or "the selection"
            parts.append(f"**Population +{s['params']['growth_pct']:g}% in {where}** (hypothetical): "
                         f"{_fmt_int(s['population_baseline'])} → {_fmt_int(s['population_simulated'])} residents.\n- " + "\n- ".join(rows))
        elif t == "scenario_simulation":
            parts.append(f"**Hypothetical {s['params']['type'].replace('_', ' ')}**: {_fmt_int(s['population_newly_covered'])} residents newly "
                         f"within {s['threshold']}; population-weighted access {s['baseline']['mean_access_popw']} → "
                         f"{s['simulated']['mean_access_popw']} {s['unit']} ({s['zones_improved']} zones improve).")
        elif t == "accessibility_analysis" and "sites" in s:
            if not s["sites"]:
                parts.append(s.get("message", "No candidate sites found."))
            else:
                lines = [f"{x['rank']}. near **{x['area']}**{' (' + x['near_road'] + ')' if x.get('near_road') else ''} — "
                         f"+{_fmt_int(x['population_newly_covered'])} residents within {s['threshold']}" for x in s["sites"]]
                parts.append(f"**Candidate {s['label'].lower()} sites** (greedy coverage search, indicative):\n" + "\n".join(lines) +
                             f"\nCoverage would rise from {_fmt_int(s['population_covered_before'])} to {_fmt_int(s['population_covered_after'])} residents.")
        elif t == "accessibility_analysis" and "areas" in s:
            rows = []
            for a in s["areas"]:
                if not a.get("found"):
                    rows.append(f"- {a['area']}: not found")
                    continue
                acc = a["access"]
                rows.append(f"- **{a['area']}**: ~{_fmt_int(a['population'])} residents, flood index {a['flood_index_popw']}, "
                            f"hospital {acc.get('hospital', {}).get('mean_popw', 'n/a')} min, school {acc.get('school', {}).get('mean_popw', 'n/a')} m, "
                            f"police {acc.get('police', {}).get('mean_popw', 'n/a')} min (population-weighted)")
            parts.append("**Neighbourhood comparison**\n" + "\n".join(rows))
        elif t == "accessibility_analysis":
            if not s.get("available", True) and "message" in s:
                parts.append(s["message"])
                continue
            worst = ", ".join(f"{a['area']} ({_fmt_int(a['uncovered_population'])})" for a in s["areas_with_most_uncovered_residents"][:4])
            parts.append(f"**{s['type'].replace('_', ' ').title()} access**: {s['share_covered'] * 100:.0f}% of residents are within "
                         f"{s['threshold']} of one of {s['facilities']} mapped facilities (mean {s['mean_access_popw']} {s['unit']}). "
                         f"Most residents beyond the threshold: {worst}.")
        elif t == "infrastructure_lookup" and "nearest" in s:
            rows = [f"{i + 1}. {x['name']} — {x['drive_min']} min drive ({_fmt_int(x['straight_line_m'])} m straight line)" for i, x in enumerate(s["nearest"])]
            parts.append(f"**Nearest {s['facility_type'].replace('_', ' ')}s** (free-flow drive time):\n" + ("\n".join(rows) or "none reachable within 60 min"))
        elif t == "infrastructure_lookup":
            parts.append("Mapped facilities: " + ", ".join(f"{k.replace('_', ' ')} {v}" for k, v in s["counts_by_type"].items()) + ". " + s["note"])
        elif t == "environmental_analysis":
            bits = []
            if "weather_now" in s:
                w = s["weather_now"]
                bits.append(f"Weather ({w['time']}, model): {w['temperature_c']} °C, {w['humidity_pct']}% humidity, {w['conditions'].lower()}.")
                fut = [d for d in s["daily"] if d["is_forecast"]]
                if fut:
                    wet = max(fut, key=lambda d: d["precip_sum_mm"] or 0)
                    if (wet["precip_sum_mm"] or 0) < 2.5:
                        bits.append(f"No significant rain in the {len(fut)}-day forecast (max {wet['precip_sum_mm']} mm/day).")
                    else:
                        bits.append(f"Wettest forecast day: {wet['date']} with {wet['precip_sum_mm']} mm ({wet['rain_class'].lower()}).")
            if "air_now" in s:
                a = s["air_now"]
                bits.append(f"Air quality (CAMS model): PM2.5 {a['pm2_5']} µg/m³, PM10 {a['pm10']} µg/m³; estimated NAQI "
                            f"{_fmt_int(a['naqi'])} ({a['naqi_category'] or 'n/a'}), dominant {str(a['dominant']).replace('_', '.')}.")
            if "wettest_days_era5" in s:
                bits.append("Wettest days on record (ERA5): " + ", ".join(f"{d['date']} ({d['mm']} mm)" for d in s["wettest_days_era5"][:3]) + ".")
            bits.append(s["spatial_resolution_note"] + " Station data (CPCB via OpenAQ) is needed to locate hotspots.")
            parts.append(" ".join(bits))
        elif t == "traffic_analysis":
            sh = s["share_of_road_km"]
            hs = ", ".join(f"{h['road']} ({h['level']})" for h in s["hotspots"][:4])
            parts.append(f"**Synthetic traffic model, {s['hour']:02d}:00** — no traffic observations exist for Patna in ATLAS, so these "
                         f"patterns are demonstrative. Heavy/severe: {(sh['heavy'] + sh['severe']) * 100:.0f}% of road km; modelled "
                         f"network speed {s['network_mean_speed_kph']} km/h. Busiest roads in the model: {hs}.")
        elif t == "geographic_query":
            m = s["matches"]
            if not m:
                parts.append("No matching place in the study-area index.")
            else:
                z = s.get("zone_of_first_match")
                extra = f" It lies in zone {z['zone_id']} ({z['area']}), flood class {z['flood_class'].replace('_', ' ')}." if z else ""
                parts.append(f"Found **{m[0]['name']}** ({m[0]['kind']}) at {m[0]['lat']:.4f}, {m[0]['lon']:.4f}.{extra}" +
                             (f" Other matches: {', '.join(x['name'] for x in m[1:4])}." if len(m) > 1 else ""))
        elif t == "generate_report":
            top = "\n".join(f"{i['priority']}. {i['action']} — {i['rationale']}" for i in s["interventions"])
            parts.append(f"**{s['title']}** — full report opened in the Reports panel.\n\nPriorities:\n{top}")
    limits = []
    for r in results:
        if r["status"] == "ok":
            limits.extend(r["meta"].get("limitations", [])[:1])
    if limits:
        parts.append("*Limitations:* " + " ".join(dict.fromkeys(limits)))
    return "\n\n".join(parts)


def _evidence(r: Dict[str, Any]) -> Dict[str, Any]:
    m = r.get("meta") or {}
    return {"tool": r["tool"], "title": r.get("title", r["tool"]), "status": r["status"], "kind": m.get("kind"),
            "sources": m.get("sources", []), "assumptions": m.get("assumptions", []), "limitations": m.get("limitations", []),
            "summary": r.get("summary"), "error": r.get("error")}


def chat(messages: List[Dict[str, str]], ctx: Dict[str, Any]) -> Dict[str, Any]:
    started = time.time()
    rt = get_runtime()
    question = messages[-1]["content"] if messages else ""
    mode = "llm" if llm.provider() else "rules"
    results: List[Dict[str, Any]] = []
    answer = ""
    error = None
    if mode == "llm":
        try:
            answer, results = _chat_llm(messages, ctx)
        except llm.LLMError as exc:
            error = str(exc)
            mode = "rules"
    if mode == "rules":
        results = [run_tool(name, args, ctx) for name, args in plan_rules(question, ctx)]
        answer = compose_rules(question, results)
        if error:
            answer = f"*(Language model unavailable — {error[:120]}. Answered in rule-based mode.)*\n\n" + answer
    actions = [a for r in results if r["status"] == "ok" for a in r.get("map_actions", [])]
    steps = [{"tool": r["tool"], "args": r["args"], "status": r["status"], "duration_ms": r["duration_ms"],
              "title": r.get("title"), "error": r.get("error")} for r in results]
    duration = int((time.time() - started) * 1000)
    rt.ops.log_ai(rt.city_id, question, mode, [r["tool"] for r in results], answer, duration)
    return {"answer": answer, "mode": mode, "provider": llm.provider(), "model": llm.model_name(),
            "steps": steps, "evidence": [_evidence(r) for r in results], "map_actions": actions, "duration_ms": duration}


def _chat_llm(messages: List[Dict[str, str]], ctx: Dict[str, Any]) -> Tuple[str, List[Dict[str, Any]]]:
    rt = get_runtime()
    system = SYSTEM_PROMPT.format(city=rt.city["name"], study_area=rt.city["study_area_name"], selection=_selection_text(ctx))
    tools = [{"name": t.name, "description": t.description, "parameters": t.parameters} for t in TOOLS.values()]
    provider = llm.provider()
    convo: List[Dict[str, Any]] = [{"role": m["role"], "content": m["content"]} for m in messages[-8:] if m["role"] in ("user", "assistant")]
    results: List[Dict[str, Any]] = []
    from ..config import get_settings
    for _ in range(get_settings().llm_max_tool_rounds):
        turn = llm.anthropic_turn if provider == "anthropic" else llm.openai_turn
        text, calls, assistant_msg = turn(system, convo, tools)
        if not calls:
            return text, results
        convo.append(assistant_msg)
        batch = []
        for c in calls:
            res = run_tool(c["name"], c["args"], ctx)
            results.append(res)
            payload = {"status": res["status"], "summary": res.get("summary"), "error": res.get("error"),
                       "data_kind": (res.get("meta") or {}).get("kind"),
                       "limitations": (res.get("meta") or {}).get("limitations", [])[:3]}
            batch.append((c["id"], payload))
        if provider == "anthropic":
            convo.append(llm.anthropic_tool_results(batch))
        else:
            convo.extend(llm.openai_tool_results(batch))
    return "I reached the tool-call limit before finishing. The evidence panel shows the analyses that ran.", results


def status() -> Dict[str, Any]:
    p = llm.provider()
    return {"mode": "llm" if p else "rules", "provider": p, "model": llm.model_name(),
            "tools": [{"name": t.name, "description": t.description} for t in TOOLS.values()],
            "note": None if p else "No LLM API key configured. ATLAS AI runs in transparent rule-based mode: it routes "
                                   "questions to the same analytical tools and composes answers from their outputs.",
            "facility_types": FACILITY_TYPES}
