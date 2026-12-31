"""Unit tests for the analytical building blocks (no city data needed)."""
import math

import numpy as np
import pytest
from shapely.geometry import box

from atlas.services import environment as env
from atlas.services.flood import POND_CLASSES, _pond_class, runoff_mm
from pipeline.derive import _hex_grid, _ramp


class TestRunoff:
    def test_textbook_value(self):
        # P = 100 mm, CN = 80 -> S = 63.5, Ia = 12.7, Q = 87.3^2 / 150.8 = 50.54 mm
        q = runoff_mm(100.0, np.array([0.0]), cn_pervious=80.0)[0]
        assert q == pytest.approx(50.54, abs=0.05)

    def test_no_runoff_below_initial_abstraction(self):
        assert runoff_mm(5.0, np.array([0.0]), cn_pervious=80.0)[0] == 0.0

    def test_monotonic_in_rain_and_imperviousness(self):
        imp = np.array([0.0, 0.3, 0.9])
        low, high = runoff_mm(60.0, imp), runoff_mm(200.0, imp)
        assert np.all(high > low)
        assert np.all(np.diff(low) > 0), "more impervious surface must give more runoff"

    def test_runoff_never_exceeds_rain(self):
        assert np.all(runoff_mm(300.0, np.linspace(0, 1, 11)) <= 300.0)

    def test_pond_classes_cover_range(self):
        cls = _pond_class(np.array([0.0, 4.9, 5.0, 30.0, 80.0, 150.0, 999.0]))
        assert list(cls) == ["none", "none", "low", "moderate", "high", "severe", "severe"]
        assert [label for _, label in POND_CLASSES] == ["none", "low", "moderate", "high", "severe"]


class TestNAQI:
    @pytest.mark.parametrize("conc,expected", [(0, 0), (30, 50), (45, 75), (60, 100), (90, 200), (250, 400), (900, 500)])
    def test_pm25_breakpoints(self, conc, expected):
        assert env._naqi_sub_index("pm2_5", conc) == expected

    @pytest.mark.parametrize("conc,expected", [(50, 50), (100, 100), (250, 200), (350, 300)])
    def test_pm10_breakpoints(self, conc, expected):
        assert env._naqi_sub_index("pm10", conc) == expected

    def test_categories(self):
        assert [env.naqi_category(v) for v in (40, 90, 150, 250, 350, 450)] == \
            ["Good", "Satisfactory", "Moderate", "Poor", "Very Poor", "Severe"]

    def test_needs_three_pollutants_including_pm(self):
        hourly = {"pm2_5": [100.0] * 24, "pm10": [120.0] * 24, "nitrogen_dioxide": [30.0] * 24}
        res = env.compute_naqi(hourly, 23)
        assert res["dominant"] == "pm2_5" and res["index"] == pytest.approx(233, abs=1)
        assert env.compute_naqi({"pm2_5": [100.0] * 24}, 23)["index"] is None

    def test_insufficient_hours_are_ignored(self):
        hourly = {"pm2_5": [None] * 20 + [50.0] * 4, "pm10": [80.0] * 24, "nitrogen_dioxide": [30.0] * 24,
                  "ozone": [40.0] * 24}
        assert env.compute_naqi(hourly, 23)["sub_indices"]["pm2_5"] is None


class TestRainClasses:
    @pytest.mark.parametrize("mm,label", [(0.0, "No rain"), (2.0, "Very light"), (64.4, "Moderate"), (64.5, "Heavy"),
                                          (115.6, "Very heavy"), (204.5, "Extremely heavy")])
    def test_imd_thresholds(self, mm, label):
        assert env.rain_class(mm) == label


class TestGeometryHelpers:
    def test_ramp_both_directions(self):
        assert list(_ramp([-3, -2.5, -0.5, 1.5, 3], -2.5, 1.5)) == [1.0, 1.0, 0.5, 0.0, 0.0]
        assert list(_ramp([0.0, 3.0, 7.5, 12.0], 3.0, 12.0)) == [1.0, 1.0, 0.5, 0.0]

    def test_hex_grid_area_and_tiling(self):
        r = 125.0
        hexes = _hex_grid((0, 0, 5000, 5000), r)
        area = 3 * math.sqrt(3) / 2 * r ** 2
        assert hexes.area.iloc[0] == pytest.approx(area, rel=1e-6)
        inside = hexes[hexes.centroid.within(box(0, 0, 5000, 5000))]
        assert inside.area.sum() == pytest.approx(25e6, rel=0.05), "hexes should tile the square"
        assert inside.union_all().area == pytest.approx(inside.area.sum(), rel=1e-6), "no overlaps"
