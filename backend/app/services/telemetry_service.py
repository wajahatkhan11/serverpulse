"""Atomic persistence of agent heartbeats, hardware profiles, storage, network, and alerts."""

from __future__ import annotations

from typing import Any

from backend.app.database import db_transaction, utc_now_iso
from backend.app.services.alert_engine import evaluate_metric_rules


def ingest_device_snapshot(device_id: str, payload: dict[str, Any]) -> dict[str, Any]:
    now = utc_now_iso()
    hw = payload.get("hardware_profile") or {}
    metrics = payload["metrics"]
    partitions = payload.get("storage_partitions") or []
    interfaces = payload.get("network_interfaces") or []
    drives = payload.get("physical_drives") or []
    agent_version = payload.get("agent_version") or "1.0.0"

    with db_transaction() as conn:
        dev_row = conn.execute("SELECT id, name FROM devices WHERE id = ?", (device_id,)).fetchone()
        if dev_row is None:
            raise ValueError(f"Unknown device_id: {device_id}")

        conn.execute(
            """
            UPDATE devices
            SET hostname = COALESCE(?, hostname),
                os_name = COALESCE(?, os_name),
                os_version = COALESCE(?, os_version),
                os_arch = COALESCE(?, os_arch),
                ip_address = COALESCE(?, ip_address),
                mac_address = COALESCE(?, mac_address),
                cpu_model = COALESCE(?, cpu_model),
                cpu_cores = COALESCE(?, cpu_cores),
                cpu_threads = COALESCE(?, cpu_threads),
                cpu_max_mhz = COALESCE(?, cpu_max_mhz),
                total_ram_bytes = COALESCE(?, total_ram_bytes),
                gpu_model = COALESCE(?, gpu_model),
                gpu_driver = COALESCE(?, gpu_driver),
                motherboard_vendor = COALESCE(?, motherboard_vendor),
                motherboard_model = COALESCE(?, motherboard_model),
                bios_version = COALESCE(?, bios_version),
                agent_version = ?,
                last_heartbeat_at = ?
            WHERE id = ?
            """,
            (
                hw.get("hostname"),
                hw.get("os_name"),
                hw.get("os_version"),
                hw.get("os_arch"),
                hw.get("ip_address"),
                hw.get("mac_address"),
                hw.get("cpu_model"),
                hw.get("cpu_cores"),
                hw.get("cpu_threads"),
                hw.get("cpu_max_mhz"),
                hw.get("total_ram_bytes"),
                hw.get("gpu_model"),
                hw.get("gpu_driver"),
                hw.get("motherboard_vendor"),
                hw.get("motherboard_model"),
                hw.get("bios_version"),
                agent_version,
                now,
                device_id,
            ),
        )

        # Auto-resolve any open device_offline alert once heartbeat resumes
        conn.execute(
            """
            UPDATE alerts
            SET status = 'resolved', resolved_at = ?
            WHERE device_id = ? AND rule_key = 'device_offline' AND status != 'resolved'
            """,
            (now, device_id),
        )

        cur = conn.execute(
            """
            INSERT INTO metric_snapshots (
                device_id, recorded_at, uptime_seconds, cpu_percent, cpu_freq_mhz, cpu_temp_celsius,
                ram_total_bytes, ram_used_bytes, ram_available_bytes, ram_percent,
                storage_total_bytes, storage_used_bytes, storage_free_bytes, storage_percent,
                gpu_util_percent, gpu_mem_total_mb, gpu_mem_used_mb, gpu_temp_celsius,
                net_upload_bps, net_download_bps, net_bytes_sent, net_bytes_recv,
                active_connections, process_count
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                device_id,
                now,
                metrics.get("uptime_seconds"),
                float(metrics["cpu_percent"]),
                metrics.get("cpu_freq_mhz"),
                metrics.get("cpu_temp_celsius"),
                int(metrics["ram_total_bytes"]),
                int(metrics["ram_used_bytes"]),
                int(metrics["ram_available_bytes"]),
                float(metrics["ram_percent"]),
                metrics.get("storage_total_bytes"),
                metrics.get("storage_used_bytes"),
                metrics.get("storage_free_bytes"),
                metrics.get("storage_percent"),
                metrics.get("gpu_util_percent"),
                metrics.get("gpu_mem_total_mb"),
                metrics.get("gpu_mem_used_mb"),
                metrics.get("gpu_temp_celsius"),
                metrics.get("net_upload_bps"),
                metrics.get("net_download_bps"),
                metrics.get("net_bytes_sent"),
                metrics.get("net_bytes_recv"),
                metrics.get("active_connections"),
                metrics.get("process_count"),
            ),
        )
        snapshot_id = cur.lastrowid

        for part in partitions:
            conn.execute(
                """
                INSERT INTO storage_partitions (
                    device_id, device_path, mountpoint, fstype,
                    total_bytes, used_bytes, free_bytes, percent_used, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(device_id, mountpoint) DO UPDATE SET
                    device_path = excluded.device_path,
                    fstype = excluded.fstype,
                    total_bytes = excluded.total_bytes,
                    used_bytes = excluded.used_bytes,
                    free_bytes = excluded.free_bytes,
                    percent_used = excluded.percent_used,
                    updated_at = excluded.updated_at
                """,
                (
                    device_id,
                    part["device_path"],
                    part["mountpoint"],
                    part.get("fstype"),
                    int(part["total_bytes"]),
                    int(part["used_bytes"]),
                    int(part["free_bytes"]),
                    float(part["percent_used"]),
                    now,
                ),
            )

        for nic in interfaces:
            conn.execute(
                """
                INSERT INTO network_interfaces (
                    device_id, interface_name, ipv4_address, ipv6_address, mac_address,
                    is_up, speed_mbps, bytes_sent, bytes_recv, upload_bps, download_bps, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(device_id, interface_name) DO UPDATE SET
                    ipv4_address = excluded.ipv4_address,
                    ipv6_address = excluded.ipv6_address,
                    mac_address = excluded.mac_address,
                    is_up = excluded.is_up,
                    speed_mbps = excluded.speed_mbps,
                    bytes_sent = excluded.bytes_sent,
                    bytes_recv = excluded.bytes_recv,
                    upload_bps = excluded.upload_bps,
                    download_bps = excluded.download_bps,
                    updated_at = excluded.updated_at
                """,
                (
                    device_id,
                    nic["interface_name"],
                    nic.get("ipv4_address"),
                    nic.get("ipv6_address"),
                    nic.get("mac_address"),
                    1 if nic.get("is_up") else 0,
                    nic.get("speed_mbps"),
                    nic.get("bytes_sent"),
                    nic.get("bytes_recv"),
                    nic.get("upload_bps"),
                    nic.get("download_bps"),
                    now,
                ),
            )

        smart_unhealthy = 0
        for dr in drives:
            if dr.get("smart_available") and dr.get("smart_healthy") is False:
                smart_unhealthy += 1
            conn.execute(
                """
                INSERT INTO physical_drives (
                    device_id, drive_identifier, model, serial_number, media_type, capacity_bytes,
                    smart_available, smart_healthy, smart_status_text, temperature_celsius,
                    power_on_hours, ssd_percent_used, reallocated_sectors, pending_sectors,
                    uncorrectable_errors, total_bytes_read, total_bytes_written,
                    source_tool, permission_note, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(device_id, drive_identifier) DO UPDATE SET
                    model = excluded.model,
                    serial_number = excluded.serial_number,
                    media_type = excluded.media_type,
                    capacity_bytes = excluded.capacity_bytes,
                    smart_available = excluded.smart_available,
                    smart_healthy = excluded.smart_healthy,
                    smart_status_text = excluded.smart_status_text,
                    temperature_celsius = excluded.temperature_celsius,
                    power_on_hours = excluded.power_on_hours,
                    ssd_percent_used = excluded.ssd_percent_used,
                    reallocated_sectors = excluded.reallocated_sectors,
                    pending_sectors = excluded.pending_sectors,
                    uncorrectable_errors = excluded.uncorrectable_errors,
                    total_bytes_read = excluded.total_bytes_read,
                    total_bytes_written = excluded.total_bytes_written,
                    source_tool = excluded.source_tool,
                    permission_note = excluded.permission_note,
                    updated_at = excluded.updated_at
                """,
                (
                    device_id,
                    dr["drive_identifier"],
                    dr.get("model"),
                    dr.get("serial_number"),
                    dr.get("media_type"),
                    dr.get("capacity_bytes"),
                    1 if dr.get("smart_available") else 0,
                    None if dr.get("smart_healthy") is None else (1 if dr.get("smart_healthy") else 0),
                    dr.get("smart_status_text"),
                    dr.get("temperature_celsius"),
                    dr.get("power_on_hours"),
                    dr.get("ssd_percent_used"),
                    dr.get("reallocated_sectors"),
                    dr.get("pending_sectors"),
                    dr.get("uncorrectable_errors"),
                    dr.get("total_bytes_read"),
                    dr.get("total_bytes_written"),
                    dr.get("source_tool", "unknown"),
                    dr.get("permission_note"),
                    now,
                ),
            )

        triggered_alerts = evaluate_metric_rules(
            conn=conn,
            device_id=device_id,
            device_name=dev_row["name"],
            metrics=metrics,
            smart_unhealthy_count=smart_unhealthy,
        )

    return {
        "status": "recorded",
        "device_id": device_id,
        "snapshot_id": snapshot_id,
        "recorded_at": now,
        "alerts_triggered": len(triggered_alerts),
        "alerts": triggered_alerts,
    }
