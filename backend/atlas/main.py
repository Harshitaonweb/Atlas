"""ATLAS API server.  Run from backend/:  uvicorn atlas.main:app --reload --port 8000"""
from __future__ import annotations

import logging
import threading
import warnings
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import JSONResponse

from . import __version__
from .api import router
from .config import get_settings
from .runtime import get_runtime

warnings.filterwarnings("ignore", message=".*OpenSSL.*")
logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
log = logging.getLogger("atlas")


@asynccontextmanager
async def lifespan(app: FastAPI):
    def warm() -> None:
        try:
            get_runtime()
        except FileNotFoundError as exc:
            log.error("ATLAS data not built yet: %s", exc)
    threading.Thread(target=warm, daemon=True).start()
    yield


app = FastAPI(title="ATLAS API", version=__version__, lifespan=lifespan,
              description="The Intelligence Behind Tomorrow's Cities — urban digital twin API")
app.add_middleware(GZipMiddleware, minimum_size=1024)
app.add_middleware(CORSMiddleware, allow_origins=get_settings().cors_list, allow_methods=["GET", "POST", "DELETE"],
                   allow_headers=["Content-Type"])
app.include_router(router)


@app.exception_handler(Exception)
async def unhandled(request: Request, exc: Exception):
    log.exception("Unhandled error on %s", request.url.path)
    return JSONResponse(status_code=500, content={"detail": "Internal error; see server log."})
