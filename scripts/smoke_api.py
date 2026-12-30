"""Smoke-test every API route against the built Patna data (run from repo root)."""
import json
import sys
import time
import warnings

warnings.filterwarnings("ignore")
sys.path.insert(0, "backend")
from fastapi.testclient import TestClient  # noqa: E402

from atlas.main import app  # noqa: E402
from atlas.runtime import get_runtime  # noqa: E402

t0 = time.time()
rt = get_runtime()
print(f"runtime loaded in {time.time() - t0:.1f}s")
c = TestClient(app)


def call(method, url, **kw):
    t = time.time()
    r = getattr(c, method)(url, **kw)
    dt = (time.time() - t) * 1000
    size = len(r.content)
    print(f"{r.status_code} {method.upper():6s} {url[:70]:70s} {dt:7.0f} ms {size / 1024:8.1f} KB")
    if r.status_code >= 400:
        print("   ->", r.text[:400])
    return r


call("get", "/api/health")
call("get", "/api/cities/current")
ov = call("get", "/api/overview").json()
print("   buildings", ov["buildings"]["count"], "roads km", ov["roads"]["km"], "facilities", ov["facilities"]["by_type"])
for z, x, y in [(12, 3016, 1745), (14, 12065, 6983), (15, 24131, 13966), (16, 48262, 27933)]:
    call("get", f"/api/tiles/{z}/{x}/{y}.pbf")
call("get", "/api/layers/zones")
call("get", "/api/layers/facilities")
call("get", "/api/search?q=gandhi")
print("   ", [(r["name"], r["kind"]) for r in c.get("/api/search?q=gandhi").json()["results"][:5]])
call("get", "/api/features/at?lon=85.1446&lat=25.6175")
seg = int(rt.roads.sort_values("btw", ascending=False).iloc[3]["segment_id"])
call("get", f"/api/features/road/{seg}")
call("get", "/api/features/building/1000")
call("get", "/api/features/zone/1200")
call("get", "/api/features/facility/5")
w = call("get", "/api/environment/weather")
if w.status_code == 200:
    print("   weather now", w.json()["current"])
a = call("get", "/api/environment/air-quality")
if a.status_code == 200:
    print("   air now naqi", a.json()["current"]["naqi"]["index"], a.json()["current"]["naqi"]["category"])
h = call("get", "/api/environment/rainfall-history?years=30")
if h.status_code == 200:
    print("   wettest", h.json()["wettest_days"][:3])
tr = call("get", "/api/traffic/synthetic?hour=18").json()
print("   traffic share", tr["summary"]["share_of_road_km"], [x["road"] for x in tr["hotspots"][:4]])
call("get", "/api/traffic/profile")
fl = call("get", "/api/analysis/flood").json()
print("   flood areas", [(x["area"], x["population_in_high_or_very_high"]) for x in fl["area_ranking"][:5]])
for t in ["hospital", "school", "fire_station", "police", "clinic"]:
    r = call("get", f"/api/analysis/access?facility_type={t}").json()
    print("   ", t, r.get("share_covered"), r.get("facilities"))
call("get", "/api/analysis/nearest?lon=85.14&lat=25.61&facility_type=hospital")
call("get", "/api/analysis/optimal-sites?facility_type=hospital&count=3")
call("get", "/api/analysis/compare?a=Mithapur&b=Rajendra%20Nagar")
call("get", "/api/analysis/flood/presets")
cl = call("post", "/api/simulations/road-closure", json={"segment_ids": [seg]}).json()
print("   closure", cl.get("closed"), cl.get("detour"), cl.get("trip_sample"), {k: v for k, v in cl.get("hospital_access", {}).items() if k != "zones"})
rf = call("post", "/api/simulations/rainfall", json={"rain_mm_24h": 250}).json()
print("   rainfall", rf["distribution"], rf["preset_comparison"])
pg = call("post", "/api/simulations/population-growth", json={"growth_pct": 20, "selection": {"area_name": "Mithapur"}}).json()
print("   growth", pg["population_baseline"], pg["population_simulated"], pg["by_facility_type"][0])
nf = call("post", "/api/simulations/new-facility", json={"facility_type": "hospital", "lon": 85.17, "lat": 25.59}).json()
print("   new facility", nf.get("population_newly_covered"), nf.get("baseline"), nf.get("simulated"))
sv = call("post", "/api/scenarios", json={"type": "rainfall", "name": "smoke", "params": {"rain_mm_24h": 250}, "summary": {}}).json()
call("get", "/api/scenarios")
call("delete", f"/api/scenarios/{sv['id']}")
tm = call("get", "/api/time-machine?target_year=2035").json()
print("   time machine", tm["totals"], tm["projection"])
call("get", "/api/alerts")
call("get", "/api/sources")
call("post", "/api/reports")
for q in ["Which areas of Patna should receive greater attention during extreme rainfall?",
          "Show me areas with poor air quality", "Which hospitals are closest to Gandhi Maidan?",
          "Compare Mithapur and Rajendra Nagar", "Where should a new hospital be built?",
          "Based on this analysis, what infrastructure improvements should the city prioritise?"]:
    r = call("post", "/api/ai/chat", json={"messages": [{"role": "user", "content": q}], "context": {}}).json()
    print("   Q:", q, "| mode", r["mode"], "| tools", [s["tool"] + ":" + s["status"] for s in r["steps"]])
    print("   A:", r["answer"][:600].replace("\n", " / "))
r = call("post", "/api/ai/chat", json={"messages": [{"role": "user", "content": "What happens if this road is closed?"}],
                                       "context": {"selection": {"kind": "road", "segment_id": seg}}}).json()
print("   A:", r["answer"][:500].replace("\n", " / "))
print(json.dumps(c.get("/api/ai/status").json())[:300])
