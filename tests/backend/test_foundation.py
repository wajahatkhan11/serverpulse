"""Milestone 1 Backend Foundation Automated Tests.

Verifies:
- SQLite migration execution, schema versioning, WAL mode, and foreign key enforcement
- Bootstrap admin setup & JWT authentication / RBAC
- Honest empty-state overview (zero fabricated statistics)
- Device registration, token hashing, detail lookup, and cascading deletion
- Platform operating mode & alert threshold updates
- Live health check (/api/v1/health) & Prometheus scrape metrics (/metrics)
"""

from __future__ import annotations

import os
from pathlib import Path

import pytest
from fastapi.testclient import TestClient


@pytest.fixture()
def client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    db_file = tmp_path / "test_serverpulse.db"
    monkeypatch.setenv("SERVERPULSE_DB_PATH", str(db_file))
    monkeypatch.setenv("SERVERPULSE_JWT_SECRET", "test-secret-not-for-production-32bytes!!")
    monkeypatch.setenv("SERVERPULSE_ENROLLMENT_KEY", "test-enrollment-key")
    monkeypatch.setenv("SERVERPULSE_BOOTSTRAP_ADMIN_USER", "")
    monkeypatch.setenv("SERVERPULSE_BOOTSTRAP_ADMIN_PASSWORD", "")

    from backend.app.main import create_app

    app = create_app()
    with TestClient(app) as test_client:
        yield test_client


def test_health_and_sqlite_migration_baseline(client: TestClient):
    res = client.get("/api/v1/health")
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "healthy"
    assert body["application"] == "ServerPulse"
    assert body["database"]["engine"] == "sqlite3"
    assert body["database"]["schema_version"] >= 1
    assert body["database"]["foreign_keys_enabled"] is True
    assert body["database"]["journal_mode"] == "wal"
    assert body["fleet"]["registered_devices"] == 0


def test_prometheus_metrics_exposed(client: TestClient):
    res = client.get("/metrics")
    assert res.status_code == 200
    text = res.text
    assert "serverpulse_registered_devices_total 0.0" in text
    assert "serverpulse_sqlite_schema_version 1.0" in text
    assert "serverpulse_backend_process_memory_rss_bytes" in text


def test_auth_setup_login_and_empty_overview(client: TestClient):
    # Initially uninitialized
    status_res = client.get("/api/v1/auth/status")
    assert status_res.status_code == 200
    assert status_res.json()["initialized"] is False

    # Overview requires authentication
    unauth = client.get("/api/v1/overview")
    assert unauth.status_code == 401

    # Bootstrap initial admin account
    setup_res = client.post(
        "/api/v1/auth/setup",
        json={"username": "wajahat", "password": "SecureDevPassword123!", "full_name": "Wajahat"},
    )
    assert setup_res.status_code == 201
    token = setup_res.json()["access_token"]
    assert setup_res.json()["user"]["username"] == "wajahat"

    # Second setup call must fail with 409 Conflict
    dup_res = client.post(
        "/api/v1/auth/setup",
        json={"username": "intruder", "password": "SecureDevPassword123!", "full_name": "Intruder"},
    )
    assert dup_res.status_code == 409

    # Login with valid credentials
    login_res = client.post(
        "/api/v1/auth/login",
        json={"username": "wajahat", "password": "SecureDevPassword123!"},
    )
    assert login_res.status_code == 200
    assert login_res.json()["access_token"]

    # Login with wrong password fails
    bad_login = client.post(
        "/api/v1/auth/login",
        json={"username": "wajahat", "password": "WrongPassword"},
    )
    assert bad_login.status_code == 401

    # Empty installation overview must NOT invent fake metrics
    headers = {"Authorization": f"Bearer {token}"}
    ov_res = client.get("/api/v1/overview", headers=headers)
    assert ov_res.status_code == 200
    ov = ov_res.json()
    assert ov["is_empty_installation"] is True
    assert ov["summary"]["total_devices"] == 0
    assert ov["summary"]["cpu_utilization_percent"] is None
    assert ov["summary"]["ram_utilization_percent"] is None


def test_device_registration_and_settings_update(client: TestClient):
    setup = client.post(
        "/api/v1/auth/setup",
        json={"username": "wajahat", "password": "SecureDevPassword123!", "full_name": "Wajahat"},
    )
    token = setup.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    # Register device
    reg_res = client.post(
        "/api/v1/devices/register",
        headers=headers,
        json={
            "name": "Wajahat-Workstation",
            "hostname": "WAJAHAT-WIN11",
            "os_name": "Windows 11",
            "cpu_model": "Intel Core i9-14900HX",
            "cpu_cores": 24,
            "cpu_threads": 32,
            "total_ram_bytes": 16890322944,
            "mode": "hybrid",
            "is_local": True,
        },
    )
    assert reg_res.status_code == 201
    reg_body = reg_res.json()
    device_id = reg_body["device"]["id"]
    assert reg_body["agent_token"].startswith("sp_agent_")
    assert "token_hash" not in reg_body["device"]

    # Detail lookup
    detail_res = client.get(f"/api/v1/devices/{device_id}", headers=headers)
    assert detail_res.status_code == 200
    assert detail_res.json()["device"]["hostname"] == "WAJAHAT-WIN11"

    # Settings & alert rule update
    settings_res = client.get("/api/v1/settings", headers=headers)
    assert settings_res.status_code == 200
    assert len(settings_res.json()["alert_rules"]) >= 6

    mode_res = client.put("/api/v1/settings/mode", headers=headers, json={"operating_mode": "hybrid"})
    assert mode_res.status_code == 200
    assert mode_res.json()["operating_mode"] == "hybrid"

    rule_res = client.put(
        "/api/v1/settings/alert-rules/high_cpu",
        headers=headers,
        json={"threshold": 80.0, "enabled": True, "severity": "warning", "cooldown_seconds": 90},
    )
    assert rule_res.status_code == 200
    assert rule_res.json()["rule"]["threshold"] == 80.0

    # Delete device
    del_res = client.delete(f"/api/v1/devices/{device_id}", headers=headers)
    assert del_res.status_code == 200
    assert client.get(f"/api/v1/devices/{device_id}", headers=headers).status_code == 404


def test_jwt_remains_stable_without_env_secret(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    """Regression test: login -> /api/v1/overview must succeed when SERVERPULSE_JWT_SECRET is unset."""
    monkeypatch.setenv("SERVERPULSE_DB_PATH", str(tmp_path / "no_env_secret.db"))
    monkeypatch.delenv("SERVERPULSE_JWT_SECRET", raising=False)

    from backend.app.main import create_app

    with TestClient(create_app()) as test_client:
        setup = test_client.post(
            "/api/v1/auth/setup",
            json={"username": "wajahat", "password": "SecureDevPassword123!", "full_name": "Wajahat"},
        )
        assert setup.status_code == 201
        token = setup.json()["access_token"]
        me = test_client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {token}"})
        assert me.status_code == 200
        assert me.json()["user"]["username"] == "wajahat"

        # Sign Up a second user via /api/v1/auth/register
        signup = test_client.post(
            "/api/v1/auth/register",
            json={"username": "student2", "password": "StudentPassword123!", "full_name": "Student Two"},
        )
        assert signup.status_code == 201
        assert signup.json()["user"]["role"] == "operator"

        # Duplicate username signup must return 409 Conflict
        dup = test_client.post(
            "/api/v1/auth/register",
            json={"username": "student2", "password": "StudentPassword123!", "full_name": "Duplicate"},
        )
        assert dup.status_code == 409
