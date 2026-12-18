"""Agent heartbeat ingestion, Standalone/Hybrid local collector controller, and WebSocket stream."""

from __future__ import annotations

import asyncio
import uuid
from typing import Any

from fastapi import APIRouter, Depends, WebSocket, WebSocketDisconnect

from agent.serverpulse_agent.collectors.system_collector import SystemTelemetryCollector
from backend.app.database import db_transaction, utc_now_iso
from backend.app.schemas import AgentHeartbeatRequest, LocalAutoMonitorRequest
from backend.app.security import (
    generate_agent_token,
    get_current_user,
    hash_agent_token,
    verify_agent_header,
)
from backend.app.services.telemetry_service import ingest_device_snapshot
from backend.app.services.ws_manager import ws_manager

router = APIRouter(tags=["Agent & Real-Time Telemetry"])

_local_collector = SystemTelemetryCollector()
_bg_task: asyncio.Task | None = None
_bg_interval_seconds: float = 5.0


def ensure_local_host_device() -> str:
    """Return existing is_local=1 device_id or auto-register this local machine cleanly."""
    with db_transaction() as conn:
        existing = conn.execute("SELECT id FROM devices WHERE is_local = 1 ORDER BY registered_at ASC LIMIT 1").fetchone()
        if existing:
            return str(existing["id"])

    profile = _local_collector.get_static_hardware_profile()
    device_id = f"dev-local-{uuid.uuid4().hex[:8]}"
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
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '1.0.0', 'standalone', ?, 1, ?, NULL)
            """,
            (
                device_id,
                f"{profile['hostname']} (Local Host)",
                profile["hostname"],
                profile["os_name"],
                profile.get("os_version"),
                profile.get("os_arch"),
                profile.get("ip_address"),
                profile.get("mac_address"),
                profile.get("cpu_model"),
                profile.get("cpu_cores"),
                profile.get("cpu_threads"),
                profile.get("cpu_max_mhz"),
                profile.get("total_ram_bytes"),
                profile.get("gpu_model"),
                profile.get("gpu_driver"),
                profile.get("motherboard_vendor"),
                profile.get("motherboard_model"),
                profile.get("bios_version"),
                token_hash,
                now,
            ),
        )
        conn.execute(
            """
            INSERT INTO audit_events (device_id, event_type, severity, summary, created_at)
            VALUES (?, 'local_host_enrolled', 'info', ?, ?)
            """,
            (device_id, f"Auto-enrolled local machine '{profile['hostname']}' for direct sensor monitoring.", now),
        )
    return device_id


async def collect_and_persist_local_once() -> dict[str, Any]:
    device_id = await asyncio.to_thread(ensure_local_host_device)
    snapshot = await asyncio.to_thread(_local_collector.collect_full_snapshot)
    result = await asyncio.to_thread(ingest_device_snapshot, device_id, snapshot)
    await ws_manager.broadcast("heartbeat", result)
    return result


async def _background_local_loop() -> None:
    while True:
        try:
            await collect_and_persist_local_once()
        except asyncio.CancelledError:
            break
        except Exception:
            pass
        await asyncio.sleep(_bg_interval_seconds)


async def stop_background_local_collector() -> None:
    global _bg_task
    if _bg_task is not None and not _bg_task.done():
        _bg_task.cancel()
        try:
            await _bg_task
        except asyncio.CancelledError:
            pass
    _bg_task = None


@router.post("/api/v1/agent/heartbeat")
async def receive_agent_heartbeat(
    payload: AgentHeartbeatRequest,
    device: dict = Depends(verify_agent_header),
) -> dict:
    result = await asyncio.to_thread(ingest_device_snapshot, device["id"], payload.model_dump())
    await ws_manager.broadcast("heartbeat", result)
    return result


@router.post("/api/v1/agent/local/sync")
async def trigger_local_host_sync(_user: dict = Depends(get_current_user)) -> dict:
    """Standalone & Hybrid mode: enrolls this host if needed and records an immediate genuine snapshot."""
    return await collect_and_persist_local_once()


@router.get("/api/v1/agent/local/status")
async def get_local_collector_status(_user: dict = Depends(get_current_user)) -> dict:
    running = _bg_task is not None and not _bg_task.done()
    return {"auto_monitoring": running, "interval_seconds": _bg_interval_seconds}


@router.post("/api/v1/agent/local/auto")
async def toggle_local_auto_monitoring(
    payload: LocalAutoMonitorRequest,
    _user: dict = Depends(get_current_user),
) -> dict:
    global _bg_task, _bg_interval_seconds
    _bg_interval_seconds = max(2.0, float(payload.interval_seconds))
    if payload.enabled:
        if _bg_task is None or _bg_task.done():
            # Collect an immediate first sample before scheduling background ticks
            await collect_and_persist_local_once()
            _bg_task = asyncio.create_task(_background_local_loop())
    else:
        await stop_background_local_collector()

    running = _bg_task is not None and not _bg_task.done()
    return {"auto_monitoring": running, "interval_seconds": _bg_interval_seconds}


@router.websocket("/ws/live")
async def live_telemetry_websocket(websocket: WebSocket):
    await ws_manager.connect(websocket)
    try:
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        ws_manager.disconnect(websocket)
    except Exception:
        ws_manager.disconnect(websocket)
