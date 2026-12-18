"""Prometheus instrumentation for ServerPulse application infrastructure metrics."""

from __future__ import annotations

import psutil
from prometheus_client import CONTENT_TYPE_LATEST, Counter, Gauge, Histogram, REGISTRY, generate_latest

HTTP_REQUESTS_TOTAL = Counter(
    "serverpulse_http_requests_total",
    "Total HTTP requests handled by ServerPulse FastAPI backend",
    ["method", "endpoint", "status_code"],
)

HTTP_REQUEST_DURATION_SECONDS = Histogram(
    "serverpulse_http_request_duration_seconds",
    "HTTP request duration in seconds for ServerPulse FastAPI backend",
    ["method", "endpoint"],
    buckets=(0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1.0, 2.5, 5.0),
)

REGISTERED_DEVICES_GAUGE = Gauge(
    "serverpulse_registered_devices_total",
    "Number of devices currently registered in ServerPulse SQLite store",
)

ONLINE_DEVICES_GAUGE = Gauge(
    "serverpulse_online_devices_total",
    "Number of registered devices with a recent heartbeat",
)

OPEN_ALERTS_GAUGE = Gauge(
    "serverpulse_open_alerts_total",
    "Number of unresolved alerts in ServerPulse",
)

BACKEND_PROCESS_CPU_PERCENT = Gauge(
    "serverpulse_backend_process_cpu_percent",
    "CPU utilization percent of the ServerPulse backend process",
)

BACKEND_PROCESS_MEMORY_BYTES = Gauge(
    "serverpulse_backend_process_memory_rss_bytes",
    "Resident set size memory in bytes of the ServerPulse backend process",
)

SCHEMA_VERSION_GAUGE = Gauge(
    "serverpulse_sqlite_schema_version",
    "Applied SQLite database schema migration version",
)


def refresh_runtime_gauges(total_devices: int, online_devices: int, open_alerts: int, schema_version: int) -> None:
    REGISTERED_DEVICES_GAUGE.set(total_devices)
    ONLINE_DEVICES_GAUGE.set(online_devices)
    OPEN_ALERTS_GAUGE.set(open_alerts)
    SCHEMA_VERSION_GAUGE.set(schema_version)
    proc = psutil.Process()
    BACKEND_PROCESS_CPU_PERCENT.set(proc.cpu_percent(interval=None))
    BACKEND_PROCESS_MEMORY_BYTES.set(proc.memory_info().rss)


def export_prometheus_metrics() -> tuple[bytes, str]:
    return generate_latest(REGISTRY), CONTENT_TYPE_LATEST
