"""Pydantic v2 API request and response schemas."""

from __future__ import annotations

from typing import Literal
from pydantic import BaseModel, Field


class SetupAdminRequest(BaseModel):
    username: str = Field(min_length=3, max_length=40, pattern=r"^[a-zA-Z0-9_.-]+$")
    password: str = Field(min_length=8, max_length=128)
    full_name: str = Field(default="Wajahat", max_length=80)


class LoginRequest(BaseModel):
    username: str = Field(min_length=1, max_length=64)
    password: str = Field(min_length=1, max_length=128)


class AuthTokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_in: int
    user: dict


class DeviceRegisterRequest(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    hostname: str = Field(min_length=1, max_length=120)
    os_name: str = Field(min_length=1, max_length=80)
    os_version: str | None = None
    os_arch: str | None = None
    ip_address: str | None = None
    mac_address: str | None = None
    cpu_model: str | None = None
    cpu_cores: int | None = Field(default=None, ge=1)
    cpu_threads: int | None = Field(default=None, ge=1)
    cpu_max_mhz: float | None = None
    total_ram_bytes: int | None = Field(default=None, ge=0)
    gpu_model: str | None = None
    gpu_driver: str | None = None
    motherboard_vendor: str | None = None
    motherboard_model: str | None = None
    bios_version: str | None = None
    agent_version: str = "1.0.0"
    mode: Literal["standalone", "agent", "hybrid"] = "agent"
    is_local: bool = False


class AlertRuleUpdateRequest(BaseModel):
    threshold: float
    enabled: bool
    severity: Literal["info", "warning", "critical"]
    cooldown_seconds: int = Field(ge=0, le=86400)


class OperatingModeUpdateRequest(BaseModel):
    operating_mode: Literal["standalone", "centralized", "hybrid"]


class MetricPayload(BaseModel):
    uptime_seconds: float | None = None
    cpu_percent: float = Field(ge=0.0, le=100.0)
    cpu_freq_mhz: float | None = None
    cpu_temp_celsius: float | None = None
    ram_total_bytes: int = Field(ge=0)
    ram_used_bytes: int = Field(ge=0)
    ram_available_bytes: int = Field(ge=0)
    ram_percent: float = Field(ge=0.0, le=100.0)
    storage_total_bytes: int | None = None
    storage_used_bytes: int | None = None
    storage_free_bytes: int | None = None
    storage_percent: float | None = None
    gpu_util_percent: float | None = None
    gpu_mem_total_mb: float | None = None
    gpu_mem_used_mb: float | None = None
    gpu_temp_celsius: float | None = None
    net_upload_bps: float | None = None
    net_download_bps: float | None = None
    net_bytes_sent: int | None = None
    net_bytes_recv: int | None = None
    active_connections: int | None = None
    process_count: int | None = None


class StoragePartitionPayload(BaseModel):
    device_path: str
    mountpoint: str
    fstype: str | None = None
    total_bytes: int = Field(ge=0)
    used_bytes: int = Field(ge=0)
    free_bytes: int = Field(ge=0)
    percent_used: float = Field(ge=0.0, le=100.0)


class NetworkInterfacePayload(BaseModel):
    interface_name: str
    ipv4_address: str | None = None
    ipv6_address: str | None = None
    mac_address: str | None = None
    is_up: bool = False
    speed_mbps: int | None = None
    bytes_sent: int = 0
    bytes_recv: int = 0
    upload_bps: float = 0.0
    download_bps: float = 0.0


class PhysicalDrivePayload(BaseModel):
    drive_identifier: str
    model: str | None = None
    serial_number: str | None = None
    media_type: str | None = None
    capacity_bytes: int | None = None
    smart_available: bool = False
    smart_healthy: bool | None = None
    smart_status_text: str | None = None
    temperature_celsius: float | None = None
    power_on_hours: int | None = None
    ssd_percent_used: float | None = None
    reallocated_sectors: int | None = None
    pending_sectors: int | None = None
    uncorrectable_errors: int | None = None
    total_bytes_read: int | None = None
    total_bytes_written: int | None = None
    source_tool: str = "smartctl"
    permission_note: str | None = None


class AgentHeartbeatRequest(BaseModel):
    agent_version: str = "1.0.0"
    hardware_profile: dict | None = None
    metrics: MetricPayload
    storage_partitions: list[StoragePartitionPayload] = Field(default_factory=list)
    network_interfaces: list[NetworkInterfacePayload] = Field(default_factory=list)
    physical_drives: list[PhysicalDrivePayload] = Field(default_factory=list)


class LocalAutoMonitorRequest(BaseModel):
    enabled: bool = True
    interval_seconds: float = Field(default=5.0, ge=2.0, le=300.0)

