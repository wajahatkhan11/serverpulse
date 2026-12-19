"""Milestone 3 Hardware, Process, Alert Lifecycle, History, and ClamAV Security Tests."""

from __future__ import annotations

import subprocess
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from agent.serverpulse_agent.collectors.smart_collector import (
    _parse_smartctl_json,
    collect_physical_drives,
)


@pytest.fixture()
def client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    db_file = tmp_path / "m3_serverpulse.db"
    q_dir = tmp_path / "quarantine"
    monkeypatch.setenv("SERVERPULSE_DB_PATH", str(db_file))
    monkeypatch.setenv("SERVERPULSE_QUARANTINE_DIR", str(q_dir))
    monkeypatch.setenv("SERVERPULSE_JWT_SECRET", "m3-test-secret-not-for-production-32bytes")

    from backend.app.main import create_app

    app = create_app()
    with TestClient(app) as test_client:
        yield test_client


def _bootstrap_headers(client: TestClient) -> dict[str, str]:
    res = client.post(
        "/api/v1/auth/setup",
        json={"username": "wajahat", "password": "SecureDevPassword123!", "full_name": "Wajahat"},
    )
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def test_smartctl_nvme_and_ata_json_parser_and_live_host_drives():
    sample_nvme = {
        "smartctl": {"exit_status": 0, "messages": []},
        "device": {"protocol": "NVMe"},
        "model_name": "SAMSUNG MZAL81T0HFLB-00BL2",
        "serial_number": "S777NF0X123456",
        "user_capacity": {"bytes": 1024209543168},
        "smart_status": {"passed": True},
        "temperature": {"current": 39},
        "power_on_time": {"hours": 1420},
        "nvme_smart_health_information_log": {
            "percentage_used": 2,
            "media_errors": 0,
            "data_units_read": 25000000,
            "data_units_written": 18000000,
        },
    }
    parsed = _parse_smartctl_json("/dev/nvme0", sample_nvme)
    assert parsed["smart_available"] is True
    assert parsed["smart_healthy"] is True
    assert parsed["media_type"] == "NVMe SSD"
    assert parsed["temperature_celsius"] == 39.0
    assert parsed["power_on_hours"] == 1420
    assert parsed["ssd_percent_used"] == 2.0
    assert parsed["uncorrectable_errors"] == 0
    assert parsed["total_bytes_read"] == 25000000 * 512000

    # Live physical drive probe on Windows host must return genuine drive without inventing SMART numbers
    import platform

    live_drives = collect_physical_drives()
    if platform.system() == "Windows":
        assert len(live_drives) >= 1
        assert live_drives[0]["model"]


def test_processes_connections_and_confirmed_termination(client: TestClient):
    headers = _bootstrap_headers(client)

    proc_res = client.get("/api/v1/processes?limit=30&sort_by=memory", headers=headers)
    assert proc_res.status_code == 200
    assert proc_res.json()["process_count"] >= 5

    conn_res = client.get("/api/v1/network/connections?limit=30", headers=headers)
    assert conn_res.status_code == 200
    assert "connections" in conn_res.json()

    # Spawn a harmless sleeping child Python process and test safe termination workflow
    dummy = subprocess.Popen([sys.executable, "-c", "import time; time.sleep(60)"])
    try:
        # Must reject termination without confirm=true
        no_confirm = client.post(
            f"/api/v1/processes/{dummy.pid}/terminate",
            headers=headers,
            json={"confirm": False},
        )
        assert no_confirm.status_code == 400

        # Confirmed termination succeeds
        term_res = client.post(
            f"/api/v1/processes/{dummy.pid}/terminate",
            headers=headers,
            json={"confirm": True},
        )
        assert term_res.status_code == 200
        assert term_res.json()["terminated"] is True
    finally:
        if dummy.poll() is None:
            dummy.kill()

    # Protected kernel PID must be rejected with 403
    prot = client.post("/api/v1/processes/4/terminate", headers=headers, json={"confirm": True})
    assert prot.status_code == 403


def test_alert_lifecycle_and_device_history_endpoint(client: TestClient):
    headers = _bootstrap_headers(client)

    # Trigger local host sample
    sync = client.post("/api/v1/agent/local/sync", headers=headers)
    assert sync.status_code == 200
    device_id = sync.json()["device_id"]

    # Lower high_ram threshold to 1% to trigger a genuine alert on next sync
    client.put(
        "/api/v1/settings/alert-rules/high_ram",
        headers=headers,
        json={"threshold": 1.0, "enabled": True, "severity": "warning", "cooldown_seconds": 0},
    )
    sync2 = client.post("/api/v1/agent/local/sync", headers=headers)
    assert sync2.status_code == 200
    assert sync2.json()["alerts_triggered"] >= 1

    alerts_list = client.get("/api/v1/alerts?alert_status=open", headers=headers).json()["alerts"]
    assert len(alerts_list) >= 1
    aid = alerts_list[0]["id"]

    ack = client.post(f"/api/v1/alerts/{aid}/acknowledge", headers=headers)
    assert ack.status_code == 200
    assert ack.json()["alert"]["status"] == "acknowledged"

    res = client.post(f"/api/v1/alerts/{aid}/resolve", headers=headers)
    assert res.status_code == 200
    assert res.json()["alert"]["status"] == "resolved"

    hist = client.get(f"/api/v1/devices/{device_id}/history?limit=60", headers=headers)
    assert hist.status_code == 200
    assert hist.json()["total_stored_readings"] >= 2


def test_clamav_honest_unavailable_and_quarantine_restore_workflow(
    client: TestClient,
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
):
    headers = _bootstrap_headers(client)

    # Force missing binary path to verify non-fabricated 'unavailable' status
    monkeypatch.setattr(
        "backend.app.services.clamav_service.resolve_clamscan_binary",
        lambda configured_path="": None,
    )
    scan_dir = tmp_path / "scan_target"
    scan_dir.mkdir()
    sample_file = scan_dir / "suspicious.txt"
    sample_file.write_text("benign test content", encoding="utf-8")

    unavail = client.post(
        "/api/v1/security/scans",
        headers=headers,
        json={"scan_type": "custom", "target_path": str(scan_dir)},
    )
    assert unavail.status_code == 200
    assert unavail.json()["status"] == "unavailable"

    # Insert a finding record to test non-destructive quarantine & restore workflow
    from backend.app.database import db_transaction, utc_now_iso

    now = utc_now_iso()
    with db_transaction() as conn:
        cur = conn.execute(
            """
            INSERT INTO security_findings (scan_id, file_path, threat_name, action_status, detected_at)
            VALUES (?, ?, 'Eicar-Test-Signature', 'pending_review', ?)
            """,
            (unavail.json()["id"], str(sample_file), now),
        )
        finding_id = cur.lastrowid

    q_res = client.post(
        f"/api/v1/security/findings/{finding_id}/action",
        headers=headers,
        json={"action": "quarantine"},
    )
    assert q_res.status_code == 200
    assert q_res.json()["finding"]["action_status"] == "quarantined"
    assert not sample_file.exists()

    r_res = client.post(
        f"/api/v1/security/findings/{finding_id}/action",
        headers=headers,
        json={"action": "restore"},
    )
    assert r_res.status_code == 200
    assert r_res.json()["finding"]["action_status"] == "restored"
    assert sample_file.exists()


def test_real_clamav_engine_scan_execution(
    client: TestClient,
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
):
    """Execute genuine installed ClamAV (clamscan) against a temporary clean directory."""
    from backend.app.services.clamav_service import get_clamav_engine_status

    engine = get_clamav_engine_status()
    assert engine["available"] is True, "ClamAV binary should be detected on host"
    assert engine["definitions_ready"] is True, "ClamAV virus definitions should be initialized"

    # Use bytecode.cvd in a lightweight temp db dir so clamscan engine startup completes in <2s during CI tests
    full_db = Path(engine["database_dir"])
    fast_db = tmp_path / "fast_clam_db"
    fast_db.mkdir()
    bytecode_file = full_db / "bytecode.cvd"
    if bytecode_file.exists():
        (fast_db / "bytecode.cvd").write_bytes(bytecode_file.read_bytes())
        monkeypatch.setenv("SERVERPULSE_CLAMAV_DB_DIR", str(fast_db))

    target_dir = tmp_path / "clean_docs"
    target_dir.mkdir()
    (target_dir / "readme.txt").write_text("Clean ServerPulse test artifact.", encoding="utf-8")

    headers = _bootstrap_headers(client)
    scan_res = client.post(
        "/api/v1/security/scans",
        headers=headers,
        json={"scan_type": "custom", "target_path": str(target_dir)},
    )
    assert scan_res.status_code == 200
    body = scan_res.json()
    assert body["status"] == "completed"
    assert body["scanner_available"] == 1
    assert body["files_scanned"] >= 1
    assert body["infected_count"] == 0
