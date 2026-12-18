"""Integration Test: End-to-End Agent Enrollment, Live Snapshot Ingestion, WebSocket Broadcast & Dashboard."""

from __future__ import annotations

from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from agent.serverpulse_agent.collectors.system_collector import SystemTelemetryCollector


@pytest.fixture()
def app_client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    db_file = tmp_path / "integration_m2.db"
    monkeypatch.setenv("SERVERPULSE_DB_PATH", str(db_file))
    monkeypatch.setenv("SERVERPULSE_JWT_SECRET", "int-test-secret-not-for-production-32b!")
    monkeypatch.setenv("SERVERPULSE_ENROLLMENT_KEY", "int-enroll-key")

    from backend.app.main import create_app

    app = create_app()
    with TestClient(app) as client:
        yield client


def test_live_websocket_broadcast_on_real_collector_heartbeat(app_client: TestClient):
    setup = app_client.post(
        "/api/v1/auth/setup",
        json={"username": "wajahat", "password": "SecureDevPassword123!", "full_name": "Wajahat"},
    )
    jwt_token = setup.json()["access_token"]

    collector = SystemTelemetryCollector()
    profile = collector.get_static_hardware_profile()

    reg = app_client.post(
        "/api/v1/devices/register",
        headers={"X-Enrollment-Key": "int-enroll-key"},
        json={"name": "Integration-Host", **profile, "mode": "hybrid", "is_local": True},
    )
    assert reg.status_code == 201
    agent_token = reg.json()["agent_token"]
    device_id = reg.json()["device"]["id"]

    snapshot = collector.collect_full_snapshot(cpu_sample_interval=0.05)

    with app_client.websocket_connect("/ws/live") as ws:
        hb = app_client.post(
            "/api/v1/agent/heartbeat",
            headers={"X-Agent-Token": agent_token},
            json=snapshot,
        )
        assert hb.status_code == 200
        ws_msg = ws.receive_json()
        assert ws_msg["event"] == "heartbeat"
        assert ws_msg["data"]["device_id"] == device_id

    ov = app_client.get(
        "/api/v1/overview",
        headers={"Authorization": f"Bearer {jwt_token}"},
    ).json()
    assert ov["summary"]["online_devices"] == 1
    assert ov["devices"][0]["id"] == device_id
    assert ov["devices"][0]["status"] == "online"
