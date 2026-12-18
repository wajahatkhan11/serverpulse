"""Process inventory, OS service listing, active network sockets, and safe termination endpoints."""

from __future__ import annotations

import asyncio

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel

from agent.serverpulse_agent.collectors.process_collector import (
    list_active_network_connections,
    list_os_services,
    list_running_processes,
    terminate_os_process_safely,
)
from backend.app.database import db_transaction, utc_now_iso
from backend.app.security import get_current_user, require_admin

router = APIRouter(tags=["Processes & Network Diagnostics"])


class ProcessTerminateRequest(BaseModel):
    confirm: bool = False


@router.get("/api/v1/processes")
async def get_processes_and_services(
    limit: int = Query(default=80, ge=5, le=250),
    sort_by: str = Query(default="memory", pattern="^(memory|cpu)$"),
    _user: dict = Depends(get_current_user),
) -> dict:
    processes, services = await asyncio.gather(
        asyncio.to_thread(list_running_processes, limit, sort_by),
        asyncio.to_thread(list_os_services, 50),
    )
    return {
        "processes": processes,
        "services": services,
        "process_count": len(processes),
        "service_count": len(services),
    }


@router.post("/api/v1/processes/{pid}/terminate")
async def terminate_process_endpoint(
    pid: int,
    payload: ProcessTerminateRequest,
    admin: dict = Depends(require_admin),
) -> dict:
    if not payload.confirm:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Explicit confirmation (confirm=true) is required before terminating a process.",
        )
    try:
        result = await asyncio.to_thread(terminate_os_process_safely, pid)
    except LookupError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except PermissionError as exc:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc)) from exc

    now = utc_now_iso()
    with db_transaction() as conn:
        conn.execute(
            """
            INSERT INTO audit_events (event_type, severity, summary, created_at)
            VALUES ('process_terminated', 'warning', ?, ?)
            """,
            (f"Administrator '{admin['username']}' terminated process '{result['name']}' (PID {pid}).", now),
        )
    return result


@router.get("/api/v1/network/connections")
async def get_active_connections(
    limit: int = Query(default=80, ge=10, le=250),
    _user: dict = Depends(get_current_user),
) -> dict:
    return await asyncio.to_thread(list_active_network_connections, limit)
