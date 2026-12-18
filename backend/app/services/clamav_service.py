"""Genuine ClamAV Security Scanning & Non-Destructive Quarantine Service.

Non-negotiable engineering guarantees:
1. Never builds a fake antivirus scanner or invents malware scan completions.
2. Never reports status='completed' unless clamscan actually executed with valid virus definitions.
3. Never automatically deletes detected files; findings enter 'pending_review' for operator quarantine/restore/ignore.
"""

from __future__ import annotations

import os
import re
import shutil
import subprocess
from pathlib import Path
from typing import Any

from backend.app.config import PROJECT_ROOT, get_settings
from backend.app.database import db_transaction, utc_now_iso

FOUND_REGEX = re.compile(r"^(?P<path>.+?):\s+(?P<threat>[^\s]+)\s+FOUND$")
SCANNED_FILES_REGEX = re.compile(r"Scanned files:\s*(\d+)", re.IGNORECASE)
INFECTED_FILES_REGEX = re.compile(r"Infected files:\s*(\d+)", re.IGNORECASE)


def resolve_clamscan_binary(configured_path: str = "") -> str | None:
    if configured_path and Path(configured_path).exists():
        return configured_path
    settings = get_settings()
    if settings.clamscan_bin and Path(settings.clamscan_bin).exists():
        return settings.clamscan_bin
    which_bin = shutil.which("clamscan") or shutil.which("clamdscan")
    if which_bin:
        return which_bin
    candidates = [
        Path(os.getenv("LOCALAPPDATA", "")) / "Programs" / "ClamAV" / "clamscan.exe",
        Path("C:/Program Files/ClamAV/clamscan.exe"),
        Path("/usr/bin/clamscan"),
    ]
    for cand in candidates:
        if cand.exists():
            return str(cand)
    return None


def resolve_clamav_database_dir(clamscan_bin: str | None) -> Path | None:
    env_db = os.getenv("SERVERPULSE_CLAMAV_DB_DIR", "").strip()
    if env_db and Path(env_db).is_dir():
        return Path(env_db)
    candidates: list[Path] = []
    if clamscan_bin:
        bin_dir = Path(clamscan_bin).resolve().parent
        candidates.extend([bin_dir / "database", bin_dir / "db"])
    candidates.extend(
        [
            Path(os.getenv("LOCALAPPDATA", "")) / "Programs" / "ClamAV" / "database",
            Path("C:/ProgramData/ClamAV/db"),
            Path("C:/Program Files/ClamAV/database"),
            Path("/var/lib/clamav"),
        ]
    )
    for cand in candidates:
        if cand.is_dir() and any(
            f.suffix.lower() in (".cvd", ".cld", ".hdb", ".ndb", ".yar") for f in cand.iterdir() if f.is_file()
        ):
            return cand
    return None


def get_clamav_engine_status() -> dict[str, Any]:
    binary = resolve_clamscan_binary()
    if not binary:
        return {
            "available": False,
            "definitions_ready": False,
            "binary": None,
            "version": None,
            "database_dir": None,
            "requirement": "Install ClamAV (clamscan) and initialize signature definitions via freshclam.",
        }
    version_text = None
    try:
        proc = subprocess.run(
            [binary, "--version"],
            capture_output=True,
            text=True,
            timeout=5,
            check=False,
        )
        version_text = (proc.stdout or proc.stderr).strip().splitlines()[0] if (proc.stdout or proc.stderr) else None
    except Exception:
        version_text = None

    db_dir = resolve_clamav_database_dir(binary)
    return {
        "available": True,
        "definitions_ready": db_dir is not None,
        "binary": binary,
        "version": version_text,
        "database_dir": str(db_dir) if db_dir else None,
        "requirement": (
            None
            if db_dir is not None
            else "ClamAV binary is installed, but virus signature database (.cvd/.cld) is not initialized yet. Run freshclam."
        ),
    }


def execute_clamav_scan(
    scan_type: str,
    target_path: str | None = None,
    device_id: str | None = None,
) -> dict[str, Any]:
    default_quick_dir = PROJECT_ROOT / "agent"
    resolved_target = Path(target_path).resolve() if target_path else default_quick_dir.resolve()
    now = utc_now_iso()
    engine = get_clamav_engine_status()

    if not resolved_target.exists():
        raise FileNotFoundError(f"Scan target path does not exist: {resolved_target}")

    if not engine["available"] or not engine["definitions_ready"]:
        reason = engine["requirement"] or "ClamAV engine or signature database is unavailable."
        with db_transaction() as conn:
            cur = conn.execute(
                """
                INSERT INTO security_scans (
                    device_id, scan_type, target_path, scanner_engine, scanner_available,
                    status, progress_percent, files_scanned, infected_count,
                    started_at, completed_at, error_message
                ) VALUES (?, ?, ?, 'ClamAV', 0, 'unavailable', 0, 0, 0, ?, ?, ?)
                """,
                (device_id, scan_type, str(resolved_target), now, now, reason),
            )
            scan_id = cur.lastrowid
            row = dict(conn.execute("SELECT * FROM security_scans WHERE id = ?", (scan_id,)).fetchone())
        row["findings"] = []
        return row

    with db_transaction() as conn:
        cur = conn.execute(
            """
            INSERT INTO security_scans (
                device_id, scan_type, target_path, scanner_engine, scanner_available,
                status, progress_percent, files_scanned, infected_count, started_at
            ) VALUES (?, ?, ?, ?, 1, 'running', 15, 0, 0, ?)
            """,
            (device_id, scan_type, str(resolved_target), engine["version"] or "ClamAV", now),
        )
        scan_id = cur.lastrowid

    cmd = [
        engine["binary"],
        "-r",
        f"--database={engine['database_dir']}",
        str(resolved_target),
    ]

    try:
        proc = subprocess.run(
            cmd,
            capture_output=True,
            text=True,
            timeout=300,
            check=False,
        )
    except Exception as exc:
        err_now = utc_now_iso()
        with db_transaction() as conn:
            conn.execute(
                """
                UPDATE security_scans
                SET status = 'failed', progress_percent = 100, completed_at = ?, error_message = ?
                WHERE id = ?
                """,
                (err_now, str(exc), scan_id),
            )
            row = dict(conn.execute("SELECT * FROM security_scans WHERE id = ?", (scan_id,)).fetchone())
        row["findings"] = []
        return row

    stdout = proc.stdout or ""
    stderr = proc.stderr or ""
    done_at = utc_now_iso()

    # ClamAV official exit codes: 0 = no virus found, 1 = virus(es) found, 2 = error
    if proc.returncode not in (0, 1):
        with db_transaction() as conn:
            conn.execute(
                """
                UPDATE security_scans
                SET status = 'failed', progress_percent = 100, completed_at = ?,
                    raw_summary = ?, error_message = ?
                WHERE id = ?
                """,
                (done_at, stdout[-2000:], (stderr or stdout)[-800:] or f"clamscan exited with code {proc.returncode}", scan_id),
            )
            row = dict(conn.execute("SELECT * FROM security_scans WHERE id = ?", (scan_id,)).fetchone())
        row["findings"] = []
        return row

    findings_to_store: list[tuple[str, str]] = []
    for raw_line in stdout.splitlines():
        line = raw_line.strip()
        match = FOUND_REGEX.match(line)
        if match:
            findings_to_store.append((match.group("path").strip(), match.group("threat").strip()))

    scanned_match = SCANNED_FILES_REGEX.search(stdout)
    infected_match = INFECTED_FILES_REGEX.search(stdout)
    files_scanned = int(scanned_match.group(1)) if scanned_match else 0
    infected_count = int(infected_match.group(1)) if infected_match else len(findings_to_store)

    with db_transaction() as conn:
        conn.execute(
            """
            UPDATE security_scans
            SET status = 'completed', progress_percent = 100,
                files_scanned = ?, infected_count = ?, completed_at = ?, raw_summary = ?
            WHERE id = ?
            """,
            (files_scanned, infected_count, done_at, stdout[-3000:], scan_id),
        )
        for fpath, threat in findings_to_store:
            conn.execute(
                """
                INSERT INTO security_findings (scan_id, file_path, threat_name, action_status, detected_at)
                VALUES (?, ?, ?, 'pending_review', ?)
                """,
                (scan_id, fpath, threat, done_at),
            )

        if infected_count > 0:
            conn.execute(
                """
                INSERT INTO alerts (
                    device_id, rule_key, severity, title, message,
                    metric_value, threshold_value, status, triggered_at
                ) VALUES (?, 'security_detection', 'critical', ?, ?, ?, 1.0, 'open', ?)
                """,
                (
                    device_id,
                    f"ClamAV Detected {infected_count} Threat(s)",
                    f"Scan #{scan_id} on '{resolved_target}' reported {infected_count} infected file(s) awaiting operator review.",
                    float(infected_count),
                    done_at,
                ),
            )

        conn.execute(
            """
            INSERT INTO audit_events (device_id, event_type, severity, summary, created_at)
            VALUES (?, 'clamav_scan_completed', ?, ?, ?)
            """,
            (
                device_id,
                "critical" if infected_count > 0 else "info",
                f"ClamAV {scan_type} scan #{scan_id} scanned {files_scanned} files ({infected_count} detections).",
                done_at,
            ),
        )
        scan_row = dict(conn.execute("SELECT * FROM security_scans WHERE id = ?", (scan_id,)).fetchone())
        finding_rows = [
            dict(r)
            for r in conn.execute("SELECT * FROM security_findings WHERE scan_id = ? ORDER BY id ASC", (scan_id,)).fetchall()
        ]

    scan_row["findings"] = finding_rows
    return scan_row


def review_security_finding(finding_id: int, action: str, actor: str) -> dict[str, Any]:
    settings = get_settings()
    now = utc_now_iso()
    with db_transaction() as conn:
        row = conn.execute("SELECT * FROM security_findings WHERE id = ?", (finding_id,)).fetchone()
        if row is None:
            raise LookupError(f"Finding #{finding_id} not found.")
        finding = dict(row)

        if action == "ignore":
            conn.execute(
                "UPDATE security_findings SET action_status = 'ignored', reviewed_at = ? WHERE id = ?",
                (now, finding_id),
            )
        elif action == "quarantine":
            src = Path(finding["file_path"])
            if not src.exists():
                raise FileNotFoundError(f"Detected file is no longer at original path: {src}")
            qdir = settings.quarantine_dir.resolve()
            qdir.mkdir(parents=True, exist_ok=True)
            dest = qdir / f"finding_{finding_id}_{src.name}.quarantined"
            shutil.move(str(src), str(dest))
            conn.execute(
                """
                UPDATE security_findings
                SET action_status = 'quarantined', quarantine_path = ?, reviewed_at = ?
                WHERE id = ?
                """,
                (str(dest), now, finding_id),
            )
        elif action == "restore":
            qpath_str = finding.get("quarantine_path")
            if not qpath_str or not Path(qpath_str).exists():
                raise FileNotFoundError("Quarantined file archive does not exist.")
            orig = Path(finding["file_path"])
            orig.parent.mkdir(parents=True, exist_ok=True)
            shutil.move(qpath_str, str(orig))
            conn.execute(
                """
                UPDATE security_findings
                SET action_status = 'restored', quarantine_path = NULL, reviewed_at = ?
                WHERE id = ?
                """,
                (now, finding_id),
            )
        else:
            raise ValueError(f"Unsupported finding review action: {action}")

        conn.execute(
            """
            INSERT INTO audit_events (event_type, severity, summary, created_at)
            VALUES ('security_finding_reviewed', 'warning', ?, ?)
            """,
            (f"Operator '{actor}' applied action '{action}' on finding #{finding_id} ({finding['threat_name']}).", now),
        )
        updated = dict(conn.execute("SELECT * FROM security_findings WHERE id = ?", (finding_id,)).fetchone())
    return updated
