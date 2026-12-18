"""Physical drive inventory and Smartmontools (smartctl) health collector.

Strictly distinguishes logical filesystem usage from physical drive SMART attributes.
Never fabricates SMART values. Explicitly explains privilege requirements when smartctl
is missing or lacks raw disk IOCTL elevation.
"""

from __future__ import annotations

import json
import os
import platform
import shutil
import subprocess
from pathlib import Path
from typing import Any

import psutil


def resolve_smartctl_binary(configured_path: str = "") -> str | None:
    if configured_path and Path(configured_path).exists():
        return configured_path
    env_bin = os.getenv("SERVERPULSE_SMARTCTL_BIN", "").strip()
    if env_bin and Path(env_bin).exists():
        return env_bin
    which_bin = shutil.which("smartctl")
    if which_bin:
        return which_bin
    candidates = [
        Path(os.getenv("LOCALAPPDATA", "")) / "Programs" / "smartmontools" / "bin" / "smartctl.exe",
        Path(os.getenv("LOCALAPPDATA", "")) / "Programs" / "smartmontools" / "smartctl.exe",
        Path("C:/Program Files/smartmontools/bin/smartctl.exe"),
        Path("/usr/sbin/smartctl"),
    ]
    for cand in candidates:
        if cand.exists():
            return str(cand)
    return None


def _parse_smartctl_json(drive_id: str, data: dict[str, Any]) -> dict[str, Any]:
    exit_status = int(data.get("smartctl", {}).get("exit_status", 0))
    messages = [m.get("string", "") for m in data.get("smartctl", {}).get("messages", [])]
    msg_joined = "; ".join(m for m in messages if m)

    model = data.get("model_name") or data.get("scsi_model_name")
    serial = data.get("serial_number")
    capacity = (data.get("user_capacity") or {}).get("bytes")
    rot_rate = data.get("rotation_rate")
    protocol = (data.get("device") or {}).get("protocol", "")
    if protocol == "NVMe" or rot_rate == 0:
        media_type = "NVMe SSD" if protocol == "NVMe" else "SSD"
    elif isinstance(rot_rate, int) and rot_rate > 0:
        media_type = f"HDD ({rot_rate} RPM)"
    else:
        media_type = protocol or None

    smart_passed = (data.get("smart_status") or {}).get("passed")
    temp = (data.get("temperature") or {}).get("current")
    poh = (data.get("power_on_time") or {}).get("hours")

    ssd_pct_used = None
    reallocated = None
    pending = None
    uncorrectable = None
    bytes_read = None
    bytes_written = None

    nvme_log = data.get("nvme_smart_health_information_log") or {}
    if nvme_log:
        if "percentage_used" in nvme_log:
            ssd_pct_used = float(nvme_log["percentage_used"])
        if "media_errors" in nvme_log:
            uncorrectable = int(nvme_log["media_errors"])
        if "data_units_read" in nvme_log:
            bytes_read = int(nvme_log["data_units_read"]) * 512000
        if "data_units_written" in nvme_log:
            bytes_written = int(nvme_log["data_units_written"]) * 512000

    ata_table = ((data.get("ata_smart_attributes") or {}).get("table")) or []
    for attr in ata_table:
        aid = attr.get("id")
        raw_val = (attr.get("raw") or {}).get("value")
        if raw_val is None:
            continue
        if aid == 5:
            reallocated = int(raw_val)
        elif aid == 197:
            pending = int(raw_val)
        elif aid == 198:
            uncorrectable = int(raw_val)
        elif aid in (231, 233) and ssd_pct_used is None:
            val = attr.get("value")
            if isinstance(val, (int, float)) and 0 <= val <= 100:
                ssd_pct_used = round(100.0 - float(val), 1)

    has_smart_data = smart_passed is not None or temp is not None or poh is not None
    perm_note = None
    if not has_smart_data and (exit_status != 0 or "denied" in msg_joined.lower() or "failed" in msg_joined.lower()):
        perm_note = (
            msg_joined
            or "smartctl requires Administrator/root privileges for raw SMART IOCTL passthrough."
        )

    status_text = (
        "PASSED"
        if smart_passed is True
        else "FAILED"
        if smart_passed is False
        else "Privilege Required"
        if perm_note
        else "Unavailable"
    )

    return {
        "drive_identifier": drive_id,
        "model": model,
        "serial_number": serial,
        "media_type": media_type,
        "capacity_bytes": int(capacity) if capacity is not None else None,
        "smart_available": bool(has_smart_data),
        "smart_healthy": smart_passed,
        "smart_status_text": status_text,
        "temperature_celsius": float(temp) if temp is not None else None,
        "power_on_hours": int(poh) if poh is not None else None,
        "ssd_percent_used": ssd_pct_used,
        "reallocated_sectors": reallocated,
        "pending_sectors": pending,
        "uncorrectable_errors": uncorrectable,
        "total_bytes_read": bytes_read,
        "total_bytes_written": bytes_written,
        "source_tool": "smartctl",
        "permission_note": perm_note,
    }


def _collect_windows_physical_disks_fallback(note_reason: str) -> list[dict[str, Any]]:
    ps_cmd = (
        "Get-PhysicalDisk -ErrorAction SilentlyContinue | "
        "Select-Object DeviceId, FriendlyName, SerialNumber, MediaType, HealthStatus, Size | "
        "ConvertTo-Json -Compress"
    )
    io_counters = psutil.disk_io_counters(perdisk=False)
    drives: list[dict[str, Any]] = []
    try:
        proc = subprocess.run(
            ["powershell", "-NoProfile", "-NonInteractive", "-Command", ps_cmd],
            capture_output=True,
            text=True,
            timeout=6,
            check=False,
        )
        if proc.returncode == 0 and proc.stdout.strip():
            parsed = json.loads(proc.stdout.strip())
            items = parsed if isinstance(parsed, list) else [parsed]
            for idx, item in enumerate(items):
                health = str(item.get("HealthStatus") or "Unknown")
                is_healthy = True if health.lower() == "healthy" else (False if health.lower() == "unhealthy" else None)
                drives.append(
                    {
                        "drive_identifier": f"PhysicalDrive{item.get('DeviceId', idx)}",
                        "model": item.get("FriendlyName"),
                        "serial_number": (str(item.get("SerialNumber")).strip() if item.get("SerialNumber") else None),
                        "media_type": str(item.get("MediaType") or "Unknown"),
                        "capacity_bytes": int(item["Size"]) if item.get("Size") else None,
                        "smart_available": False,
                        "smart_healthy": is_healthy,
                        "smart_status_text": f"OS Health: {health}",
                        "temperature_celsius": None,
                        "power_on_hours": None,
                        "ssd_percent_used": None,
                        "reallocated_sectors": None,
                        "pending_sectors": None,
                        "uncorrectable_errors": None,
                        "total_bytes_read": int(io_counters.read_bytes) if io_counters and idx == 0 else None,
                        "total_bytes_written": int(io_counters.write_bytes) if io_counters and idx == 0 else None,
                        "source_tool": "Windows Storage API (Get-PhysicalDisk)",
                        "permission_note": note_reason,
                    }
                )
    except Exception:
        pass
    return drives


def collect_physical_drives(configured_smartctl: str = "") -> list[dict[str, Any]]:
    smartctl_bin = resolve_smartctl_binary(configured_smartctl)
    drives: list[dict[str, Any]] = []
    fallback_reason = (
        "smartctl is not installed; displaying OS physical disk health without fabricating SMART attributes."
    )

    if smartctl_bin:
        try:
            scan = subprocess.run(
                [smartctl_bin, "--scan", "-j"],
                capture_output=True,
                text=True,
                timeout=6,
                check=False,
            )
            scan_data = json.loads(scan.stdout) if scan.stdout.strip() else {}
            devices = scan_data.get("devices") or []
            for dev in devices:
                dev_name = dev.get("name")
                if not dev_name:
                    continue
                detail_proc = subprocess.run(
                    [smartctl_bin, "-a", "-j", dev_name],
                    capture_output=True,
                    text=True,
                    timeout=8,
                    check=False,
                )
                if detail_proc.stdout.strip():
                    detail_json = json.loads(detail_proc.stdout)
                    parsed = _parse_smartctl_json(dev_name, detail_json)
                    if parsed.get("model") or parsed.get("smart_available"):
                        drives.append(parsed)
                    elif parsed.get("permission_note"):
                        fallback_reason = (
                            f"smartctl executed ({Path(smartctl_bin).name}), but raw SMART registers require "
                            f"Administrator/root elevation: {parsed['permission_note']}"
                        )
        except Exception as exc:
            fallback_reason = f"smartctl probe encountered error: {exc}"

    if not drives and platform.system() == "Windows":
        drives = _collect_windows_physical_disks_fallback(fallback_reason)

    return drives
