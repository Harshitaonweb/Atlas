"""Shared helpers for pipeline steps: paths, city config and a provenance manifest."""
from __future__ import annotations

import datetime as dt
import hashlib
import json
import logging
from pathlib import Path
from typing import Any, Dict

import httpx

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "data"
CONFIG = ROOT / "config" / "cities"
USER_AGENT = "ATLAS-urban-digital-twin/0.1 (+https://github.com/Harshitaonweb/Atlas)"

log = logging.getLogger("pipeline")


def load_city(city_id: str) -> Dict[str, Any]:
    with open(CONFIG / f"{city_id}.json", encoding="utf-8") as fh:
        return json.load(fh)


def raw_dir(city_id: str) -> Path:
    path = DATA / "raw" / city_id
    path.mkdir(parents=True, exist_ok=True)
    return path


def processed_dir(city_id: str) -> Path:
    path = DATA / "processed" / city_id
    path.mkdir(parents=True, exist_ok=True)
    return path


def cache_dir() -> Path:
    path = DATA / "cache"
    path.mkdir(parents=True, exist_ok=True)
    return path


def now_iso() -> str:
    return dt.datetime.now(dt.timezone.utc).replace(microsecond=0).isoformat()


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with open(path, "rb") as fh:
        for chunk in iter(lambda: fh.read(1 << 20), b""):
            digest.update(chunk)
    return digest.hexdigest()


def record_source(city_id: str, key: str, **meta: Any) -> None:
    """Append provenance for a raw dataset to data/raw/<city>/manifest.json."""
    manifest_path = raw_dir(city_id) / "manifest.json"
    manifest = json.loads(manifest_path.read_text()) if manifest_path.exists() else {}
    meta.setdefault("retrieved_at", now_iso())
    manifest[key] = meta
    manifest_path.write_text(json.dumps(manifest, indent=2, ensure_ascii=False))


def download(url: str, dest: Path, timeout: float = 600.0) -> Path:
    """Stream a file to disk (atomic rename) so partial downloads never look complete."""
    tmp = dest.with_suffix(dest.suffix + ".part")
    with httpx.stream("GET", url, headers={"User-Agent": USER_AGENT}, timeout=timeout,
                      follow_redirects=True) as resp:
        resp.raise_for_status()
        with open(tmp, "wb") as fh:
            for chunk in resp.iter_bytes(1 << 20):
                fh.write(chunk)
    tmp.rename(dest)
    return dest
