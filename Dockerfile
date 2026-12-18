# Root Dockerfile Alias for ServerPulse Backend Image
FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PYTHONPATH=/app \
    SERVERPULSE_HOST=0.0.0.0 \
    SERVERPULSE_PORT=8000 \
    SERVERPULSE_DB_PATH=/data/serverpulse.db \
    SERVERPULSE_QUARANTINE_DIR=/data/quarantine

WORKDIR /app

RUN groupadd -r serverpulse && useradd -r -g serverpulse -d /app serverpulse \
    && mkdir -p /data/quarantine \
    && chown -R serverpulse:serverpulse /app /data

COPY backend/requirements.txt /app/backend/requirements.txt
RUN pip install --no-cache-dir --upgrade pip \
    && pip install --no-cache-dir -r /app/backend/requirements.txt

COPY backend /app/backend
COPY agent /app/agent

RUN chown -R serverpulse:serverpulse /app

USER serverpulse
VOLUME ["/data"]
EXPOSE 8000

HEALTHCHECK --interval=20s --timeout=5s --start-period=10s --retries=3 \
    CMD python -c "import urllib.request, sys; r = urllib.request.urlopen('http://127.0.0.1:8000/api/v1/health', timeout=4); sys.exit(0 if r.status == 200 else 1)"

CMD ["uvicorn", "backend.app.main:app", "--host", "0.0.0.0", "--port", "8000"]
