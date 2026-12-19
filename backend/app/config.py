"""Environment-driven configuration for ServerPulse Backend.

No secrets are hardcoded. In production, SERVERPULSE_JWT_SECRET must be supplied
via environment variables or Kubernetes Secrets. In local development/test mode,
if unset, an ephemeral per-process random secret is generated cleanly at startup.
"""

from __future__ import annotations

import os
import secrets
from dataclasses import dataclass, field
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parents[2]


def _load_dotenv_if_present() -> None:
    env_file = PROJECT_ROOT / ".env"
    if not env_file.exists():
        return
    for raw_line in env_file.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        os.environ.setdefault(key.strip(), value.strip().strip('"').strip("'"))


_load_dotenv_if_present()


def _resolve_jwt_secret() -> str:
    env_secret = os.getenv("SERVERPULSE_JWT_SECRET", "").strip()
    if env_secret and env_secret != "CHANGE_ME_GENERATE_WITH_OPENSSL_RAND_HEX_32":
        return env_secret
    db_path = Path(
        os.getenv("SERVERPULSE_DB_PATH", str(PROJECT_ROOT / "backend" / "data" / "serverpulse.db"))
    )
    secret_file = db_path.parent / ".jwt_secret"
    secret_file.parent.mkdir(parents=True, exist_ok=True)
    if secret_file.exists():
        stored = secret_file.read_text(encoding="utf-8").strip()
        if len(stored) >= 32:
            return stored
    generated = secrets.token_hex(32)
    secret_file.write_text(generated, encoding="utf-8")
    return generated


@dataclass
class Settings:
    app_name: str = field(default_factory=lambda: os.getenv("SERVERPULSE_APP_NAME", "ServerPulse"))
    app_version: str = "1.0.0"
    environment: str = field(default_factory=lambda: os.getenv("SERVERPULSE_ENV", "development"))
    mode: str = field(default_factory=lambda: os.getenv("SERVERPULSE_MODE", "centralized"))
    host: str = field(default_factory=lambda: os.getenv("SERVERPULSE_HOST", "127.0.0.1"))
    port: int = field(default_factory=lambda: int(os.getenv("SERVERPULSE_PORT", "8000")))
    db_path: Path = field(
        default_factory=lambda: Path(
            os.getenv("SERVERPULSE_DB_PATH", str(PROJECT_ROOT / "backend" / "data" / "serverpulse.db"))
        )
    )
    jwt_secret: str = field(default_factory=_resolve_jwt_secret)
    jwt_algorithm: str = field(default_factory=lambda: os.getenv("SERVERPULSE_JWT_ALGORITHM", "HS256"))
    access_token_expire_minutes: int = field(
        default_factory=lambda: int(os.getenv("SERVERPULSE_ACCESS_TOKEN_EXPIRE_MINUTES", "480"))
    )
    bootstrap_admin_user: str = field(
        default_factory=lambda: os.getenv("SERVERPULSE_BOOTSTRAP_ADMIN_USER", "").strip()
    )
    bootstrap_admin_password: str = field(
        default_factory=lambda: os.getenv("SERVERPULSE_BOOTSTRAP_ADMIN_PASSWORD", "").strip()
    )
    enrollment_key: str = field(
        default_factory=lambda: os.getenv("SERVERPULSE_ENROLLMENT_KEY", "").strip()
    )
    offline_threshold_seconds: int = field(
        default_factory=lambda: int(os.getenv("SERVERPULSE_OFFLINE_THRESHOLD_SECONDS", "45"))
    )
    cors_origins: list[str] = field(
        default_factory=lambda: [
            origin.strip()
            for origin in os.getenv(
                "SERVERPULSE_CORS_ORIGINS",
                "http://localhost:3000,http://127.0.0.1:3000,http://localhost:3005,http://127.0.0.1:3005,tauri://localhost,http://tauri.localhost",
            ).split(",")
            if origin.strip()
        ]
    )
    smartctl_bin: str = field(default_factory=lambda: os.getenv("SERVERPULSE_SMARTCTL_BIN", "").strip())
    clamscan_bin: str = field(default_factory=lambda: os.getenv("SERVERPULSE_CLAMSCAN_BIN", "").strip())
    quarantine_dir: Path = field(
        default_factory=lambda: Path(
            os.getenv("SERVERPULSE_QUARANTINE_DIR", str(PROJECT_ROOT / "backend" / "data" / "quarantine"))
        )
    )


def get_settings() -> Settings:
    return Settings()
