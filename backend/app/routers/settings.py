"""Platform settings, operating mode, and configurable alert threshold endpoints."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status

from backend.app.config import get_settings
from backend.app.database import db_transaction, get_schema_status, utc_now_iso
from backend.app.routers.health import detect_host_integrations
from backend.app.schemas import AlertRuleUpdateRequest, OperatingModeUpdateRequest
from backend.app.security import get_current_user, require_admin

router = APIRouter(prefix="/api/v1/settings", tags=["Settings"])


@router.get("")
def get_platform_settings(_user: dict = Depends(get_current_user)) -> dict:
    settings = get_settings()
    schema = get_schema_status()
    with db_transaction() as conn:
        mode_row = conn.execute(
            "SELECT setting_value FROM app_settings WHERE setting_key = 'operating_mode'"
        ).fetchone()
        rules = [
            dict(r)
            for r in conn.execute("SELECT * FROM alert_rules ORDER BY id ASC").fetchall()
        ]
    return {
        "operating_mode": mode_row["setting_value"] if mode_row else settings.mode,
        "offline_threshold_seconds": settings.offline_threshold_seconds,
        "database": schema,
        "integrations": detect_host_integrations(),
        "alert_rules": rules,
    }


@router.put("/mode")
def update_operating_mode(payload: OperatingModeUpdateRequest, admin: dict = Depends(require_admin)) -> dict:
    now = utc_now_iso()
    with db_transaction() as conn:
        conn.execute(
            """
            INSERT INTO app_settings (setting_key, setting_value, updated_at)
            VALUES ('operating_mode', ?, ?)
            ON CONFLICT(setting_key) DO UPDATE SET setting_value = excluded.setting_value, updated_at = excluded.updated_at
            """,
            (payload.operating_mode, now),
        )
        conn.execute(
            """
            INSERT INTO audit_events (event_type, severity, summary, created_at)
            VALUES ('mode_updated', 'info', ?, ?)
            """,
            (f"Operating mode set to '{payload.operating_mode}' by '{admin['username']}'.", now),
        )
    return {"operating_mode": payload.operating_mode, "updated_at": now}


@router.put("/alert-rules/{rule_key}")
def update_alert_rule(
    rule_key: str,
    payload: AlertRuleUpdateRequest,
    admin: dict = Depends(require_admin),
) -> dict:
    now = utc_now_iso()
    with db_transaction() as conn:
        existing = conn.execute("SELECT * FROM alert_rules WHERE rule_key = ?", (rule_key,)).fetchone()
        if existing is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Alert rule not found.")
        conn.execute(
            """
            UPDATE alert_rules
            SET threshold = ?, enabled = ?, severity = ?, cooldown_seconds = ?, updated_at = ?
            WHERE rule_key = ?
            """,
            (
                payload.threshold,
                1 if payload.enabled else 0,
                payload.severity,
                payload.cooldown_seconds,
                now,
                rule_key,
            ),
        )
        updated = dict(conn.execute("SELECT * FROM alert_rules WHERE rule_key = ?", (rule_key,)).fetchone())
        conn.execute(
            """
            INSERT INTO audit_events (event_type, severity, summary, created_at)
            VALUES ('alert_rule_updated', 'info', ?, ?)
            """,
            (
                f"Alert rule '{rule_key}' updated by '{admin['username']}' (threshold={payload.threshold}, enabled={payload.enabled}).",
                now,
            ),
        )
    return {"rule": updated}
