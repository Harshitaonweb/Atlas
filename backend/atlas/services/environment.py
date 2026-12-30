"""Environmental intelligence: weather, air quality and rainfall history (Open-Meteo).

Provider calls are cached in memory and in the ops store. If a provider is unreachable the
last good response is returned with status "stale"; with no cache a ProviderUnavailable is
raised and the API answers 503 without affecting the rest of ATLAS.
"""
from __future__ import annotations

import datetime as dt
import logging
import threading
import time
from typing import Any, Dict, List, Optional, Tuple

import httpx
import numpy as np

from ..config import get_settings
from ..runtime import get_runtime
from ..store import utcnow
from .sources import meta

log = logging.getLogger("atlas.environment")
UA = "ATLAS-urban-digital-twin/0.2 (+https://github.com/Harshitaonweb/Atlas)"
FORECAST_URL = "https://api.open-meteo.com/v1/forecast"
AIR_URL = "https://air-quality-api.open-meteo.com/v1/air-quality"
ARCHIVE_URL = "https://archive-api.open-meteo.com/v1/archive"

WMO = {
    0: "Clear sky", 1: "Mainly clear", 2: "Partly cloudy", 3: "Overcast", 45: "Fog", 48: "Rime fog",
    51: "Light drizzle", 53: "Drizzle", 55: "Dense drizzle", 56: "Freezing drizzle", 57: "Freezing drizzle",
    61: "Light rain", 63: "Rain", 65: "Heavy rain", 66: "Freezing rain", 67: "Freezing rain",
    71: "Light snow", 73: "Snow", 75: "Heavy snow", 77: "Snow grains", 80: "Rain showers",
    81: "Rain showers", 82: "Violent rain showers", 85: "Snow showers", 86: "Snow showers",
    95: "Thunderstorm", 96: "Thunderstorm with hail", 99: "Thunderstorm with hail",
}

# CPCB National Air Quality Index (2014) breakpoints: (conc_lo, conc_hi, index_lo, index_hi).
# The open-ended "Severe" band is capped at index 500.
NAQI_BREAKPOINTS: Dict[str, List[Tuple[float, float, float, float]]] = {
    "pm2_5": [(0, 30, 0, 50), (30, 60, 50, 100), (60, 90, 100, 200), (90, 120, 200, 300), (120, 250, 300, 400), (250, 380, 400, 500)],
    "pm10": [(0, 50, 0, 50), (50, 100, 50, 100), (100, 250, 100, 200), (250, 350, 200, 300), (350, 430, 300, 400), (430, 510, 400, 500)],
    "nitrogen_dioxide": [(0, 40, 0, 50), (40, 80, 50, 100), (80, 180, 100, 200), (180, 280, 200, 300), (280, 400, 300, 400), (400, 520, 400, 500)],
    "ozone": [(0, 50, 0, 50), (50, 100, 50, 100), (100, 168, 100, 200), (168, 208, 200, 300), (208, 748, 300, 400), (748, 1000, 400, 500)],
    "sulphur_dioxide": [(0, 40, 0, 50), (40, 80, 50, 100), (80, 380, 100, 200), (380, 800, 200, 300), (800, 1600, 300, 400), (1600, 2100, 400, 500)],
    "carbon_monoxide_mg": [(0, 1.0, 0, 50), (1.0, 2.0, 50, 100), (2.0, 10, 100, 200), (10, 17, 200, 300), (17, 34, 300, 400), (34, 46, 400, 500)],
}
NAQI_AVERAGING_H = {"pm2_5": 24, "pm10": 24, "nitrogen_dioxide": 24, "sulphur_dioxide": 24, "ozone": 8,
                    "carbon_monoxide_mg": 8}
NAQI_CATEGORIES = [(50, "Good"), (100, "Satisfactory"), (200, "Moderate"), (300, "Poor"), (400, "Very Poor"),
                   (500, "Severe")]
IMD_RAIN_CLASSES = [(0.1, "No rain"), (2.5, "Very light"), (15.6, "Light"), (64.5, "Moderate"), (115.6, "Heavy"),
                    (204.5, "Very heavy"), (1e9, "Extremely heavy")]


class ProviderUnavailable(RuntimeError):
    pass


_mem: Dict[str, Tuple[float, Dict[str, Any], str]] = {}
_lock = threading.Lock()


def _fetch(key: str, url: str, params: Dict[str, Any], ttl_s: int) -> Tuple[Dict[str, Any], Dict[str, Any]]:
    settings = get_settings()
    now = time.time()
    with _lock:
        hit = _mem.get(key)
    if hit and now - hit[0] < ttl_s:
        return hit[1], {"status": "fresh", "fetched_at": hit[2]}
    rt = get_runtime()
    try:
        resp = httpx.get(url, params=params, timeout=settings.http_timeout_s, headers={"User-Agent": UA})
        resp.raise_for_status()
        payload = resp.json()
        fetched = utcnow()
        with _lock:
            _mem[key] = (now, payload, fetched)
        rt.ops.cache_put(key, payload)
        return payload, {"status": "fresh", "fetched_at": fetched}
    except Exception as exc:  # network, HTTP or JSON errors
        log.warning("Provider call failed for %s: %s", key, exc)
        if hit:
            return hit[1], {"status": "stale", "fetched_at": hit[2], "error": str(exc)[:200]}
        cached = rt.ops.cache_get(key)
        if cached:
            return cached["payload"], {"status": "stale", "fetched_at": cached["fetched_at"], "error": str(exc)[:200]}
        raise ProviderUnavailable(f"{key}: {exc}") from exc


def _center() -> Tuple[float, float]:
    lon, lat = get_runtime().city["center"]
    return lat, lon


def rain_class(mm: float) -> str:
    for limit, label in IMD_RAIN_CLASSES:
        if mm < limit:
            return label
    return "Extremely heavy"


def weather() -> Dict[str, Any]:
    lat, lon = _center()
    params = {
        "latitude": lat, "longitude": lon, "timezone": get_runtime().city["timezone"],
        "current": "temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,rain,weather_code,"
                   "cloud_cover,pressure_msl,wind_speed_10m,wind_direction_10m,is_day",
        "hourly": "temperature_2m,relative_humidity_2m,precipitation,precipitation_probability,weather_code,wind_speed_10m",
        "daily": "precipitation_sum,temperature_2m_max,temperature_2m_min,precipitation_probability_max,weather_code",
        "past_days": 7, "forecast_days": 7,
    }
    data, status = _fetch("open_meteo_weather", FORECAST_URL, params, get_settings().environment_cache_s)
    cur = data.get("current", {})
    current = {
        "time": cur.get("time"), "temperature_c": cur.get("temperature_2m"),
        "apparent_c": cur.get("apparent_temperature"), "humidity_pct": cur.get("relative_humidity_2m"),
        "precip_mm": cur.get("precipitation"), "rain_mm": cur.get("rain"), "cloud_pct": cur.get("cloud_cover"),
        "pressure_hpa": cur.get("pressure_msl"), "wind_kph": cur.get("wind_speed_10m"),
        "wind_dir_deg": cur.get("wind_direction_10m"), "is_day": bool(cur.get("is_day", 1)),
        "weather_code": cur.get("weather_code"), "conditions": WMO.get(cur.get("weather_code"), "Unknown"),
    }
    hourly = data.get("hourly", {})
    daily = data.get("daily", {})
    today = dt.date.fromisoformat(cur["time"][:10]) if cur.get("time") else dt.date.today()
    days = [
        {"date": d, "precip_sum_mm": p, "tmax_c": hi, "tmin_c": lo, "precip_prob_max_pct": pp,
         "conditions": WMO.get(code, "Unknown"), "rain_class": rain_class(p or 0.0),
         "is_forecast": dt.date.fromisoformat(d) >= today}
        for d, p, hi, lo, pp, code in zip(daily.get("time", []), daily.get("precipitation_sum", []),
                                          daily.get("temperature_2m_max", []), daily.get("temperature_2m_min", []),
                                          daily.get("precipitation_probability_max", []), daily.get("weather_code", []))
    ]
    rt = get_runtime()
    rt.ops.record_observation(rt.city_id, "open_meteo", "weather_current", current["time"], current)
    return {
        "current": current,
        "hourly": {"time": hourly.get("time", []), "temperature_c": hourly.get("temperature_2m", []),
                   "humidity_pct": hourly.get("relative_humidity_2m", []), "precip_mm": hourly.get("precipitation", []),
                   "precip_prob_pct": hourly.get("precipitation_probability", []),
                   "wind_kph": hourly.get("wind_speed_10m", [])},
        "daily": days,
        "location": {"lat": data.get("latitude"), "lon": data.get("longitude"), "elevation_m": data.get("elevation")},
        "provider_status": status,
        "meta": meta("modelled", ["open_meteo_weather"],
                     assumptions=["City-centre point used for the whole study area."],
                     limitations=["Values for past hours and the current hour are model analyses, not station "
                                  "observations; future hours are forecasts."],
                     update_frequency="hourly", timezone=rt.city["timezone"]),
    }


def _naqi_sub_index(pollutant: str, conc: Optional[float]) -> Optional[float]:
    if conc is None or np.isnan(conc):
        return None
    for lo, hi, ilo, ihi in NAQI_BREAKPOINTS[pollutant]:
        if conc <= hi:
            return round(ilo + (ihi - ilo) * (conc - lo) / (hi - lo), 0)
    return 500.0


def naqi_category(index: Optional[float]) -> Optional[str]:
    if index is None:
        return None
    for limit, label in NAQI_CATEGORIES:
        if index <= limit:
            return label
    return "Severe"


def compute_naqi(hourly: Dict[str, List[Optional[float]]], end_index: int) -> Dict[str, Any]:
    """CPCB NAQI from hourly concentrations ending at `end_index` (inclusive)."""
    subs: Dict[str, Optional[float]] = {}
    avgs: Dict[str, Optional[float]] = {}
    for pol, hours in NAQI_AVERAGING_H.items():
        src = "carbon_monoxide" if pol == "carbon_monoxide_mg" else pol
        series = hourly.get(src) or []
        window = [v for v in series[max(0, end_index - hours + 1): end_index + 1] if v is not None]
        if len(window) < max(1, int(hours * 0.75)):
            avgs[pol] = None
            subs[pol] = None
            continue
        avg = float(np.mean(window)) / (1000.0 if pol == "carbon_monoxide_mg" else 1.0)
        avgs[pol] = round(avg, 2)
        subs[pol] = _naqi_sub_index(pol, avg)
    valid = {k: v for k, v in subs.items() if v is not None}
    has_pm = any(k in valid for k in ("pm2_5", "pm10"))
    if len(valid) < 3 or not has_pm:
        return {"index": None, "category": None, "dominant": None, "sub_indices": subs, "averages": avgs}
    dominant = max(valid, key=valid.get)
    return {"index": valid[dominant], "category": naqi_category(valid[dominant]), "dominant": dominant,
            "sub_indices": subs, "averages": avgs}


def air_quality() -> Dict[str, Any]:
    lat, lon = _center()
    pollutants = "pm2_5,pm10,nitrogen_dioxide,ozone,sulphur_dioxide,carbon_monoxide"
    params = {"latitude": lat, "longitude": lon, "timezone": get_runtime().city["timezone"],
              "current": pollutants + ",us_aqi,european_aqi", "hourly": pollutants,
              "past_days": 7, "forecast_days": 4}
    data, status = _fetch("open_meteo_air", AIR_URL, params, get_settings().environment_cache_s)
    hourly = data.get("hourly", {})
    times = hourly.get("time", [])
    cur = data.get("current", {})
    now_key = (cur.get("time") or "")[:13]
    idx = max([i for i, t in enumerate(times) if t[:13] <= now_key] or [len(times) - 1])
    naqi_now = compute_naqi(hourly, idx)
    # daily NAQI series (value at 23:00 local of each day, i.e. 24 h means)
    daily = []
    for i, t in enumerate(times):
        if t.endswith("T23:00"):
            n = compute_naqi(hourly, i)
            daily.append({"date": t[:10], "naqi": n["index"], "category": n["category"], "dominant": n["dominant"],
                          "pm2_5_24h": n["averages"].get("pm2_5"), "pm10_24h": n["averages"].get("pm10"),
                          "is_forecast": t[:13] > now_key})
    current = {
        "time": cur.get("time"), "pm2_5": cur.get("pm2_5"), "pm10": cur.get("pm10"),
        "nitrogen_dioxide": cur.get("nitrogen_dioxide"), "ozone": cur.get("ozone"),
        "sulphur_dioxide": cur.get("sulphur_dioxide"), "carbon_monoxide": cur.get("carbon_monoxide"),
        "us_aqi": cur.get("us_aqi"), "european_aqi": cur.get("european_aqi"), "naqi": naqi_now,
    }
    rt = get_runtime()
    rt.ops.record_observation(rt.city_id, "open_meteo_cams", "air_current", current["time"], current)
    return {
        "current": current,
        "hourly": {"time": times, **{k: hourly.get(k, []) for k in pollutants.split(",")}},
        "daily": daily,
        "units": {"concentration": "µg/m³", "naqi": "CPCB National AQI (0-500)"},
        "provider_status": status,
        "meta": meta("modelled", ["open_meteo_air"],
                     assumptions=["NAQI computed by ATLAS with CPCB (2014) breakpoints from modelled hourly "
                                  "concentrations (24-h means for PM, NO2, SO2; 8-h for O3, CO)."],
                     limitations=["CAMS global resolution (~45 km) means one value for the whole city.",
                                  "Official NAQI is published by CPCB from monitoring stations; this is an estimate."],
                     update_frequency="hourly"),
    }


def rainfall_history(years: int = 30) -> Dict[str, Any]:
    lat, lon = _center()
    end = dt.date.today() - dt.timedelta(days=7)
    start = dt.date(end.year - years, 1, 1)
    params = {"latitude": lat, "longitude": lon, "timezone": get_runtime().city["timezone"],
              "start_date": start.isoformat(), "end_date": end.isoformat(), "daily": "precipitation_sum"}
    data, status = _fetch(f"open_meteo_archive_{years}", ARCHIVE_URL, params, 24 * 3600)
    dates = data.get("daily", {}).get("time", [])
    vals = [v if v is not None else 0.0 for v in data.get("daily", {}).get("precipitation_sum", [])]
    by_year: Dict[int, Dict[str, float]] = {}
    for d, v in zip(dates, vals):
        y, m = int(d[:4]), int(d[5:7])
        rec = by_year.setdefault(y, {"year": y, "total_mm": 0.0, "monsoon_mm": 0.0, "heavy_days": 0, "max_day_mm": 0.0})
        rec["total_mm"] += v
        if 6 <= m <= 9:
            rec["monsoon_mm"] += v
        if v >= 64.5:
            rec["heavy_days"] += 1
        rec["max_day_mm"] = max(rec["max_day_mm"], v)
    annual = [{k: (round(v, 1) if isinstance(v, float) else v) for k, v in r.items()} for r in by_year.values()]
    top = sorted(zip(dates, vals), key=lambda x: x[1], reverse=True)[:12]
    last_365 = [{"date": d, "mm": round(v, 1)} for d, v in list(zip(dates, vals))[-365:]]
    return {
        "annual": annual,
        "wettest_days": [{"date": d, "mm": round(v, 1), "rain_class": rain_class(v)} for d, v in top],
        "last_365_days": last_365,
        "period": {"start": start.isoformat(), "end": end.isoformat()},
        "provider_status": status,
        "meta": meta("modelled", ["open_meteo_archive"],
                     assumptions=["Heavy-rain days use the IMD threshold of 64.5 mm in 24 h."],
                     limitations=["ERA5 reanalysis (~25 km) underestimates local extremes; this is rainfall "
                                  "history, not a record of floods or waterlogging."]),
    }


def max_forecast_rain() -> Optional[Dict[str, Any]]:
    """Largest forecast daily rainfall in the coming week (used as the 'baseline' rainfall)."""
    try:
        w = weather()
    except ProviderUnavailable:
        return None
    future = [d for d in w["daily"] if d["is_forecast"] and d["precip_sum_mm"] is not None]
    if not future:
        return None
    top = max(future, key=lambda d: d["precip_sum_mm"])
    return {"date": top["date"], "mm": top["precip_sum_mm"], "rain_class": top["rain_class"],
            "fetched_at": w["provider_status"]["fetched_at"]}
