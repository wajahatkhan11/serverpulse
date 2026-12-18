"""SQLite persistence layer with schema versioning, WAL mode, foreign keys, and safe transactions."""

from __future__ import annotations

import sqlite3
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Iterator

from backend.app.config import get_settings

MIGRATIONS_DIR = Path(__file__).resolve().parent / "migrations"

DEFAULT_ALERT_RULES = [
    ("high_cpu", "High CPU Utilization", "cpu_percent", ">=", 85.0, "warning", 1, 120),
    ("critical_cpu", "Critical CPU Saturation", "cpu_percent", ">=", 95.0, "critical", 1, 60),
    ("high_ram", "High Memory Utilization", "ram_percent", ">=", 85.0, "warning", 1, 120),
    ("low_disk_space", "Low Filesystem Free Space (High Usage %)", "storage_percent", ">=", 90.0, "critical", 1, 300),
    ("high_temperature", "High Hardware Temperature (°C)", "temp_celsius", ">=", 85.0, "warning", 1, 120),
    ("disk_smart_warning", "SMART Physical Disk Health Warning", "smart_unhealthy", ">=", 1.0, "critical", 1, 300),
    ("device_offline", "Registered Device Offline", "offline_seconds", ">=", 45.0, "warning", 1, 180),
    ("security_detection", "ClamAV Malware Threat Detected", "infected_count", ">=", 1.0, "critical", 1, 0),
]


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def get_connection(db_path: Path | None = None) -> sqlite3.Connection:
    resolved_path = Path(db_path) if db_path is not None else get_settings().db_path
    resolved_path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(resolved_path), timeout=15.0, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    conn.execute("PRAGMA journal_mode = WAL;")
    conn.execute("PRAGMA synchronous = NORMAL;")
    conn.execute("PRAGMA busy_timeout = 5000;")
    return conn


@contextmanager
def db_transaction(db_path: Path | None = None) -> Iterator[sqlite3.Connection]:
    conn = get_connection(db_path)
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def run_migrations(db_path: Path | None = None) -> list[int]:
    """Apply pending numbered SQL migrations inside safe transactions and seed baseline alert rules."""
    applied_now: list[int] = []
    with db_transaction(db_path) as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS schema_migrations (
                version INTEGER PRIMARY KEY,
                name TEXT NOT NULL,
                applied_at TEXT NOT NULL
            );
            """
        )
        existing_versions = {
            int(row["version"])
            for row in conn.execute("SELECT version FROM schema_migrations ORDER BY version").fetchall()
        }

        migration_files = sorted(MIGRATIONS_DIR.glob("*.sql"))
        for sql_file in migration_files:
            prefix = sql_file.stem.split("_", 1)[0]
            version = int(prefix)
            if version in existing_versions:
                continue
            sql_script = sql_file.read_text(encoding="utf-8")
            conn.executescript(sql_script)
            # executescript commits implicit state; re-assert foreign_keys and record migration
            conn.execute("PRAGMA foreign_keys = ON;")
            conn.execute(
                "INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)",
                (version, sql_file.name, utc_now_iso()),
            )
            applied_now.append(version)

        now = utc_now_iso()
        for rule in DEFAULT_ALERT_RULES:
            conn.execute(
                """
                INSERT OR IGNORE INTO alert_rules
                    (rule_key, name, metric_type, operator, threshold, severity, enabled, cooldown_seconds, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (*rule, now),
            )

        conn.execute(
            """
            INSERT OR IGNORE INTO app_settings (setting_key, setting_value, updated_at)
            VALUES ('operating_mode', ?, ?)
            """,
            (get_settings().mode, now),
        )
    return applied_now


def get_schema_status(db_path: Path | None = None) -> dict:
    with db_transaction(db_path) as conn:
        rows = conn.execute(
            "SELECT version, name, applied_at FROM schema_migrations ORDER BY version ASC"
        ).fetchall()
        fk_enabled = conn.execute("PRAGMA foreign_keys;").fetchone()[0]
        journal_mode = conn.execute("PRAGMA journal_mode;").fetchone()[0]
        return {
            "current_version": rows[-1]["version"] if rows else 0,
            "applied_migrations": [dict(r) for r in rows],
            "foreign_keys_enabled": bool(fk_enabled),
            "journal_mode": str(journal_mode).lower(),
        }
