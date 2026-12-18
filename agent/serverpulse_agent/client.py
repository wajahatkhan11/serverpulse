"""HTTP client and runner loop for the ServerPulse Host Monitoring Agent."""

from __future__ import annotations

import logging
import time
from typing import Any

import httpx

from agent.serverpulse_agent import __version__
from agent.serverpulse_agent.collectors.system_collector import SystemTelemetryCollector

logger = logging.getLogger("serverpulse.agent")


class ServerPulseAgentClient:
    def __init__(
        self,
        server_url: str,
        agent_token: str | None = None,
        enrollment_key: str | None = None,
        device_name: str | None = None,
        mode: str = "agent",
        timeout_seconds: float = 10.0,
    ) -> None:
        self.server_url = server_url.rstrip("/")
        self.agent_token = agent_token
        self.enrollment_key = enrollment_key
        self.device_name = device_name
        self.mode = mode
        self.timeout_seconds = timeout_seconds
        self.collector = SystemTelemetryCollector()

    def enroll_if_needed(self) -> str:
        if self.agent_token:
            return self.agent_token
        if not self.enrollment_key:
            raise RuntimeError("Either SERVERPULSE_AGENT_TOKEN or SERVERPULSE_ENROLLMENT_KEY is required.")
        profile = self.collector.get_static_hardware_profile()
        payload = {
            "name": self.device_name or profile["hostname"],
            **profile,
            "agent_version": __version__,
            "mode": self.mode,
            "is_local": self.mode in ("standalone", "hybrid"),
        }
        with httpx.Client(timeout=self.timeout_seconds) as client:
            res = client.post(
                f"{self.server_url}/api/v1/devices/register",
                headers={"X-Enrollment-Key": self.enrollment_key},
                json=payload,
            )
            res.raise_for_status()
            body = res.json()
            self.agent_token = body["agent_token"]
            logger.info("Enrolled host '%s' as device %s", payload["name"], body["device"]["id"])
            return self.agent_token

    def send_heartbeat_once(self) -> dict[str, Any]:
        token = self.enroll_if_needed()
        snapshot = self.collector.collect_full_snapshot()
        snapshot["agent_version"] = __version__
        with httpx.Client(timeout=self.timeout_seconds) as client:
            res = client.post(
                f"{self.server_url}/api/v1/agent/heartbeat",
                headers={"X-Agent-Token": token},
                json=snapshot,
            )
            res.raise_for_status()
            return res.json()

    def run_forever(self, interval_seconds: float = 5.0) -> None:
        logger.info("Starting ServerPulse host agent targeting %s (interval=%.1fs)", self.server_url, interval_seconds)
        while True:
            try:
                result = self.send_heartbeat_once()
                logger.info(
                    "Heartbeat stored for device=%s (alerts_triggered=%s)",
                    result.get("device_id"),
                    result.get("alerts_triggered", 0),
                )
            except Exception as exc:
                logger.error("Agent heartbeat failed: %s", exc)
            time.sleep(max(1.0, interval_seconds))
