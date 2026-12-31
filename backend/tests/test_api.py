"""Integration tests against the built Patna database (skipped if the pipeline has not run)."""
import mapbox_vector_tile
import pytest

from atlas.ai.orchestrator import plan_rules
from conftest import requires_data

pytestmark = requires_data


def test_health_and_overview(client):
    assert client.get("/api/health").json()["status"] == "ok"
    ov = client.get("/api/overview").json()
    assert ov["buildings"]["count"] > 100_000
    assert ov["roads"]["km"] > 500
    assert ov["monitoring"]["ground_stations_connected"] == 0, "no sensors are connected; must not claim any"


def test_vector_tile_has_city_layers(client):
    r = client.get("/api/tiles/15/24134/13970.pbf")  # Gandhi Maidan area
    assert r.status_code == 200 and r.headers["content-type"] == "application/x-protobuf"
    tile = mapbox_vector_tile.decode(r.content)
    assert {"buildings", "roads"} <= set(tile)
    b = tile["buildings"]["features"][0]
    assert b["id"] is not None
    assert b["properties"]["hsrc"] in {"assumed_default", "tagged_height", "tagged_floors", "open_buildings_25d"}


def test_tile_outside_city_is_empty(client):
    assert client.get("/api/tiles/15/0/0.pbf").status_code == 204
    assert client.get("/api/tiles/3/99/0.pbf").status_code == 400


def test_zones_geojson(client):
    fc = client.get("/api/layers/zones").json()
    assert fc["type"] == "FeatureCollection" and len(fc["features"]) > 1000
    props = fc["features"][0]["properties"]
    assert {"zone_id", "flood_class", "population", "pluvial_index", "fluvial_index"} <= set(props)


def test_search(client):
    res = client.get("/api/search", params={"q": "gandhi maidan"}).json()["results"]
    assert res and any("Gandhi Maidan" in r["name"] for r in res)
    coords = client.get("/api/search", params={"q": "25.61, 85.14"}).json()["results"][0]
    assert coords["kind"] == "coordinates" and coords["lat"] == pytest.approx(25.61)


def test_flood_summary_is_labelled_relative(client):
    d = client.get("/api/analysis/flood").json()
    assert d["meta"]["kind"] == "estimated"
    assert "not a flood forecast" in d["meta"]["label"]
    shares = {x["class"]: x["zones"] for x in d["distribution"]}
    assert shares["very_high"] < shares["low"], "percentile classes: very high is the top decile"


def test_traffic_is_synthetic(client):
    d = client.get("/api/traffic/synthetic", params={"hour": 9}).json()
    assert d["meta"]["kind"] == "synthetic"
    assert len(d["segments"]["id"]) == len(d["segments"]["level"]) > 10_000
    night = client.get("/api/traffic/synthetic", params={"hour": 3}).json()["summary"]["share_of_road_km"]
    peak = d["summary"]["share_of_road_km"]
    assert night["low"] > peak["low"], "model must be quieter at night than at the morning peak"


def test_rainfall_scenarios_are_monotonic(client):
    exp = []
    for mm in (50, 115, 250):
        d = client.post("/api/simulations/rainfall", json={"rain_mm_24h": mm}).json()
        assert d["meta"]["kind"] == "hypothetical"
        exp.append(d["exposure_high_or_severe"]["population"])
    assert exp[0] <= exp[1] <= exp[2]
    more_drainage = client.post("/api/simulations/rainfall", json={"rain_mm_24h": 115, "drainage_mm_24h": 120}).json()
    assert more_drainage["exposure_high_or_severe"]["population"] <= exp[1]


def test_road_closure_never_shortens_trips(client):
    seg = client.get("/api/traffic/synthetic", params={"hour": 18}).json()["hotspots"][0]["segment_ids"][0]
    d = client.post("/api/simulations/road-closure", json={"segment_ids": [seg]}).json()
    det = d["detour"]
    assert det["detour_time_s"] is None or det["detour_time_s"] >= det["baseline_time_s"]
    assert d["trip_sample"]["mean_extra_s"] >= 0
    assert "not a traffic-flow prediction" in " ".join(d["meta"]["limitations"])
    assert client.post("/api/simulations/road-closure", json={"segment_ids": [-5]}).status_code == 400


def test_new_facility_never_worsens_access(client):
    d = client.post("/api/simulations/new-facility", json={"facility_type": "fire_station", "lon": 85.16, "lat": 25.6}).json()
    assert d["simulated"]["population_covered"] >= d["baseline"]["population_covered"]
    assert d["simulated"]["mean_access_popw"] <= d["baseline"]["mean_access_popw"]
    outside = client.post("/api/simulations/new-facility", json={"facility_type": "hospital", "lon": 80.0, "lat": 20.0})
    assert outside.status_code == 400


def test_population_growth_scales_selection(client):
    d = client.post("/api/simulations/population-growth", json={"growth_pct": 20, "selection": {"area_name": "Mithapur"}}).json()
    assert d["population_simulated"] == pytest.approx(d["population_baseline"] * 1.2, rel=0.01)


def test_scenario_crud(client):
    s = client.post("/api/scenarios", json={"type": "rainfall", "name": "pytest", "params": {"rain_mm_24h": 50}}).json()
    assert any(x["id"] == s["id"] for x in client.get("/api/scenarios").json()["scenarios"])
    assert client.delete(f"/api/scenarios/{s['id']}").status_code == 200
    assert client.get(f"/api/scenarios/{s['id']}").status_code == 404


def test_time_machine_labels_future_as_hypothetical(client):
    d = client.get("/api/time-machine", params={"target_year": 2040}).json()
    kinds = {t["year"]: t["kind"] for t in d["totals"]}
    assert kinds[2020] == "estimated" and kinds[2040] == "hypothetical"


@pytest.mark.parametrize("question,tool", [
    ("Which parts of Patna are most vulnerable to flooding?", "flood_vulnerability"),
    ("Show me areas with poor air quality", "environmental_analysis"),
    ("Which hospitals are closest to Gandhi Maidan?", "infrastructure_lookup"),
    ("What happens if this road is closed?", "scenario_simulation"),
    ("Compare Mithapur and Rajendra Nagar", "accessibility_analysis"),
    ("Where should a new hospital be constructed?", "accessibility_analysis"),
    ("What infrastructure improvements should the city prioritise?", "generate_report"),
    ("How bad is traffic at 6 pm?", "traffic_analysis"),
])
def test_rule_router_intents(question, tool):
    assert plan_rules(question, {})[0][0] == tool


def test_ai_answers_only_from_tools(client):
    r = client.post("/api/ai/chat", json={"messages": [{"role": "user", "content": "Which hospitals are closest to Gandhi Maidan?"}]}).json()
    assert r["steps"] and all(s["status"] == "ok" for s in r["steps"])
    nearest = r["evidence"][0]["summary"]["nearest"]
    assert nearest and nearest[0]["name"] in r["answer"], "answer must cite the tool's top result"
    assert any(a["type"] == "markers" for a in r["map_actions"])
