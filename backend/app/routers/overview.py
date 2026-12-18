"""Centralized dashboard overview endpoint backed exclusively by genuine SQLite records."""

from __future__ import annotations

from datetime import datetime, timezone

from fastapi import APIRouter, Depends

from backend.app.config import get_settings
from backend.app.database import db_transaction
from backend.app.security import get_current_user
from backend.app.services.alert_engine import check_and_record_offline_devices

router = APIRouter(prefix="/api/v1/overview", tags=["Overview"])


def _compute_online_status(last_heartbeat_at: str | None, threshold_seconds: int) -> bool:
    if not last_heartbeat_at:
        return False
    try:
        dt = datetime.fromisoformat(last_heartbeat_at)
        return (datetime.now(timezone.utc) - dt).total_seconds() <= threshold_seconds
    except ValueError:
        return False


@router.get("")
def get_overview(_user: dict = Depends(get_current_user)) -> dict:
    settings = get_settings()
    with db_transaction() as conn:
        check_and_record_offline_devices(conn, settings.offline_threshold_seconds)
        devices = [dict(r) for r in conn.execute("SELECT * FROM devices ORDER BY registered_at ASC").fetchall()]
        latest_metrics_by_device: dict[str, dict] = {}
        for dev in devices:
            snap = conn.execute(
                """
                SELECT * FROM metric_snapshots
                WHERE device_id = ?
                ORDER BY recorded_at DESC
                LIMIT 1
                """,
                (dev["id"],),
            ).fetchone()
            if snap:
                latest_metrics_by_device[dev["id"]] = dict(snap)

        recent_alerts = [
            dict(r)
            for r in conn.execute(
                """
                SELECT a.*, d.name AS device_name, d.hostname AS device_hostname
                FROM alerts a
                LEFT JOIN devices d ON d.id = a.device_id
                ORDER BY a.triggered_at DESC
                LIMIT 10
                """
            ).fetchall()
        ]
        open_alerts_count = conn.execute(
            "SELECT COUNT(*) FROM alerts WHERE status != 'resolved'"
        ).fetchone()[0]
        recent_events = [
            dict(r)
            for r in conn.execute(
                """
                SELECT e.*, d.name AS device_name
                FROM audit_events e
                LEFT JOIN devices d ON d.id = e.device_id
                ORDER BY e.created_at DESC
                LIMIT 12
                """
            ).fetchall()
        ]
        mode_row = conn.execute(
            "SELECT setting_value FROM app_settings WHERE setting_key = 'operating_mode'"
        ).fetchone()

    total_devices = len(devices)
    online_devices = 0
    active_snapshots: list[dict] = []

    device_summaries = []
    for dev in devices:
        is_online = _compute_online_status(dev.get("last_heartbeat_at"), settings.offline_threshold_seconds)
        if is_online:
            online_devices += 1
        snap = latest_metrics_by_device.get(dev["id"])
        if snap:
            active_snapshots.append(snap)
        device_summaries.append(
            {
                "id": dev["id"],
                "name": dev["name"],
                "hostname": dev["hostname"],
                "os_name": dev["os_name"],
                "ip_address": dev["ip_address"],
                "status": "online" if is_online else "offline",
                "last_heartbeat_at": dev["last_heartbeat_at"],
                "latest_metrics": snap,
            }
        )

    offline_devices = total_devices - online_devices

    if active_snapshots:
        avg_cpu = round(sum(s["cpu_percent"] for s in active_snapshots) / len(active_snapshots), 1)
        avg_ram = round(sum(s["ram_percent"] for s in active_snapshots) / len(active_snapshots), 1)
        storage_vals = [s["storage_percent"] for s in active_snapshots if s.get("storage_percent") is not None]
        avg_storage = round(sum(storage_vals) / len(storage_vals), 1) if storage_vals else None
        uptime_vals = [s["uptime_seconds"] for s in active_snapshots if s.get("uptime_seconds") is not None]
        max_uptime = max(uptime_vals) if uptime_vals else None
    else:
        avg_cpu = None
        avg_ram = None
        avg_storage = None
        max_uptime = None

    return {
        "is_empty_installation": total_devices == 0,
        "operating_mode": mode_row["setting_value"] if mode_row else settings.mode,
        "summary": {
            "total_devices": total_devices,
            "online_devices": online_devices,
            "offline_devices": offline_devices,
            "open_alerts": int(open_alerts_count),
            "cpu_utilization_percent": avg_cpu,
            "ram_utilization_percent": avg_ram,
            "storage_utilization_percent": avg_storage,
            "max_uptime_seconds": max_uptime,
        },
        "devices": device_summaries,
        "recent_alerts": recent_alerts,
        "recent_events": recent_events,
    }
