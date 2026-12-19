"""Genuine OS, CPU, RAM, GPU (NVIDIA SMI), Filesystem, and Network collector.

Never fabricates sensor measurements. Unsupported hardware sensors explicitly return None.
"""

from __future__ import annotations

import json
import platform
import shutil
import socket
import subprocess
import time
from pathlib import Path
from typing import Any

import psutil

from agent.serverpulse_agent.collectors.smart_collector import collect_physical_drives


class SystemTelemetryCollector:
    """Stateful collector maintaining static hardware metadata and delta network counters."""

    def __init__(self) -> None:
        self._static_profile: dict[str, Any] | None = None
        self._prev_net_time: float | None = None
        self._prev_net_totals: Any | None = None
        self._prev_nic_counters: dict[str, Any] = {}
        self._cached_drives: list[dict[str, Any]] = []
        self._last_drive_probe_time: float = 0.0
        self._cached_win_cpu_temp: float | None = None
        self._last_temp_probe_time: float = 0.0
        # Prime psutil non-blocking cpu counter baseline
        psutil.cpu_percent(interval=None)

    def get_static_hardware_profile(self) -> dict[str, Any]:
        if self._static_profile is not None:
            return dict(self._static_profile)

        sys_name = platform.system()
        os_name = sys_name
        os_version = platform.version()
        os_arch = platform.machine()
        cpu_model = platform.processor() or None
        motherboard_vendor = None
        motherboard_model = None
        bios_version = None

        if sys_name == "Windows":
            win_info = self._probe_windows_cim_hardware()
            os_name = win_info.get("os_caption") or f"Windows {platform.release()}"
            cpu_model = win_info.get("cpu_name") or cpu_model
            motherboard_vendor = win_info.get("board_manufacturer")
            motherboard_model = win_info.get("board_product")
            bios_version = win_info.get("bios_version")
        elif sys_name == "Linux":
            lin_info = self._probe_linux_hardware()
            os_name = lin_info.get("pretty_name") or "Linux"
            cpu_model = lin_info.get("cpu_name") or cpu_model
            motherboard_vendor = lin_info.get("board_vendor")
            motherboard_model = lin_info.get("board_name")
            bios_version = lin_info.get("bios_version")

        freq = None
        try:
            freq = psutil.cpu_freq()
        except Exception:
            freq = None

        vm = psutil.virtual_memory()
        primary_ip, primary_mac = self._detect_primary_network_identity()
        gpu = self.collect_gpu_metrics()

        self._static_profile = {
            "hostname": socket.gethostname(),
            "os_name": os_name,
            "os_version": os_version,
            "os_arch": os_arch,
            "ip_address": primary_ip,
            "mac_address": primary_mac,
            "cpu_model": cpu_model,
            "cpu_cores": psutil.cpu_count(logical=False) or psutil.cpu_count(logical=True) or 1,
            "cpu_threads": psutil.cpu_count(logical=True) or 1,
            "cpu_max_mhz": round(freq.max, 1) if freq and freq.max else None,
            "total_ram_bytes": int(vm.total),
            "gpu_model": gpu.get("gpu_model"),
            "gpu_driver": gpu.get("gpu_driver"),
            "motherboard_vendor": motherboard_vendor,
            "motherboard_model": motherboard_model,
            "bios_version": bios_version,
        }
        return dict(self._static_profile)

    def _probe_windows_cim_hardware(self) -> dict[str, str | None]:
        ps_script = (
            "$os = Get-CimInstance Win32_OperatingSystem -ErrorAction SilentlyContinue | Select-Object -First 1 Caption;"
            "$cpu = Get-CimInstance Win32_Processor -ErrorAction SilentlyContinue | Select-Object -First 1 Name;"
            "$bb = Get-CimInstance Win32_BaseBoard -ErrorAction SilentlyContinue | Select-Object -First 1 Manufacturer, Product;"
            "$bios = Get-CimInstance Win32_BIOS -ErrorAction SilentlyContinue | Select-Object -First 1 SMBIOSBIOSVersion;"
            "@{ os_caption=$os.Caption; cpu_name=$cpu.Name; board_manufacturer=$bb.Manufacturer; "
            "board_product=$bb.Product; bios_version=$bios.SMBIOSBIOSVersion } | ConvertTo-Json -Compress"
        )
        try:
            proc = subprocess.run(
                ["powershell", "-NoProfile", "-NonInteractive", "-Command", ps_script],
                capture_output=True,
                text=True,
                timeout=6,
                check=False,
            )
            if proc.returncode == 0 and proc.stdout.strip():
                raw = json.loads(proc.stdout.strip())
                return {k: (str(v).strip() if v else None) for k, v in raw.items()}
        except Exception:
            pass
        return {}

    def _probe_linux_hardware(self) -> dict[str, str | None]:
        result: dict[str, str | None] = {}
        try:
            os_rel = Path("/etc/os-release")
            if os_rel.exists():
                for line in os_rel.read_text(encoding="utf-8", errors="ignore").splitlines():
                    if line.startswith("PRETTY_NAME="):
                        result["pretty_name"] = line.split("=", 1)[1].strip().strip('"')
                        break
        except Exception:
            pass
        try:
            cpuinfo = Path("/proc/cpuinfo")
            if cpuinfo.exists():
                for line in cpuinfo.read_text(encoding="utf-8", errors="ignore").splitlines():
                    if "model name" in line and ":" in line:
                        result["cpu_name"] = line.split(":", 1)[1].strip()
                        break
        except Exception:
            pass
        for key, fname in [
            ("board_vendor", "board_vendor"),
            ("board_name", "board_name"),
            ("bios_version", "bios_version"),
        ]:
            p = Path("/sys/devices/virtual/dmi/id") / fname
            try:
                if p.exists():
                    val = p.read_text(encoding="utf-8", errors="ignore").strip()
                    if val:
                        result[key] = val
            except Exception:
                pass
        return result

    def _detect_primary_network_identity(self) -> tuple[str | None, str | None]:
        addrs = psutil.net_if_addrs()
        stats = psutil.net_if_stats()
        chosen_ip = None
        chosen_mac = None
        for iface, addr_list in addrs.items():
            st = stats.get(iface)
            if st and not st.isup:
                continue
            ipv4 = None
            mac = None
            for addr in addr_list:
                if addr.family == socket.AF_INET and not addr.address.startswith("127."):
                    ipv4 = addr.address
                elif getattr(psutil, "AF_LINK", None) == addr.family or addr.family == -1:
                    if addr.address and addr.address != "00:00:00:00:00:00":
                        mac = addr.address
            if ipv4:
                chosen_ip = ipv4
                chosen_mac = mac
                break
        return chosen_ip, chosen_mac

    def collect_cpu_temperature(self) -> float | None:
        """Return real CPU temperature in Celsius via OS/WMI thermal sensors if accessible; else None."""
        if hasattr(psutil, "sensors_temperatures"):
            try:
                temps = psutil.sensors_temperatures() or {}
                for name in ("coretemp", "k10temp", "cpu_thermal", "zenpower", "acpitz"):
                    entries = temps.get(name)
                    if entries:
                        valid = [e.current for e in entries if e.current is not None and e.current > 0]
                        if valid:
                            return round(sum(valid) / len(valid), 1)
                for entries in temps.values():
                    valid = [e.current for e in entries if e.current is not None and e.current > 0]
                    if valid:
                        return round(valid[0], 1)
            except Exception:
                pass

        if platform.system() == "Windows":
            http_temp = self._probe_lhm_http_cpu_temperature()
            if http_temp is not None:
                return http_temp
            now_mono = time.monotonic()
            if (now_mono - self._last_temp_probe_time) >= 10.0:
                self._cached_win_cpu_temp = self._probe_windows_cpu_temperature()
                self._last_temp_probe_time = now_mono
            return self._cached_win_cpu_temp

        return None

    def _probe_lhm_http_cpu_temperature(self) -> float | None:
        """Read genuine CPU package temperature from LibreHardwareMonitor Remote Web Server (:8085/data.json)."""
        import urllib.request

        try:
            with urllib.request.urlopen("http://127.0.0.1:8085/data.json", timeout=0.6) as resp:
                tree = json.loads(resp.read().decode("utf-8", errors="ignore"))
        except Exception:
            return None

        def _parse_celsius(val_str: str) -> float | None:
            if not val_str:
                return None
            cleaned = val_str.replace("°C", "").replace("C", "").replace(",", ".").strip()
            try:
                v = float(cleaned.split()[0])
                return round(v, 1) if 5.0 <= v <= 130.0 else None
            except Exception:
                return None

        preferred: list[float] = []
        fallback: list[float] = []

        def _walk(node: dict[str, Any], in_cpu: bool, in_temp: bool) -> None:
            text = str(node.get("Text") or "")
            tl = text.lower()
            now_cpu = in_cpu or ("intel" in tl or "amd" in tl or "ryzen" in tl or "core(" in tl or "cpu" in tl)
            now_temp = in_temp or (tl == "temperatures")
            val_str = str(node.get("Value") or "")
            if now_cpu and now_temp and "°c" in val_str.lower():
                parsed = _parse_celsius(val_str)
                if parsed is not None:
                    if any(k in tl for k in ("package", "core average", "core max", "tctl", "tdie", "cpu")):
                        preferred.append(parsed)
                    else:
                        fallback.append(parsed)
            for child in node.get("Children") or []:
                if isinstance(child, dict):
                    _walk(child, now_cpu, now_temp)

        if isinstance(tree, dict):
            _walk(tree, False, False)
        if preferred:
            return preferred[0]
        if fallback:
            return fallback[0]
        return None

    def _probe_windows_cpu_temperature(self) -> float | None:
        ps_script = (
            "$temp = $null;"
            "foreach ($ns in @('root\\LibreHardwareMonitor','root\\OpenHardwareMonitor')) {"
            "  if ($null -eq $temp) {"
            "    $allT = Get-CimInstance -Namespace $ns -ClassName Sensor -ErrorAction SilentlyContinue | "
            "      Where-Object { $_.SensorType -eq 'Temperature' };"
            "    $s = ($allT | Where-Object { $_.Name -match 'CPU Package|Core Average|Core Max|CPU Total' } | Select-Object -First 1 -ExpandProperty Value);"
            "    if (-not $s) { $s = ($allT | Where-Object { $_.Parent -match 'intelcpu|amdcpu' } | Select-Object -First 1 -ExpandProperty Value) };"
            "    if ($s -and $s -gt 0 -and $s -lt 130) { $temp = [double]$s }"
            "  }"
            "}"
            "if ($null -eq $temp) {"
            "  $acpi = Get-CimInstance -Namespace root\\WMI -ClassName MSAcpi_ThermalZoneTemperature -ErrorAction SilentlyContinue | "
            "    Select-Object -First 1 -ExpandProperty CurrentTemperature;"
            "  if ($acpi -and $acpi -gt 2732) { $c = ([double]$acpi / 10.0) - 273.15; if ($c -gt 5 -and $c -lt 130) { $temp = $c } }"
            "}"
            "if ($null -eq $temp) {"
            "  $perf = Get-CimInstance -Namespace root\\cimv2 -ClassName Win32_PerfFormattedData_Counters_ThermalZoneInformation -ErrorAction SilentlyContinue | "
            "    Select-Object -First 1 -ExpandProperty Temperature;"
            "  if ($perf -and $perf -gt 273) { $c = [double]$perf - 273.15; if ($c -gt 5 -and $c -lt 130) { $temp = $c } }"
            "}"
            "if ($null -ne $temp) { [math]::Round($temp, 1) }"
        )
        try:
            proc = subprocess.run(
                ["powershell", "-NoProfile", "-NonInteractive", "-Command", ps_script],
                capture_output=True,
                text=True,
                timeout=4,
                check=False,
            )
            out = (proc.stdout or "").strip()
            if proc.returncode == 0 and out:
                val = float(out.splitlines()[0].strip())
                if 5.0 <= val <= 130.0:
                    return round(val, 1)
        except Exception:
            pass
        return None

    def collect_gpu_metrics(self) -> dict[str, Any]:
        """Query NVIDIA GPU sensors via nvidia-smi when available."""
        smi = shutil.which("nvidia-smi")
        empty = {
            "available": False,
            "gpu_model": None,
            "gpu_driver": None,
            "gpu_util_percent": None,
            "gpu_mem_total_mb": None,
            "gpu_mem_used_mb": None,
            "gpu_temp_celsius": None,
        }
        if not smi:
            return empty
        try:
            proc = subprocess.run(
                [
                    smi,
                    "--query-gpu=name,driver_version,utilization.gpu,memory.total,memory.used,temperature.gpu",
                    "--format=csv,noheader,nounits",
                ],
                capture_output=True,
                text=True,
                timeout=4,
                check=False,
            )
            if proc.returncode != 0 or not proc.stdout.strip():
                return empty
            first_line = proc.stdout.strip().splitlines()[0]
            parts = [p.strip() for p in first_line.split(",")]
            if len(parts) < 6:
                return empty

            def _num(val: str) -> float | None:
                try:
                    return float(val)
                except (TypeError, ValueError):
                    return None

            return {
                "available": True,
                "gpu_model": parts[0] or None,
                "gpu_driver": parts[1] or None,
                "gpu_util_percent": _num(parts[2]),
                "gpu_mem_total_mb": _num(parts[3]),
                "gpu_mem_used_mb": _num(parts[4]),
                "gpu_temp_celsius": _num(parts[5]),
            }
        except Exception:
            return empty

    def collect_storage_partitions(self) -> tuple[list[dict[str, Any]], dict[str, Any]]:
        partitions: list[dict[str, Any]] = []
        seen_mounts: set[str] = set()
        total_bytes = 0
        used_bytes = 0
        free_bytes = 0

        for part in psutil.disk_partitions(all=False):
            if not part.mountpoint or part.mountpoint in seen_mounts:
                continue
            if "cdrom" in (part.opts or "").lower() or not part.fstype:
                continue
            try:
                usage = psutil.disk_usage(part.mountpoint)
            except (PermissionError, OSError):
                continue
            seen_mounts.add(part.mountpoint)
            total_bytes += int(usage.total)
            used_bytes += int(usage.used)
            free_bytes += int(usage.free)
            partitions.append(
                {
                    "device_path": part.device,
                    "mountpoint": part.mountpoint,
                    "fstype": part.fstype,
                    "total_bytes": int(usage.total),
                    "used_bytes": int(usage.used),
                    "free_bytes": int(usage.free),
                    "percent_used": round(float(usage.percent), 1),
                }
            )

        agg_percent = round((used_bytes / total_bytes) * 100.0, 1) if total_bytes > 0 else None
        return partitions, {
            "storage_total_bytes": total_bytes if total_bytes > 0 else None,
            "storage_used_bytes": used_bytes if total_bytes > 0 else None,
            "storage_free_bytes": free_bytes if total_bytes > 0 else None,
            "storage_percent": agg_percent,
        }

    def collect_network_telemetry(self) -> tuple[list[dict[str, Any]], dict[str, Any]]:
        now = time.monotonic()
        totals = psutil.net_io_counters()
        per_nic = psutil.net_io_counters(pernic=True) or {}
        addrs = psutil.net_if_addrs() or {}
        stats = psutil.net_if_stats() or {}

        dt = (now - self._prev_net_time) if self._prev_net_time is not None else 0.0
        upload_bps = 0.0
        download_bps = 0.0
        if dt > 0.05 and self._prev_net_totals is not None and totals is not None:
            upload_bps = max(0.0, (totals.bytes_sent - self._prev_net_totals.bytes_sent) / dt)
            download_bps = max(0.0, (totals.bytes_recv - self._prev_net_totals.bytes_recv) / dt)

        interfaces: list[dict[str, Any]] = []
        for nic_name, addr_list in addrs.items():
            ipv4 = None
            ipv6 = None
            mac = None
            for addr in addr_list:
                if addr.family == socket.AF_INET:
                    ipv4 = addr.address
                elif addr.family == socket.AF_INET6:
                    ipv6 = addr.address.split("%", 1)[0]
                elif getattr(psutil, "AF_LINK", None) == addr.family or addr.family == -1:
                    mac = addr.address
            st = stats.get(nic_name)
            cnt = per_nic.get(nic_name)
            prev_cnt = self._prev_nic_counters.get(nic_name)
            nic_up_bps = 0.0
            nic_down_bps = 0.0
            if dt > 0.05 and cnt is not None and prev_cnt is not None:
                nic_up_bps = max(0.0, (cnt.bytes_sent - prev_cnt.bytes_sent) / dt)
                nic_down_bps = max(0.0, (cnt.bytes_recv - prev_cnt.bytes_recv) / dt)

            interfaces.append(
                {
                    "interface_name": nic_name,
                    "ipv4_address": ipv4,
                    "ipv6_address": ipv6,
                    "mac_address": mac,
                    "is_up": bool(st.isup) if st else False,
                    "speed_mbps": int(st.speed) if st and st.speed else None,
                    "bytes_sent": int(cnt.bytes_sent) if cnt else 0,
                    "bytes_recv": int(cnt.bytes_recv) if cnt else 0,
                    "upload_bps": round(nic_up_bps, 1),
                    "download_bps": round(nic_down_bps, 1),
                }
            )

        self._prev_net_time = now
        self._prev_net_totals = totals
        self._prev_nic_counters = dict(per_nic)

        active_conns: int | None = None
        try:
            active_conns = len(psutil.net_connections(kind="inet"))
        except (psutil.AccessDenied, OSError):
            active_conns = None

        return interfaces, {
            "net_upload_bps": round(upload_bps, 1),
            "net_download_bps": round(download_bps, 1),
            "net_bytes_sent": int(totals.bytes_sent) if totals else 0,
            "net_bytes_recv": int(totals.bytes_recv) if totals else 0,
            "active_connections": active_conns,
        }

    def collect_full_snapshot(self, cpu_sample_interval: float = 0.15) -> dict[str, Any]:
        profile = self.get_static_hardware_profile()
        cpu_pct = psutil.cpu_percent(interval=cpu_sample_interval)
        freq = None
        try:
            freq = psutil.cpu_freq()
        except Exception:
            freq = None
        vm = psutil.virtual_memory()
        gpu = self.collect_gpu_metrics()
        partitions, storage_agg = self.collect_storage_partitions()
        interfaces, net_agg = self.collect_network_telemetry()
        now_mono = time.monotonic()
        if not self._cached_drives or (now_mono - self._last_drive_probe_time) >= 60.0:
            self._cached_drives = collect_physical_drives()
            self._last_drive_probe_time = now_mono
        uptime_seconds = max(0.0, time.time() - psutil.boot_time())

        # Refresh IP/MAC and GPU metadata if newly detected
        ip, mac = self._detect_primary_network_identity()
        if ip:
            profile["ip_address"] = ip
        if mac:
            profile["mac_address"] = mac
        if gpu.get("gpu_model"):
            profile["gpu_model"] = gpu["gpu_model"]
            profile["gpu_driver"] = gpu["gpu_driver"]

        return {
            "hardware_profile": profile,
            "metrics": {
                "uptime_seconds": round(uptime_seconds, 1),
                "cpu_percent": round(float(cpu_pct), 1),
                "cpu_freq_mhz": round(float(freq.current), 1) if freq and freq.current else None,
                "cpu_temp_celsius": self.collect_cpu_temperature(),
                "ram_total_bytes": int(vm.total),
                "ram_used_bytes": int(vm.used),
                "ram_available_bytes": int(vm.available),
                "ram_percent": round(float(vm.percent), 1),
                **storage_agg,
                "gpu_util_percent": gpu["gpu_util_percent"],
                "gpu_mem_total_mb": gpu["gpu_mem_total_mb"],
                "gpu_mem_used_mb": gpu["gpu_mem_used_mb"],
                "gpu_temp_celsius": gpu["gpu_temp_celsius"],
                **net_agg,
                "process_count": len(psutil.pids()),
            },
            "storage_partitions": partitions,
            "network_interfaces": interfaces,
            "physical_drives": list(self._cached_drives),
        }
