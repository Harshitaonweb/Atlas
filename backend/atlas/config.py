"""Runtime settings, read from environment variables or backend/.env."""
from __future__ import annotations

from functools import lru_cache
from pathlib import Path
from typing import List

from pydantic_settings import BaseSettings, SettingsConfigDict

ROOT = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=str(ROOT / "backend" / ".env"), env_file_encoding="utf-8",
                                      extra="ignore")

    city_id: str = "patna"
    data_dir: Path = ROOT / "data"
    config_dir: Path = ROOT / "config" / "cities"
    cors_origins: str = "http://localhost:3000,http://127.0.0.1:3000"

    # ATLAS AI. Leave the key empty to run the transparent rule-based analyst.
    llm_provider: str = ""  # "anthropic" or "openai"
    llm_model: str = ""
    anthropic_api_key: str = ""
    openai_api_key: str = ""
    llm_max_tool_rounds: int = 6

    # Optional providers
    openaq_api_key: str = ""

    http_timeout_s: float = 20.0
    environment_cache_s: int = 900

    @property
    def cors_list(self) -> List[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def spatial_db(self) -> Path:
        return self.data_dir / f"{self.city_id}.duckdb"

    @property
    def ops_db(self) -> Path:
        return self.data_dir / "atlas_ops.sqlite"

    @property
    def processed_dir(self) -> Path:
        return self.data_dir / "processed" / self.city_id


@lru_cache()
def get_settings() -> Settings:
    return Settings()
