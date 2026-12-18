"""ClamAV Security Scanning & Safe Threat Review Endpoints."""

from __future__ import annotations

import asyncio
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field

from backend.app.database import db_transaction
from backend.app.security import get_current_user, require_admin
from backend.app.services.clamav_service import (
    execute_clamav_scan,
    get_clamav_engine_status,
    review_security_finding,
)

router = APIRouter(prefix="/api/v1/security", tags=["Security Scanning (ClamAV)"])


class StartScanRequest(BaseModel):
    scan_type: Literal["quick", "custom"] = "quick"
    target_path: str | None = Field(default=None, max_length=500)
    device_id: str | None = None


class FindingActionRequest(BaseModel):
    action: Literal["quarantine", "restore", "ignore"]


@router.get("/status")
async def clamav_status(_user: dict = Depends(get_current_user)) -> dict:
    return await asyncio.to_thread(get_clamav_engine_status)


@router.get("/scans")
def list_security_scans(_user: dict = Depends(get_current_user)) -> dict:
    with db_transaction() as conn:
        scans = [
            dict(r)
            for r in conn.execute("SELECT * FROM security_scans ORDER BY id DESC LIMIT 40").fetchall()
        ]
        findings = [
            dict(r)
            for r in conn.execute("SELECT * FROM security_findings ORDER BY id DESC LIMIT 100").fetchall()
        ]
    return {"scans": scans, "findings": findings}


@router.get("/scans/{scan_id}")
def get_security_scan_detail(scan_id: int, _user: dict = Depends(get_current_user)) -> dict:
    with db_transaction() as conn:
        row = conn.execute("SELECT * FROM security_scans WHERE id = ?", (scan_id,)).fetchone()
        if row is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Scan record not found.")
        findings = [
            dict(r)
            for r in conn.execute(
                "SELECT * FROM security_findings WHERE scan_id = ? ORDER BY id ASC",
                (scan_id,),
            ).fetchall()
        ]
    scan = dict(row)
    scan["findings"] = findings
    return scan


@router.post("/scans")
async def run_security_scan(payload: StartScanRequest, _user: dict = Depends(require_admin)) -> dict:
    if payload.scan_type == "custom" and not (payload.target_path and payload.target_path.strip()):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="A valid directory or file path is required for a custom scan.",
        )
    try:
        return await asyncio.to_thread(
            execute_clamav_scan,
            payload.scan_type,
            payload.target_path.strip() if payload.target_path else None,
            payload.device_id,
        )
    except FileNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc


@router.post("/findings/{finding_id}/action")
async def apply_finding_action(
    finding_id: int,
    payload: FindingActionRequest,
    admin: dict = Depends(require_admin),
) -> dict:
    try:
        finding = await asyncio.to_thread(
            review_security_finding,
            finding_id,
            payload.action,
            admin["username"],
        )
        return {"finding": finding}
    except LookupError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except FileNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
