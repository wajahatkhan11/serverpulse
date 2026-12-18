"""Milestone 2 Core Monitoring Automated Tests.

Verifies:
- Genuine OS/Hardware/GPU telemetry collector (SystemTelemetryCollector)
- Agent heartbeat authentication & SQLite persistence (metric_snapshots, storage_partitions, network_interfaces)
- Threshold alert generation and cooldown deduplication
- Standalone one-click local machine enrollment and sampling (/api/v1/agent/local/sync)
"""

from __future__ import annotations

from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from agent.serverpulse_agent.collectors.system_collector import SystemTelemetryCollector


@pytest.fixture()
def client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    db_file = tmp_path / "m2_serverpulse.db"
    monkeypatch.setenv("SERVERPULSE_DB_PATH", str(db_file))
    monkeypatch.setenv("SERVERPULSE_JWT_SECRET", "m2-test-secret-not-for-production-32bytes")
    monkeypatch.setenv("SERVERPULSE_ENROLLMENT_KEY", "m2-enroll-secret")

    from backend.app.main import create_app

    app = create_app()
    with TestClient(app) as test_client:
        yield test_client


def test_real_host_system_telemetry_collector():
    collector = SystemTelemetryCollector()
    snap = collector.collect_full_snapshot(cpu_sample_interval=0.05)

    hw = snap["hardware_profile"]
    metrics = snap["metrics"]

    assert hw["hostname"]
    assert hw["cpu_cores"] >= 1
    assert hw["total_ram_bytes"] > 1024 * 1024 * 100
    assert 0.0 <= metrics["cpu_percent"] <= 100.0
    assert 0.0 <= metrics["ram_percent"] <= 100.0
    assert metrics["ram_total_bytes"] == hw["total_ram_bytes"]
    assert metrics["process_count"] > 5
    assert len(snap["storage_partitions"]) >= 1
    assert len(snap["network_interfaces"]) >= 1


def test_agent_heartbeat_persistence_and_alert_deduplication(client: TestClient):
    setup = client.post(
        "/api/v1/auth/setup",
        json={"username": "wajahat", "password": "SecureDevPassword123!", "full_name": "Wajahat"},
    )
    user_token = setup.json()["access_token"]
    auth_headers = {"Authorization": f"Bearer {user_token}"}

    # Register remote agent via enrollment key
    reg = client.post(
        "/api/v1/devices/register",
        headers={"X-Enrollment-Key": "m2-enroll-secret"},
        json={
            "name": "DB-Node-01",
            "hostname": "ubuntu-db-01",
            "os_name": "Ubuntu 24.04 LTS",
            "mode": "agent",
        },
    )
    assert reg.status_code == 201
    device_id = reg.json()["device"]["id"]
    agent_token = reg.json()["agent_token"]

    # Reject heartbeat with invalid token
    bad_hb = client.post(
        "/api/v1/agent/heartbeat",
        headers={"X-Agent-Token": "invalid-token"},
        json={
            "metrics": {
                "cpu_percent": 15.0,
                "ram_total_bytes": 8589934592,
                "ram_used_bytes": 4294967296,
                "ram_available_bytes": 4294967296,
                "ram_percent": 50.0,
            }
        },
    )
    assert bad_hb.status_code == 401

    # Submit high-load heartbeat that breaches high_cpu (>=85) & critical_cpu (>=95)
    hb_payload = {
        "agent_version": "1.0.0",
        "hardware_profile": {
            "hostname": "ubuntu-db-01",
            "os_name": "Ubuntu 24.04 LTS",
            "ip_address": "10.0.10.25",
            "cpu_model": "AMD EPYC 7443P",
            "cpu_cores": 24,
            "cpu_threads": 48,
            "total_ram_bytes": 68719476736,
        },
        "metrics": {
            "uptime_seconds": 86400.0,
            "cpu_percent": 96.4,
            "cpu_freq_mhz": 3150.0,
            "ram_total_bytes": 68719476736,
            "ram_used_bytes": 34359738368,
            "ram_available_bytes": 34359738368,
            "ram_percent": 50.0,
            "storage_total_bytes": 500000000000,
            "storage_used_bytes": 200000000000,
            "storage_free_bytes": 300000000000,
            "storage_percent": 40.0,
            "net_upload_bps": 12500.0,
            "net_download_bps": 98000.0,
            "net_bytes_sent": 1024000,
            "net_bytes_recv": 4096000,
            "active_connections": 42,
            "process_count": 185,
        },
        "storage_partitions": [
            {
                "device_path": "/dev/nvme0n1p2",
                "mountpoint": "/",
                "fstype": "ext4",
                "total_bytes": 500000000000,
                "used_bytes": 200000000000,
                "free_bytes": 300000000000,
                "percent_used": 40.0,
            }
        ],
        "network_interfaces": [
            {
                "interface_name": "eth0",
                "ipv4_address": "10.0.10.25",
                "mac_address": "02:42:ac:11:00:02",
                "is_up": True,
                "speed_mbps": 10000,
                "bytes_sent": 1024000,
                "bytes_recv": 4096000,
                "upload_bps": 12500.0,
                "download_bps": 98000.0,
            }
        ],
    }

    hb1 = client.post(
        "/api/v1/agent/heartbeat",
        headers={"X-Agent-Token": agent_token},
        json=hb_payload,
    )
    assert hb1.status_code == 200
    assert hb1.json()["alerts_triggered"] == 2  # high_cpu + critical_cpu

    # Immediate second identical heartbeat must be deduplicated by cooldown
    hb2 = client.post(
        "/api/v1/agent/heartbeat",
        headers={"X-Agent-Token": agent_token},
        json=hb_payload,
    )
    assert hb2.status_code == 200
    assert hb2.json()["alerts_triggered"] == 0

    # Verify device detail & overview reflect genuine stored values
    detail = client.get(f"/api/v1/devices/{device_id}", headers=auth_headers).json()
    assert detail["device"]["status"] == "online"
    assert detail["device"]["cpu_model"] == "AMD EPYC 7443P"
    assert len(detail["history"]) == 2
    assert len(detail["storage_partitions"]) == 1
    assert len(detail["network_interfaces"]) == 1
    assert len(detail["alerts"]) == 2


def test_standalone_local_host_sync(client: TestClient):
    setup = client.post(
        "/api/v1/auth/setup",
        json={"username": "wajahat", "password": "SecureDevPassword123!", "full_name": "Wajahat"},
    )
    headers = {"Authorization": f"Bearer {setup.json()['access_token']}"}

    sync_res = client.post("/api/v1/agent/local/sync", headers=headers)
    assert sync_res.status_code == 200
    assert sync_res.json()["status"] == "recorded"

    ov = client.get("/api/v1/overview", headers=headers).json()
    assert ov["is_empty_installation"] is False
    assert ov["summary"]["total_devices"] == 1
    assert ov["summary"]["online_devices"] == 1
    assert ov["summary"]["cpu_utilization_percent"] is not None
    assert ov["summary"]["ram_utilization_percent"] is not None
