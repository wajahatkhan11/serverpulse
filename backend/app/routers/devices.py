"""Device registration, fleet inventory, and individual device detail endpoints."""

from __future__ import annotations

import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, Header, HTTPException, status

from backend.app.config import get_settings
from backend.app.database import db_transaction, utc_now_iso
from backend.app.schemas import DeviceRegisterRequest
from backend.app.security import (
    bearer_scheme,
    decode_access_token,
    generate_agent_token,
    get_current_user,
    hash_agent_token,
    require_admin,
)

router = APIRouter(prefix="/api/v1/devices", tags=["Devices"])


def _device_status(last_heartbeat_at: str | None, threshold_seconds: int) -> str:
    if not last_heartbeat_at:
        return "offline"
    try:
        dt = datetime.fromisoformat(last_heartbeat_at)
        return "online" if (datetime.now(timezone.utc) - dt).total_seconds() <= threshold_seconds else "offline"
    except ValueError:
        return "offline"


@router.get("")
def list_devices(_user: dict = Depends(get_current_user)) -> dict:
    settings = get_settings()
    with db_transaction() as conn:
        rows = [dict(r) for r in conn.execute("SELECT * FROM devices ORDER BY registered_at DESC").fetchall()]
        enriched = []
        for dev in rows:
            dev.pop("token_hash", None)
            snap = conn.execute(
                "SELECT * FROM metric_snapshots WHERE device_id = ? ORDER BY recorded_at DESC LIMIT 1",
                (dev["id"],),
            ).fetchone()
            dev["status"] = _device_status(dev.get("last_heartbeat_at"), settings.offline_threshold_seconds)
            dev["latest_metrics"] = dict(snap) if snap else None
            enriched.append(dev)
    return {"devices": enriched, "total": len(enriched)}


@router.post("/register", status_code=status.HTTP_201_CREATED)
def register_device(
    payload: DeviceRegisterRequest,
    credentials=Depends(bearer_scheme),
    x_enrollment_key: str | None = Header(default=None),
) -> dict:
    """Register a device via authenticated user JWT OR valid X-Enrollment-Key."""
    settings = get_settings()
    authorized = False
    if credentials is not None and credentials.credentials:
        decode_access_token(credentials.credentials)
        authorized = True
    elif settings.enrollment_key and x_enrollment_key == settings.enrollment_key:
        authorized = True

    if not authorized:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Provide a valid user Bearer token or X-Enrollment-Key to register a device.",
        )

    device_id = f"dev-{uuid.uuid4().hex[:12]}"
    raw_token = generate_agent_token()
    token_hash = hash_agent_token(raw_token)
    now = utc_now_iso()

    with db_transaction() as conn:
        conn.execute(
            """
            INSERT INTO devices (
                id, name, hostname, os_name, os_version, os_arch, ip_address, mac_address,
                cpu_model, cpu_cores, cpu_threads, cpu_max_mhz, total_ram_bytes,
                gpu_model, gpu_driver, motherboard_vendor, motherboard_model, bios_version,
                agent_version, mode, token_hash, is_local, registered_at, last_heartbeat_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                device_id,
                payload.name,
                payload.hostname,
                payload.os_name,
                payload.os_version,
                payload.os_arch,
                payload.ip_address,
                payload.mac_address,
                payload.cpu_model,
                payload.cpu_cores,
                payload.cpu_threads,
                payload.cpu_max_mhz,
                payload.total_ram_bytes,
                payload.gpu_model,
                payload.gpu_driver,
                payload.motherboard_vendor,
                payload.motherboard_model,
                payload.bios_version,
                payload.agent_version,
                payload.mode,
                token_hash,
                1 if payload.is_local else 0,
                now,
                None,
            ),
        )
        conn.execute(
            """
            INSERT INTO audit_events (device_id, event_type, severity, summary, created_at)
            VALUES (?, 'device_registered', 'info', ?, ?)
            """,
            (device_id, f"Registered device '{payload.name}' ({payload.hostname}).", now),
        )
        created = dict(conn.execute("SELECT * FROM devices WHERE id = ?", (device_id,)).fetchone())

    created.pop("token_hash", None)
    created["status"] = "offline"
    return {"device": created, "agent_token": raw_token}


@router.get("/{device_id}")
def get_device_detail(device_id: str, _user: dict = Depends(get_current_user)) -> dict:
    settings = get_settings()
    with db_transaction() as conn:
        row = conn.execute("SELECT * FROM devices WHERE id = ?", (device_id,)).fetchone()
        if row is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Device not found.")
        device = dict(row)
        device.pop("token_hash", None)
        device["status"] = _device_status(device.get("last_heartbeat_at"), settings.offline_threshold_seconds)

        latest = conn.execute(
            "SELECT * FROM metric_snapshots WHERE device_id = ? ORDER BY recorded_at DESC LIMIT 1",
            (device_id,),
        ).fetchone()
        history = [
            dict(r)
            for r in conn.execute(
                "SELECT * FROM metric_snapshots WHERE device_id = ? ORDER BY recorded_at DESC LIMIT 60",
                (device_id,),
            ).fetchall()
        ]
        partitions = [
            dict(r)
            for r in conn.execute(
                "SELECT * FROM storage_partitions WHERE device_id = ? ORDER BY mountpoint ASC",
                (device_id,),
            ).fetchall()
        ]
        drives = [
            dict(r)
            for r in conn.execute(
                "SELECT * FROM physical_drives WHERE device_id = ? ORDER BY drive_identifier ASC",
                (device_id,),
            ).fetchall()
        ]
        interfaces = [
            dict(r)
            for r in conn.execute(
                "SELECT * FROM network_interfaces WHERE device_id = ? ORDER BY interface_name ASC",
                (device_id,),
            ).fetchall()
        ]
        alerts = [
            dict(r)
            for r in conn.execute(
                "SELECT * FROM alerts WHERE device_id = ? ORDER BY triggered_at DESC LIMIT 20",
                (device_id,),
            ).fetchall()
        ]

    return {
        "device": device,
        "latest_metrics": dict(latest) if latest else None,
        "history": list(reversed(history)),
        "storage_partitions": partitions,
        "physical_drives": drives,
        "network_interfaces": interfaces,
        "alerts": alerts,
    }


@router.get("/{device_id}/history")
def get_device_historical_series(
    device_id: str,
    limit: int = 120,
    _user: dict = Depends(get_current_user),
) -> dict:
    bounded_limit = max(10, min(limit, 500))
    settings = get_settings()
    with db_transaction() as conn:
        row = conn.execute("SELECT * FROM devices WHERE id = ?", (device_id,)).fetchone()
        if row is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Device not found.")
        device = dict(row)
        device.pop("token_hash", None)
        device["status"] = _device_status(device.get("last_heartbeat_at"), settings.offline_threshold_seconds)

        readings = [
            dict(r)
            for r in conn.execute(
                "SELECT * FROM metric_snapshots WHERE device_id = ? ORDER BY recorded_at DESC LIMIT ?",
                (device_id, bounded_limit),
            ).fetchall()
        ]
        total_snapshots = conn.execute(
            "SELECT COUNT(*) FROM metric_snapshots WHERE device_id = ?",
            (device_id,),
        ).fetchone()[0]
        offline_incidents = conn.execute(
            "SELECT COUNT(*) FROM alerts WHERE device_id = ? AND rule_key = 'device_offline'",
            (device_id,),
        ).fetchone()[0]
        alerts = [
            dict(r)
            for r in conn.execute(
                "SELECT * FROM alerts WHERE device_id = ? ORDER BY triggered_at DESC LIMIT 50",
                (device_id,),
            ).fetchall()
        ]

    ordered = list(reversed(readings))
    return {
        "device": device,
        "total_stored_readings": int(total_snapshots),
        "returned_readings": len(ordered),
        "availability": {
            "current_status": device["status"],
            "offline_incidents_recorded": int(offline_incidents),
            "last_heartbeat_at": device.get("last_heartbeat_at"),
        },
        "series": ordered,
        "alerts": alerts,
    }


@router.delete("/{device_id}")
def delete_device(device_id: str, admin: dict = Depends(require_admin)) -> dict:
    now = utc_now_iso()
    with db_transaction() as conn:
        existing = conn.execute("SELECT id, name, hostname FROM devices WHERE id = ?", (device_id,)).fetchone()
        if existing is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Device not found.")
        conn.execute("DELETE FROM devices WHERE id = ?", (device_id,))
        conn.execute(
            """
            INSERT INTO audit_events (event_type, severity, summary, created_at)
            VALUES ('device_deleted', 'warning', ?, ?)
            """,
            (
                f"Administrator '{admin['username']}' deleted device '{existing['name']}' ({existing['hostname']}).",
                now,
            ),
        )
    return {"deleted": True, "device_id": device_id}
