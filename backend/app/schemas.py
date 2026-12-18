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
