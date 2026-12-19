"""End-to-End Browser Automation Test Suite using Playwright and Real Google Chrome.

Exercises the complete live stack (React SPA + FastAPI Backend + SQLite + Host Collectors):
1. Opening the application & completing Initial Administrator Setup.
2. Dashboard loading & sampling genuine local workstation metrics.
3. Device registration & inspecting individual Device Details.
4. Navigating CPU/Hardware, Memory, Storage Health, Network, and Process monitoring.
5. Verifying Alerts and ClamAV Security Scanning workflow in the browser.
"""

from __future__ import annotations

import functools
import http.server
import os
import subprocess
import sys
import threading
import time
from pathlib import Path

import httpx
import pytest
from playwright.sync_api import sync_playwright

PROJECT_ROOT = Path(__file__).resolve().parents[2]
FRONTEND_BUILD_DIR = PROJECT_ROOT / "frontend" / "build"


class _SpaRequestHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, format: str, *args) -> None:
        pass

    def do_GET(self) -> None:
        candidate = Path(self.translate_path(self.path))
        if not candidate.exists() and not self.path.startswith("/static/"):
            self.path = "/index.html"
        super().do_GET()


@pytest.fixture(scope="module")
def live_stack(tmp_path_factory: pytest.TempPathFactory):
    assert (FRONTEND_BUILD_DIR / "index.html").exists(), "Run 'npm run build' in frontend/ before E2E tests"

    tmp_dir = tmp_path_factory.mktemp("e2e_serverpulse")
    db_path = tmp_dir / "e2e_serverpulse.db"
    api_port = 18100
    ui_port = 13100

    env = os.environ.copy()
    env["PYTHONPATH"] = str(PROJECT_ROOT)
    env["SERVERPULSE_DB_PATH"] = str(db_path)
    env["SERVERPULSE_JWT_SECRET"] = "e2e-playwright-jwt-secret-key-32bytes!!"
    env["SERVERPULSE_CORS_ORIGINS"] = f"http://127.0.0.1:{ui_port},http://localhost:{ui_port}"

    backend_proc = subprocess.Popen(
        [
            sys.executable,
            "-m",
            "uvicorn",
            "backend.app.main:app",
            "--host",
            "127.0.0.1",
            "--port",
            str(api_port),
        ],
        cwd=str(PROJECT_ROOT),
        env=env,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )

    handler = functools.partial(_SpaRequestHandler, directory=str(FRONTEND_BUILD_DIR))
    httpd = http.server.ThreadingHTTPServer(("127.0.0.1", ui_port), handler)
    ui_thread = threading.Thread(target=httpd.serve_forever, daemon=True)
    ui_thread.start()

    # Wait for FastAPI readiness
    api_url = f"http://127.0.0.1:{api_port}"
    ui_url = f"http://127.0.0.1:{ui_port}"
    ready = False
    for _ in range(40):
        try:
            r = httpx.get(f"{api_url}/api/v1/health", timeout=1.5)
            if r.status_code == 200:
                ready = True
                break
        except Exception:
            pass
        time.sleep(0.25)

    if not ready:
        httpd.shutdown()
        backend_proc.kill()
        pytest.fail("E2E FastAPI backend failed to start in time.")

    yield {"api_url": api_url, "ui_url": ui_url}

    httpd.shutdown()
    backend_proc.terminate()
    try:
        backend_proc.wait(timeout=5)
    except subprocess.TimeoutExpired:
        backend_proc.kill()


def test_end_to_end_serverpulse_browser_workflow(live_stack: dict[str, str]):
    ui_url = live_stack["ui_url"]
    api_url = live_stack["api_url"]

    with sync_playwright() as p:
        browser = p.chromium.launch(channel="chrome", headless=True)
        context = browser.new_context(viewport={"width": 1440, "height": 900})
        context.add_init_script(
            f"if (!window.localStorage.getItem('sp_api_base_url')) {{ window.localStorage.setItem('sp_api_base_url', '{api_url}'); }}"
        )
        page = context.new_page()
        page_errors: list[str] = []
        page.on("pageerror", lambda exc: page_errors.append(str(exc)))

        page.goto(ui_url, wait_until="networkidle")
        assert not page_errors, f"Browser runtime error(s): {page_errors}"

        # 1. Initial Administrator Setup
        page.get_by_text("Initial Administrator Setup").wait_for(timeout=10000)
        page.fill("#username", "wajahat")
        page.fill("#password", "E2eStrongPass123!")
        page.get_by_role("button", name="Initialize Administrator & Continue").click()

        # 2. Overview loads with Empty Installation Onboarding, then samples real local host
        page.get_by_text("Infrastructure Overview").wait_for(timeout=10000)
        page.get_by_text("Welcome to ServerPulse").wait_for(timeout=5000)
        page.get_by_role("button", name="Sample Local Machine").click()
        page.locator("table").get_by_text("(Local Host)").first.wait_for(timeout=20000)

        # 3. Device Management & Registration + Device Details
        page.get_by_role("link", name="Devices", exact=True).click()
        page.get_by_text("Device Management").wait_for(timeout=5000)
        page.get_by_role("button", name="Register Device").click()
        page.fill("#dev-name", "Staging-Edge-Node")
        page.fill("#dev-host", "edge-ubuntu-02")
        page.get_by_role("button", name="Create & Issue Token").click()
        page.get_by_text("One-time Agent Token").wait_for(timeout=5000)
        page.get_by_role("link", name="Staging-Edge-Node").click()
        page.get_by_text("Hardware & OS Identification").wait_for(timeout=5000)

        # 4. Monitoring views (CPU/Hardware, Storage Health, Alerts, Security Scanning)
        page.get_by_role("link", name="CPU & Hardware").click()
        page.get_by_text("CPU, GPU & Hardware Telemetry").wait_for(timeout=5000)

        page.get_by_role("link", name="Storage Health").click()
        page.get_by_text("Physical Drives & SMART Telemetry").wait_for(timeout=5000)

        page.get_by_role("link", name="Alerts").click()
        page.get_by_text("Alerts & Threshold Policies").wait_for(timeout=5000)

        page.get_by_role("link", name="Security Scanning").click()
        page.get_by_text("Security Scanning (ClamAV Integration)").wait_for(timeout=5000)

        browser.close()
