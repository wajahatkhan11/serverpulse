"""Configurable threshold Alert Engine backed by SQLite alert_rules and alerts tables."""

from __future__ import annotations

import sqlite3
from datetime import datetime, timezone
from typing import Any

from backend.app.database import utc_now_iso


def _compare(value: float, operator: str, threshold: float) -> bool:
    if operator == ">":
        return value > threshold
    if operator == ">=":
        return value >= threshold
    if operator == "<":
        return value < threshold
    if operator == "<=":
        return value <= threshold
    if operator == "==":
        return value == threshold
    return False


def evaluate_metric_rules(
    conn: sqlite3.Connection,
    device_id: str,
    device_name: str,
    metrics: dict[str, Any],
    smart_unhealthy_count: int = 0,
) -> list[dict[str, Any]]:
    """Evaluate enabled alert_rules against a freshly collected snapshot within an open transaction."""
    rules = conn.execute("SELECT * FROM alert_rules WHERE enabled = 1").fetchall()
    now_dt = datetime.now(timezone.utc)
    now_iso = now_dt.isoformat()
    triggered: list[dict[str, Any]] = []

    # Best available thermal reading (CPU temp or GPU temp)
    temps = [
        t
        for t in (metrics.get("cpu_temp_celsius"), metrics.get("gpu_temp_celsius"))
        if t is not None
    ]
    max_temp = max(temps) if temps else None

    metric_lookup: dict[str, float | None] = {
        "cpu_percent": metrics.get("cpu_percent"),
        "ram_percent": metrics.get("ram_percent"),
        "storage_percent": metrics.get("storage_percent"),
        "temp_celsius": max_temp,
        "smart_unhealthy": float(smart_unhealthy_count) if smart_unhealthy_count > 0 else 0.0,
    }

    for rule in rules:
        mtype = rule["metric_type"]
        if mtype not in metric_lookup:
            continue
        val = metric_lookup[mtype]
        if val is None:
            continue
        threshold = float(rule["threshold"])
        if not _compare(float(val), rule["operator"], threshold):
            continue

        # Cooldown check: avoid duplicate open alerts within cooldown_seconds
        recent = conn.execute(
            """
            SELECT id, triggered_at FROM alerts
            WHERE device_id = ? AND rule_key = ? AND status != 'resolved'
            ORDER BY triggered_at DESC LIMIT 1
            """,
            (device_id, rule["rule_key"]),
        ).fetchone()

        if recent is not None:
            try:
                prev_dt = datetime.fromisoformat(recent["triggered_at"])
                if (now_dt - prev_dt).total_seconds() < max(1, int(rule["cooldown_seconds"])):
                    continue
            except ValueError:
                pass

        title = f"{rule['name']} on {device_name}"
        message = (
            f"Observed {mtype}={round(float(val), 1)} "
            f"(rule condition: {rule['operator']} {threshold})."
        )
        cur = conn.execute(
            """
            INSERT INTO alerts (
                device_id, rule_key, severity, title, message,
                metric_value, threshold_value, status, triggered_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, 'open', ?)
            """,
            (
                device_id,
                rule["rule_key"],
                rule["severity"],
                title,
                message,
                float(val),
                threshold,
                now_iso,
            ),
        )
        conn.execute(
            """
            INSERT INTO audit_events (device_id, event_type, severity, summary, created_at)
            VALUES (?, 'alert_triggered', ?, ?, ?)
            """,
            (device_id, rule["severity"], f"{title}: {message}", now_iso),
        )
        triggered.append(
            {
                "id": cur.lastrowid,
                "device_id": device_id,
                "rule_key": rule["rule_key"],
                "severity": rule["severity"],
                "title": title,
                "message": message,
                "triggered_at": now_iso,
            }
        )

    return triggered


def check_and_record_offline_devices(conn: sqlite3.Connection, offline_threshold_seconds: int) -> list[dict[str, Any]]:
    """Detect registered devices whose last heartbeat exceeded offline_threshold_seconds."""
    rule = conn.execute(
        "SELECT * FROM alert_rules WHERE rule_key = 'device_offline' AND enabled = 1"
    ).fetchone()
    if rule is None:
        return []

    now_dt = datetime.now(timezone.utc)
    now_iso = utc_now_iso()
    rows = conn.execute(
        "SELECT id, name, hostname, last_heartbeat_at FROM devices WHERE last_heartbeat_at IS NOT NULL"
    ).fetchall()
    created: list[dict[str, Any]] = []

    for dev in rows:
        try:
            hb_dt = datetime.fromisoformat(dev["last_heartbeat_at"])
        except ValueError:
            continue
        elapsed = (now_dt - hb_dt).total_seconds()
        effective_threshold = max(float(offline_threshold_seconds), float(rule["threshold"]))
        if elapsed < effective_threshold:
            continue

        existing_open = conn.execute(
            "SELECT id FROM alerts WHERE device_id = ? AND rule_key = 'device_offline' AND status != 'resolved' LIMIT 1",
            (dev["id"],),
        ).fetchone()
        if existing_open is not None:
            continue

        title = f"Device Offline: {dev['name']}"
        msg = f"Host '{dev['hostname']}' has not sent a heartbeat for {int(elapsed)}s (threshold {int(effective_threshold)}s)."
        cur = conn.execute(
            """
            INSERT INTO alerts (
                device_id, rule_key, severity, title, message,
                metric_value, threshold_value, status, triggered_at
            ) VALUES (?, 'device_offline', ?, ?, ?, ?, ?, 'open', ?)
            """,
            (dev["id"], rule["severity"], title, msg, round(elapsed, 1), effective_threshold, now_iso),
        )
        created.append({"id": cur.lastrowid, "device_id": dev["id"], "title": title})
    return created
