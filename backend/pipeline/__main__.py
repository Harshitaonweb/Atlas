"""CLI: python -m pipeline --city patna --steps overture,rasters,osm,derive,load"""
from __future__ import annotations

import argparse
import logging
import time
import warnings

STEPS = ["overture", "dem", "worldpop", "osm", "places", "heights", "derive", "load"]


def main() -> None:
    parser = argparse.ArgumentParser(description="ATLAS data pipeline")
    parser.add_argument("--city", default="patna")
    parser.add_argument("--steps", default="all", help=f"comma list of {STEPS} or 'all'")
    args = parser.parse_args()
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
    warnings.filterwarnings("ignore", message=".*OpenSSL.*")
    steps = STEPS if args.steps == "all" else [s.strip() for s in args.steps.split(",")]

    for step in steps:
        started = time.time()
        logging.info("=== step %s ===", step)
        if step == "overture":
            from .overture import fetch_buildings
            fetch_buildings(args.city)
        elif step == "dem":
            from .rasters import fetch_dem
            fetch_dem(args.city)
        elif step == "worldpop":
            from .rasters import fetch_worldpop
            fetch_worldpop(args.city)
        elif step == "osm":
            from .osm import fetch_osm
            fetch_osm(args.city)
        elif step == "places":
            from .places import fetch_places
            fetch_places(args.city)
        elif step == "heights":
            from .heights import fetch_heights
            fetch_heights(args.city)
        elif step == "derive":
            from .derive import derive_all
            derive_all(args.city)
        elif step == "load":
            from .load import build_database
            build_database(args.city)
        else:
            raise SystemExit(f"unknown step {step}")
        logging.info("=== step %s done in %.0fs ===", step, time.time() - started)


if __name__ == "__main__":
    main()
