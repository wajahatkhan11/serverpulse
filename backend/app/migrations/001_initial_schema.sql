-- Migration 001: Initial ServerPulse Core Schema
-- Enforces foreign keys, time-series indexing, alert rules, and ClamAV security scan tracking.

CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'admin' CHECK (role IN ('admin', 'operator', 'viewer')),
    full_name TEXT,
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    last_login_at TEXT
);

CREATE TABLE IF NOT EXISTS devices (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    hostname TEXT NOT NULL,
    os_name TEXT NOT NULL,
    os_version TEXT,
    os_arch TEXT,
    ip_address TEXT,
    mac_address TEXT,
    cpu_model TEXT,
    cpu_cores INTEGER,
    cpu_threads INTEGER,
    cpu_max_mhz REAL,
    total_ram_bytes INTEGER,
    gpu_model TEXT,
    gpu_driver TEXT,
    motherboard_vendor TEXT,
    motherboard_model TEXT,
    bios_version TEXT,
    agent_version TEXT,
    mode TEXT NOT NULL DEFAULT 'agent' CHECK (mode IN ('standalone', 'agent', 'hybrid')),
    token_hash TEXT NOT NULL,
    is_local INTEGER NOT NULL DEFAULT 0,
    registered_at TEXT NOT NULL,
    last_heartbeat_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_devices_hostname ON devices(hostname);
CREATE INDEX IF NOT EXISTS idx_devices_last_heartbeat ON devices(last_heartbeat_at);

CREATE TABLE IF NOT EXISTS metric_snapshots (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    device_id TEXT NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
    recorded_at TEXT NOT NULL,
    uptime_seconds REAL,
    cpu_percent REAL NOT NULL,
    cpu_freq_mhz REAL,
    cpu_temp_celsius REAL,
    ram_total_bytes INTEGER NOT NULL,
    ram_used_bytes INTEGER NOT NULL,
    ram_available_bytes INTEGER NOT NULL,
    ram_percent REAL NOT NULL,
    storage_total_bytes INTEGER,
    storage_used_bytes INTEGER,
    storage_free_bytes INTEGER,
    storage_percent REAL,
    gpu_util_percent REAL,
    gpu_mem_total_mb REAL,
    gpu_mem_used_mb REAL,
    gpu_temp_celsius REAL,
    net_upload_bps REAL,
    net_download_bps REAL,
    net_bytes_sent INTEGER,
    net_bytes_recv INTEGER,
    active_connections INTEGER,
    process_count INTEGER
);

CREATE INDEX IF NOT EXISTS idx_metrics_device_time ON metric_snapshots(device_id, recorded_at DESC);

CREATE TABLE IF NOT EXISTS storage_partitions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    device_id TEXT NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
    device_path TEXT NOT NULL,
    mountpoint TEXT NOT NULL,
    fstype TEXT,
    total_bytes INTEGER NOT NULL,
    used_bytes INTEGER NOT NULL,
    free_bytes INTEGER NOT NULL,
    percent_used REAL NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE(device_id, mountpoint)
);

CREATE TABLE IF NOT EXISTS physical_drives (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    device_id TEXT NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
    drive_identifier TEXT NOT NULL,
    model TEXT,
    serial_number TEXT,
    media_type TEXT,
    capacity_bytes INTEGER,
    smart_available INTEGER NOT NULL DEFAULT 0,
    smart_healthy INTEGER,
    smart_status_text TEXT,
    temperature_celsius REAL,
    power_on_hours INTEGER,
    ssd_percent_used REAL,
    reallocated_sectors INTEGER,
    pending_sectors INTEGER,
    uncorrectable_errors INTEGER,
    total_bytes_read INTEGER,
    total_bytes_written INTEGER,
    source_tool TEXT NOT NULL,
    permission_note TEXT,
    updated_at TEXT NOT NULL,
    UNIQUE(device_id, drive_identifier)
);

CREATE TABLE IF NOT EXISTS network_interfaces (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    device_id TEXT NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
    interface_name TEXT NOT NULL,
    ipv4_address TEXT,
    ipv6_address TEXT,
    mac_address TEXT,
    is_up INTEGER NOT NULL DEFAULT 0,
    speed_mbps INTEGER,
    bytes_sent INTEGER,
    bytes_recv INTEGER,
    upload_bps REAL,
    download_bps REAL,
    updated_at TEXT NOT NULL,
    UNIQUE(device_id, interface_name)
);

CREATE TABLE IF NOT EXISTS alert_rules (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    rule_key TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    metric_type TEXT NOT NULL,
    operator TEXT NOT NULL CHECK (operator IN ('>', '>=', '<', '<=', '==')),
    threshold REAL NOT NULL,
    severity TEXT NOT NULL CHECK (severity IN ('info', 'warning', 'critical')),
    enabled INTEGER NOT NULL DEFAULT 1,
    cooldown_seconds INTEGER NOT NULL DEFAULT 120,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS alerts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    device_id TEXT REFERENCES devices(id) ON DELETE CASCADE,
    rule_key TEXT NOT NULL,
    severity TEXT NOT NULL CHECK (severity IN ('info', 'warning', 'critical')),
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    metric_value REAL,
    threshold_value REAL,
    status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'acknowledged', 'resolved')),
    triggered_at TEXT NOT NULL,
    acknowledged_at TEXT,
    resolved_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_alerts_status_time ON alerts(status, triggered_at DESC);
CREATE INDEX IF NOT EXISTS idx_alerts_device ON alerts(device_id);

CREATE TABLE IF NOT EXISTS security_scans (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    device_id TEXT REFERENCES devices(id) ON DELETE SET NULL,
    scan_type TEXT NOT NULL CHECK (scan_type IN ('quick', 'custom')),
    target_path TEXT NOT NULL,
    scanner_engine TEXT NOT NULL,
    scanner_available INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL CHECK (status IN ('queued', 'running', 'completed', 'unavailable', 'failed')),
    progress_percent INTEGER NOT NULL DEFAULT 0,
    files_scanned INTEGER NOT NULL DEFAULT 0,
    infected_count INTEGER NOT NULL DEFAULT 0,
    started_at TEXT NOT NULL,
    completed_at TEXT,
    raw_summary TEXT,
    error_message TEXT
);

CREATE TABLE IF NOT EXISTS security_findings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    scan_id INTEGER NOT NULL REFERENCES security_scans(id) ON DELETE CASCADE,
    file_path TEXT NOT NULL,
    threat_name TEXT NOT NULL,
    action_status TEXT NOT NULL DEFAULT 'pending_review' CHECK (action_status IN ('pending_review', 'ignored', 'quarantined', 'restored')),
    quarantine_path TEXT,
    detected_at TEXT NOT NULL,
    reviewed_at TEXT
);

CREATE TABLE IF NOT EXISTS audit_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    device_id TEXT REFERENCES devices(id) ON DELETE SET NULL,
    event_type TEXT NOT NULL,
    severity TEXT NOT NULL DEFAULT 'info' CHECK (severity IN ('info', 'warning', 'critical')),
    summary TEXT NOT NULL,
    details_json TEXT,
    created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_events_created ON audit_events(created_at DESC);

CREATE TABLE IF NOT EXISTS app_settings (
    setting_key TEXT PRIMARY KEY,
    setting_value TEXT NOT NULL,
    updated_at TEXT NOT NULL
);
