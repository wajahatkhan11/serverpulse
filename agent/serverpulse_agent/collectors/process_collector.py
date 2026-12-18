"""Genuine OS Process, Service, and Active Socket inspection & safe process termination."""

from __future__ import annotations

import os
import platform
import subprocess
from datetime import datetime, timezone
from typing import Any

import psutil

PROTECTED_PROCESS_NAMES = {
    "system",
    "system idle process",
    "registry",
    "smss.exe",
    "csrss.exe",
    "wininit.exe",
    "services.exe",
    "lsass.exe",
    "winlogon.exe",
    "systemd",
    "init",
    "kthreadd",
}


def list_running_processes(limit: int = 100, sort_by: str = "memory") -> list[dict[str, Any]]:
    rows: list[dict[str, Any]] = []
    for proc in psutil.process_iter(
        ["pid", "name", "username", "status", "cpu_percent", "memory_percent", "memory_info", "create_time"]
    ):
        try:
            info = proc.info
            pid = int(info["pid"])
            mem_info = info.get("memory_info")
            rss = int(mem_info.rss) if mem_info else 0
            ctime = info.get("create_time")
            started_iso = (
                datetime.fromtimestamp(ctime, tz=timezone.utc).isoformat() if ctime else None
            )
            name = info.get("name") or f"pid-{pid}"
            is_protected = (
                pid <= 4
                or pid == os.getpid()
                or name.lower() in PROTECTED_PROCESS_NAMES
            )
            rows.append(
                {
                    "pid": pid,
                    "name": name,
                    "username": info.get("username") or "system",
                    "status": info.get("status") or "running",
                    "cpu_percent": round(float(info.get("cpu_percent") or 0.0), 1),
                    "memory_percent": round(float(info.get("memory_percent") or 0.0), 2),
                    "memory_rss_bytes": rss,
                    "started_at": started_iso,
                    "protected": is_protected,
                }
            )
        except (psutil.NoSuchProcess, psutil.AccessDenied, psutil.ZombieProcess):
            continue

    if sort_by == "cpu":
        rows.sort(key=lambda r: (r["cpu_percent"], r["memory_rss_bytes"]), reverse=True)
    else:
        rows.sort(key=lambda r: (r["memory_rss_bytes"], r["cpu_percent"]), reverse=True)
    return rows[: max(1, min(limit, 300))]


def list_os_services(limit: int = 60) -> list[dict[str, Any]]:
    services: list[dict[str, Any]] = []
    sys_name = platform.system()
    if sys_name == "Windows" and hasattr(psutil, "win_service_iter"):
        try:
            for idx, svc in enumerate(psutil.win_service_iter()):
                if idx >= limit:
                    break
                try:
                    info = svc.as_dict()
                    services.append(
                        {
                            "name": info.get("name"),
                            "display_name": info.get("display_name") or info.get("name"),
                            "status": info.get("status") or "unknown",
                            "start_type": info.get("start_type") or "unknown",
                            "pid": info.get("pid"),
                        }
                    )
                except Exception:
                    continue
        except Exception:
            pass
    elif sys_name == "Linux":
        try:
            proc = subprocess.run(
                ["systemctl", "list-units", "--type=service", "--no-pager", "--no-legend"],
                capture_output=True,
                text=True,
                timeout=5,
                check=False,
            )
            if proc.returncode == 0:
                for line in proc.stdout.splitlines()[:limit]:
                    parts = line.split(None, 4)
                    if len(parts) >= 4:
                        services.append(
                            {
                                "name": parts[0],
                                "display_name": parts[4] if len(parts) > 4 else parts[0],
                                "status": parts[3],
                                "start_type": parts[2],
                                "pid": None,
                            }
                        )
        except Exception:
            pass
    return services


def list_active_network_connections(limit: int = 80) -> dict[str, Any]:
    connections: list[dict[str, Any]] = []
    permission_limited = False
    proc_names: dict[int, str] = {}
    try:
        raw_conns = psutil.net_connections(kind="inet")
    except psutil.AccessDenied:
        return {"connections": [], "permission_limited": True}
    except Exception:
        return {"connections": [], "permission_limited": False}

    for conn in raw_conns[: max(1, min(limit, 250))]:
        pid = conn.pid
        pname = None
        if pid:
            if pid not in proc_names:
                try:
                    proc_names[pid] = psutil.Process(pid).name()
                except (psutil.NoSuchProcess, psutil.AccessDenied):
                    proc_names[pid] = "restricted"
                    permission_limited = True
            pname = proc_names[pid]
        laddr = f"{conn.laddr.ip}:{conn.laddr.port}" if conn.laddr else "—"
        raddr = f"{conn.raddr.ip}:{conn.raddr.port}" if conn.raddr else "—"
        proto = "TCP" if conn.type == 1 else "UDP"
        connections.append(
            {
                "protocol": proto,
                "local_address": laddr,
                "remote_address": raddr,
                "status": conn.status or "NONE",
                "pid": pid,
                "process_name": pname,
            }
        )
    return {"connections": connections, "permission_limited": permission_limited}


def terminate_os_process_safely(pid: int) -> dict[str, Any]:
    if pid <= 4 or pid == os.getpid():
        raise PermissionError("Refusing to terminate critical kernel or ServerPulse self process.")
    try:
        proc = psutil.Process(pid)
        name = proc.name()
        if name.lower() in PROTECTED_PROCESS_NAMES:
            raise PermissionError(f"Process '{name}' (PID {pid}) is a protected operating system process.")
        proc.terminate()
        try:
            proc.wait(timeout=3.0)
        except psutil.TimeoutExpired:
            proc.kill()
        return {"terminated": True, "pid": pid, "name": name}
    except psutil.NoSuchProcess as exc:
        raise LookupError(f"Process PID {pid} no longer exists.") from exc
    except psutil.AccessDenied as exc:
        raise PermissionError(
            f"Operating system denied permission to terminate PID {pid}. Elevated privileges are required."
        ) from exc
