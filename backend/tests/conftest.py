import sys
import warnings
from pathlib import Path

import pytest

warnings.filterwarnings("ignore", message=".*OpenSSL.*")
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from atlas.config import get_settings  # noqa: E402

DATA_BUILT = get_settings().spatial_db.exists()
requires_data = pytest.mark.skipif(not DATA_BUILT, reason="city database not built (python -m pipeline --steps all)")


@pytest.fixture(scope="session")
def client():
    from fastapi.testclient import TestClient

    from atlas.main import app
    with TestClient(app) as c:
        yield c
