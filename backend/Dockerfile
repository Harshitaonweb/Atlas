# ATLAS API. Expects the built city in /app/data (mount ./data) and config in /app/config.
FROM python:3.11-slim
WORKDIR /app/backend
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
COPY backend/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt \
 && python -c "import duckdb; duckdb.connect().execute('INSTALL spatial')"
COPY backend/ .
COPY config/ /app/config/
EXPOSE 8000
CMD ["uvicorn", "atlas.main:app", "--host", "0.0.0.0", "--port", "8000", "--workers", "1"]
