"""Data-source registry and the result metadata envelope used by every analytical output.

`kind` tells the UI how to label a value:
  observed      measured by an instrument and reported by a provider
  modelled      produced by a numerical model for the current time (e.g. CAMS, weather models)
  forecast      model output for a future time
  reference     static geographic data (OSM, Overture, DEM)
  estimated     derived by ATLAS from reference data with documented assumptions
  synthetic     demonstration data with no observational basis
  hypothetical  output of a user-defined what-if scenario
"""
from __future__ import annotations

from typing import Any, Dict, Iterable, List

from ..store import utcnow

SOURCES: Dict[str, Dict[str, Any]] = {
    "openstreetmap": {
        "name": "OpenStreetMap", "provider": "OpenStreetMap contributors (via Overpass API / OSMnx)",
        "url": "https://www.openstreetmap.org/copyright", "license": "ODbL 1.0", "kind": "reference",
        "update_frequency": "Snapshot at pipeline run (source edited continuously)",
        "coverage": "Global; Patna roads well mapped, facilities and drains incomplete",
        "limitations": "Volunteered data; completeness varies. Only 5.5k of 174k footprints in the study area come from OSM.",
        "attribution": "© OpenStreetMap contributors",
    },
    "overture_buildings": {
        "name": "Overture Maps buildings", "provider": "Overture Maps Foundation",
        "url": "https://docs.overturemaps.org/", "license": "ODbL 1.0 / CDLA-Permissive-2.0", "kind": "reference",
        "update_frequency": "Monthly releases (snapshot 2026-12-16.0)",
        "coverage": "Global; conflates OSM, Google Open Buildings and Microsoft ML footprints",
        "limitations": "ML footprints can merge or miss structures. Heights are almost never recorded.",
        "attribution": "© Overture Maps Foundation, © OpenStreetMap contributors, Google Open Buildings, Microsoft",
    },
    "open_buildings_25d": {
        "name": "Google Open Buildings 2.5D Temporal", "provider": "Google Research",
        "url": "https://sites.research.google/gr/open-buildings/temporal/", "license": "CC BY 4.0 or ODbL v1.0",
        "kind": "estimated", "update_frequency": "Annual layers 2016-2023 (2023 used)",
        "coverage": "Global South incl. India, ~4 m effective resolution",
        "limitations": "Heights are model estimates from 10 m Sentinel-2 imagery; small or tall buildings can be off by several metres.",
        "attribution": "Google Open Buildings 2.5D Temporal (CC BY 4.0)",
    },
    "overture_places": {
        "name": "Overture Maps places", "provider": "Overture Maps Foundation",
        "url": "https://docs.overturemaps.org/", "license": "CDLA-Permissive-2.0", "kind": "reference",
        "update_frequency": "Monthly releases", "coverage": "Global POIs (Meta, Microsoft and others)",
        "limitations": "Commercial POI listings: some are duplicates, closed or mis-categorised. Filtered to confidence >= 0.75.",
        "attribution": "© Overture Maps Foundation",
    },
    "copernicus_dem": {
        "name": "Copernicus DEM GLO-30", "provider": "ESA / Airbus (AWS Open Data)",
        "url": "https://registry.opendata.aws/copernicus-dem/", "license": "Copernicus DEM licence", "kind": "reference",
        "update_frequency": "Static (2011-2015 acquisitions)", "coverage": "Global, 30 m",
        "limitations": "Surface model (includes buildings/trees); vertical accuracy ~2-4 m, close to Patna's local relief.",
        "attribution": "© DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018, Copernicus",
    },
    "worldpop": {
        "name": "WorldPop population (1 km)", "provider": "WorldPop, University of Southampton",
        "url": "https://www.worldpop.org/", "license": "CC BY 4.0", "kind": "estimated",
        "update_frequency": "Annual 2000-2020 (no later years in this product)", "coverage": "Global, 1 km",
        "limitations": "Modelled from the 2011 census and covariates; 2020 is the latest year. ATLAS disaggregates it to buildings.",
        "attribution": "WorldPop (www.worldpop.org)",
    },
    "geonames": {
        "name": "GeoNames", "provider": "GeoNames", "url": "https://www.geonames.org/", "license": "CC BY 4.0",
        "kind": "reference", "update_frequency": "Daily dumps (snapshot)", "coverage": "Global place names",
        "limitations": "Locality points only; ATLAS assigns each zone to the nearest point, so area extents are approximate.",
        "attribution": "GeoNames (geonames.org)",
    },
    "open_meteo_weather": {
        "name": "Open-Meteo Forecast API", "provider": "Open-Meteo.com", "url": "https://open-meteo.com/",
        "license": "CC BY 4.0 data; free API for non-commercial use", "kind": "modelled",
        "update_frequency": "Hourly model runs; ATLAS caches 15 min", "coverage": "Global, ~1-11 km model grids",
        "limitations": "Current values are model analyses, not station observations. Commercial use requires a paid plan.",
        "attribution": "Weather data by Open-Meteo.com",
    },
    "open_meteo_air": {
        "name": "Open-Meteo Air Quality API (CAMS)", "provider": "Open-Meteo.com / Copernicus CAMS",
        "url": "https://open-meteo.com/en/docs/air-quality-api", "license": "CC BY 4.0", "kind": "modelled",
        "update_frequency": "Hourly; CAMS global runs twice daily", "coverage": "Global, ~45 km (CAMS global)",
        "limitations": "One model grid cell covers all of Patna, so values cannot show within-city hotspots. Not CPCB station data.",
        "attribution": "Air quality data by Open-Meteo.com, CAMS",
    },
    "open_meteo_archive": {
        "name": "Open-Meteo Historical Weather (ERA5)", "provider": "Open-Meteo.com / ECMWF ERA5",
        "url": "https://open-meteo.com/en/docs/historical-weather-api", "license": "CC BY 4.0", "kind": "modelled",
        "update_frequency": "Daily, ~5 day delay", "coverage": "Global, ~25 km reanalysis since 1940",
        "limitations": "Reanalysis smooths local extremes; station rainfall is usually higher during intense events.",
        "attribution": "Open-Meteo.com, ERA5 (Copernicus Climate Change Service)",
    },
    "openfreemap": {
        "name": "OpenFreeMap basemap tiles", "provider": "OpenFreeMap", "url": "https://openfreemap.org/",
        "license": "OpenMapTiles schema, OSM data (ODbL)", "kind": "reference",
        "update_frequency": "Weekly planet builds", "coverage": "Global vector basemap",
        "limitations": "Context basemap only; ATLAS analysis never reads it.",
        "attribution": "OpenFreeMap © OpenMapTiles Data from OpenStreetMap",
    },
    "atlas_traffic_synthetic": {
        "name": "ATLAS synthetic traffic model", "provider": "ATLAS (demonstration)", "url": "",
        "license": "n/a", "kind": "synthetic", "update_frequency": "Computed on request",
        "coverage": "Study-area road network",
        "limitations": "No traffic observations are connected. Congestion comes from an assumed time-of-day profile, "
                       "road class and network centrality. Use it to demonstrate the workflow, not to report conditions.",
        "attribution": "",
    },
}


def meta(kind: str, sources: Iterable[str], assumptions: Iterable[str] = (),
         limitations: Iterable[str] = (), **extra: Any) -> Dict[str, Any]:
    keys: List[str] = list(dict.fromkeys(sources))
    return {
        "kind": kind,
        "generated_at": utcnow(),
        "sources": [{"key": k, "name": SOURCES.get(k, {}).get("name", k),
                     "attribution": SOURCES.get(k, {}).get("attribution", "")} for k in keys],
        "assumptions": list(assumptions),
        "limitations": list(limitations),
        **extra,
    }
