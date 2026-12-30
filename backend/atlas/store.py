"""Persistence.

SpatialStore: read-only DuckDB + spatial file built by the pipeline (processed geography and
              pre-computed analytical layers). Mirrors db/postgis/schema.sql.
OpsStore:     SQLite for runtime writes: saved scenarios, environmental observations recorded by
              ATLAS, AI query log, provider status.
"""
from __future__ import annotations

import json
import sqlite3
import threading
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional, Sequence

import duckdb


def utcnow() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat()


class SpatialStore:
    def __init__(self, path: Path):
        if not path.exists():
            raise FileNotFoundError(
                f"Spatial database {path} not found. Build it with: cd backend && python -m pipeline --steps all")
        self.path = path
        self._con = duckdb.connect(str(path), read_only=True)
        try:
            self._con.execute("LOAD spatial;")
        except duckdb.Error:  # fresh machine/container: fetch the extension once
            self._con.execute("INSTALL spatial; LOAD spatial;")
        self._local = threading.local()

    def _cursor(self):
        cur = getattr(self._local, "cur", None)
        if cur is None:
            cur = self._con.cursor()
            cur.execute("LOAD spatial;")
            self._local.cur = cur
        return cur

    def rows(self, sql: str, params: Optional[Sequence[Any]] = None) -> List[Dict[str, Any]]:
        cur = self._cursor()
        cur.execute(sql, params or [])
        cols = [d[0] for d in cur.description]
        return [dict(zip(cols, r)) for r in cur.fetchall()]

    def one(self, sql: str, params: Optional[Sequence[Any]] = None) -> Optional[Dict[str, Any]]:
        res = self.rows(sql, params)
        return res[0] if res else None

    def scalar(self, sql: str, params: Optional[Sequence[Any]] = None) -> Any:
        cur = self._cursor()
        cur.execute(sql, params or [])
        row = cur.fetchone()
        return row[0] if row else None


OPS_SCHEMA = """
CREATE TABLE IF NOT EXISTS scenarios (
  id TEXT PRIMARY KEY, city_id TEXT NOT NULL, type TEXT NOT NULL, name TEXT NOT NULL,
  params TEXT NOT NULL, summary TEXT, result TEXT, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS observations (
  id INTEGER PRIMARY KEY AUTOINCREMENT, city_id TEXT NOT NULL, provider TEXT NOT NULL,
  kind TEXT NOT NULL, observed_at TEXT, fetched_at TEXT NOT NULL, payload TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS observations_kind_time ON observations(city_id, kind, fetched_at);
CREATE TABLE IF NOT EXISTS provider_cache (
  key TEXT PRIMARY KEY, fetched_at TEXT NOT NULL, payload TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS ai_queries (
  id TEXT PRIMARY KEY, city_id TEXT NOT NULL, question TEXT NOT NULL, mode TEXT NOT NULL,
  tools TEXT, answer TEXT, created_at TEXT NOT NULL, duration_ms INTEGER
);
"""


class OpsStore:
    def __init__(self, path: Path):
        path.parent.mkdir(parents=True, exist_ok=True)
        self._con = sqlite3.connect(str(path), check_same_thread=False)
        self._con.row_factory = sqlite3.Row
        self._lock = threading.Lock()
        with self._lock:
            self._con.executescript(OPS_SCHEMA)
            self._con.commit()

    def execute(self, sql: str, params: Sequence[Any] = ()) -> None:
        with self._lock:
            self._con.execute(sql, params)
            self._con.commit()

    def rows(self, sql: str, params: Sequence[Any] = ()) -> List[Dict[str, Any]]:
        with self._lock:
            return [dict(r) for r in self._con.execute(sql, params).fetchall()]

    # ---- scenarios ----
    def save_scenario(self, city_id: str, type_: str, name: str, params: Dict[str, Any],
                      summary: Dict[str, Any], result: Dict[str, Any]) -> Dict[str, Any]:
        sid = uuid.uuid4().hex[:12]
        created = utcnow()
        self.execute("INSERT INTO scenarios VALUES (?,?,?,?,?,?,?,?)",
                     (sid, city_id, type_, name, json.dumps(params), json.dumps(summary),
                      json.dumps(result), created))
        return {"id": sid, "type": type_, "name": name, "params": params, "summary": summary,
                "created_at": created}

    def list_scenarios(self, city_id: str) -> List[Dict[str, Any]]:
        rows = self.rows("SELECT id, type, name, params, summary, created_at FROM scenarios "
                         "WHERE city_id=? ORDER BY created_at DESC", (city_id,))
        for r in rows:
            r["params"] = json.loads(r["params"])
            r["summary"] = json.loads(r["summary"] or "{}")
        return rows

    def get_scenario(self, sid: str) -> Optional[Dict[str, Any]]:
        rows = self.rows("SELECT * FROM scenarios WHERE id=?", (sid,))
        if not rows:
            return None
        r = rows[0]
        for k in ("params", "summary", "result"):
            r[k] = json.loads(r[k] or "{}")
        return r

    def delete_scenario(self, sid: str) -> bool:
        with self._lock:
            cur = self._con.execute("DELETE FROM scenarios WHERE id=?", (sid,))
            self._con.commit()
            return cur.rowcount > 0

    # ---- provider cache / observations ----
    def cache_put(self, key: str, payload: Dict[str, Any]) -> None:
        self.execute("INSERT OR REPLACE INTO provider_cache VALUES (?,?,?)", (key, utcnow(), json.dumps(payload)))

    def cache_get(self, key: str) -> Optional[Dict[str, Any]]:
        rows = self.rows("SELECT fetched_at, payload FROM provider_cache WHERE key=?", (key,))
        if not rows:
            return None
        return {"fetched_at": rows[0]["fetched_at"], "payload": json.loads(rows[0]["payload"])}

    def record_observation(self, city_id: str, provider: str, kind: str, observed_at: Optional[str],
                           payload: Dict[str, Any]) -> None:
        last = self.rows("SELECT observed_at FROM observations WHERE city_id=? AND kind=? "
                         "ORDER BY id DESC LIMIT 1", (city_id, kind))
        if last and observed_at and last[0]["observed_at"] == observed_at:
            return  # same model timestep already stored
        self.execute("INSERT INTO observations (city_id, provider, kind, observed_at, fetched_at, payload) "
                     "VALUES (?,?,?,?,?,?)", (city_id, provider, kind, observed_at, utcnow(), json.dumps(payload)))

    def observations(self, city_id: str, kind: str, limit: int = 500) -> List[Dict[str, Any]]:
        rows = self.rows("SELECT observed_at, fetched_at, provider, payload FROM observations "
                         "WHERE city_id=? AND kind=? ORDER BY id DESC LIMIT ?", (city_id, kind, limit))
        for r in rows:
            r["payload"] = json.loads(r["payload"])
        return rows

    def log_ai(self, city_id: str, question: str, mode: str, tools: List[str], answer: str,
               duration_ms: int) -> None:
        self.execute("INSERT INTO ai_queries VALUES (?,?,?,?,?,?,?,?)",
                     (uuid.uuid4().hex[:12], city_id, question, mode, json.dumps(tools), answer[:4000],
                      utcnow(), duration_ms))
