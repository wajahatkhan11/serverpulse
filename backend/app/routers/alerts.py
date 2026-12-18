"""Alert listing, filtering, acknowledgement, and resolution endpoints."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query, status

from backend.app.database import db_transaction, utc_now_iso
from backend.app.security import get_current_user, require_admin

router = APIRouter(prefix="/api/v1/alerts", tags=["Alerts"])


@router.get("")
def list_alerts(
    alert_status: str = Query(default="all", pattern="^(all|open|acknowledged|resolved)$"),
    limit: int = Query(default=100, ge=1, le=500),
    _user: dict = Depends(get_current_user),
) -> dict:
    with db_transaction() as conn:
        if alert_status == "all":
            rows = conn.execute(
                """
                SELECT a.*, d.name AS device_name, d.hostname AS device_hostname
                FROM alerts a
                LEFT JOIN devices d ON d.id = a.device_id
                ORDER BY a.triggered_at DESC
                LIMIT ?
                """,
                (limit,),
            ).fetchall()
        else:
            rows = conn.execute(
                """
                SELECT a.*, d.name AS device_name, d.hostname AS device_hostname
                FROM alerts a
                LEFT JOIN devices d ON d.id = a.device_id
                WHERE a.status = ?
                ORDER BY a.triggered_at DESC
                LIMIT ?
                """,
                (alert_status, limit),
            ).fetchall()
    return {"alerts": [dict(r) for r in rows]}


@router.post("/{alert_id}/acknowledge")
def acknowledge_alert(alert_id: int, admin: dict = Depends(require_admin)) -> dict:
    now = utc_now_iso()
    with db_transaction() as conn:
        existing = conn.execute("SELECT * FROM alerts WHERE id = ?", (alert_id,)).fetchone()
        if existing is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Alert not found.")
        conn.execute(
            "UPDATE alerts SET status = 'acknowledged', acknowledged_at = ? WHERE id = ?",
            (now, alert_id),
        )
        conn.execute(
            """
            INSERT INTO audit_events (device_id, event_type, severity, summary, created_at)
            VALUES (?, 'alert_acknowledged', 'info', ?, ?)
            """,
            (existing["device_id"], f"Alert #{alert_id} acknowledged by '{admin['username']}'.", now),
        )
        updated = dict(conn.execute("SELECT * FROM alerts WHERE id = ?", (alert_id,)).fetchone())
    return {"alert": updated}


@router.post("/{alert_id}/resolve")
def resolve_alert(alert_id: int, admin: dict = Depends(require_admin)) -> dict:
    now = utc_now_iso()
    with db_transaction() as conn:
        existing = conn.execute("SELECT * FROM alerts WHERE id = ?", (alert_id,)).fetchone()
        if existing is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Alert not found.")
        conn.execute(
            "UPDATE alerts SET status = 'resolved', resolved_at = ? WHERE id = ?",
            (now, alert_id),
        )
        conn.execute(
            """
            INSERT INTO audit_events (device_id, event_type, severity, summary, created_at)
            VALUES (?, 'alert_resolved', 'info', ?, ?)
            """,
            (existing["device_id"], f"Alert #{alert_id} resolved by '{admin['username']}'.", now),
        )
        updated = dict(conn.execute("SELECT * FROM alerts WHERE id = ?", (alert_id,)).fetchone())
    return {"alert": updated}
