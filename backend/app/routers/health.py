"""System health check and Prometheus metrics endpoints."""

from __future__ import annotations

import shutil
import time
from datetime import datetime, timezone

from fastapi import APIRouter, Response

from agent.serverpulse_agent.collectors.smart_collector import resolve_smartctl_binary
from backend.app.config import get_settings
from backend.app.database import db_transaction, get_schema_status
from backend.app.metrics import export_prometheus_metrics, refresh_runtime_gauges
from backend.app.services.clamav_service import get_clamav_engine_status

router = APIRouter(tags=["Health & Observability"])

PROCESS_START_MONOTONIC = time.monotonic()


def detect_host_integrations() -> dict[str, dict]:
    settings = get_settings()
    smartctl_path = resolve_smartctl_binary(settings.smartctl_bin)
    clam_status = get_clamav_engine_status()
    nvidia_smi_path = shutil.which("nvidia-smi")
    return {
        "psutil": {"available": True, "detail": "Cross-platform OS & process telemetry active"},
        "nvidia_smi": {
            "available": bool(nvidia_smi_path),
            "binary": nvidia_smi_path,
            "detail": "NVIDIA GPU telemetry supported" if nvidia_smi_path else "nvidia-smi not found on host PATH",
        },
        "smartctl": {
            "available": bool(smartctl_path),
            "binary": smartctl_path,
            "detail": (
                "Smartmontools physical SMART telemetry ready"
                if smartctl_path
                else "smartctl binary not installed; OS physical disk health fallback active"
            ),
        },
        "clamav": {
            "available": bool(clam_status["available"]),
            "definitions_ready": bool(clam_status["definitions_ready"]),
            "binary": clam_status["binary"],
            "version": clam_status["version"],
            "detail": (
                f"{clam_status['version']} ready ({clam_status['database_dir']})"
                if clam_status["available"] and clam_status["definitions_ready"]
                else clam_status["requirement"]
            ),
        },
    }


def count_device_states() -> tuple[int, int, int]:
    settings = get_settings()
    now = datetime.now(timezone.utc)
    with db_transaction() as conn:
        rows = conn.execute("SELECT last_heartbeat_at FROM devices").fetchall()
        open_alerts = conn.execute("SELECT COUNT(*) FROM alerts WHERE status != 'resolved'").fetchone()[0]
    total = len(rows)
    online = 0
    for row in rows:
        hb = row["last_heartbeat_at"]
        if not hb:
            continue
        try:
            hb_dt = datetime.fromisoformat(hb)
            if (now - hb_dt).total_seconds() <= settings.offline_threshold_seconds:
                online += 1
        except ValueError:
            continue
    return total, online, int(open_alerts)


@router.get("/api/v1/health")
def health_check() -> dict:
    settings = get_settings()
    schema = get_schema_status()
    total_devices, online_devices, open_alerts = count_device_states()
    with db_transaction() as conn:
        mode_row = conn.execute(
            "SELECT setting_value FROM app_settings WHERE setting_key = 'operating_mode'"
        ).fetchone()
    operating_mode = mode_row["setting_value"] if mode_row else settings.mode
    return {
        "status": "healthy",
        "application": settings.app_name,
        "version": settings.app_version,
        "environment": settings.environment,
        "operating_mode": operating_mode,
        "uptime_seconds": round(time.monotonic() - PROCESS_START_MONOTONIC, 2),
        "database": {
            "engine": "sqlite3",
            "connected": True,
            "schema_version": schema["current_version"],
            "journal_mode": schema["journal_mode"],
            "foreign_keys_enabled": schema["foreign_keys_enabled"],
        },
        "fleet": {
            "registered_devices": total_devices,
            "online_devices": online_devices,
            "open_alerts": open_alerts,
        },
        "integrations": detect_host_integrations(),
    }


@router.get("/metrics")
def prometheus_metrics() -> Response:
    schema = get_schema_status()
    total_devices, online_devices, open_alerts = count_device_states()
    refresh_runtime_gauges(
        total_devices=total_devices,
        online_devices=online_devices,
        open_alerts=open_alerts,
        schema_version=schema["current_version"],
    )
    payload, content_type = export_prometheus_metrics()
    return Response(content=payload, media_type=content_type)
