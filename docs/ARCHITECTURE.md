# ServerPulse — System Architecture

**Project:** ServerPulse — Unified System Health and Infrastructure Monitoring  
**Author:** Wajahat

---

## 1. High-Level Architecture Overview

ServerPulse separates **host-level hardware sensor collection** from **centralized persistence, alerting, and visualization**, while also supporting zero-configuration **Standalone** and **Hybrid** desktop operation.

```mermaid
flowchart LR
    subgraph Hosts["Monitored Hosts (Windows / Linux)"]
        A1["Host Agent (psutil, nvidia-smi, smartctl, clamscan)"]
        A2["Remote Server Agent (X-Agent-Token)"]
    end

    subgraph Core["ServerPulse Core Platform"]
        API["FastAPI Backend (:8000 / K8s :30800)\nREST API + WebSocket /ws/live + /metrics"]
        DB[("SQLite 3 (WAL + FK ON)\nPersistent Volume /data/serverpulse.db")]
        ALERT["Alert Engine & Audit Log"]
        API --> DB
        API --> ALERT
        ALERT --> DB
    end

    subgraph Clients["User Interfaces"]
        WEB["React 18 Web Dashboard (:3000 / K8s :30080)\nTailwind CSS + Recharts + Lucide"]
        TAURI["Tauri v2 Hybrid Desktop Client\n(Reuses React Build — Local or Remote Backend)"]
    end

    subgraph InfraMon["Infrastructure Observability (Separate Layer)"]
        PROM["Prometheus (:9090)\nScrapes ServerPulse /metrics"]
        GRAF["Grafana (:3001)\nInfrastructure & API Dashboards"]
        PROM --> GRAF
    end

    A1 -->|"HTTPS/HTTP Heartbeats"| API
    A2 -->|"HTTPS/HTTP Heartbeats"| API
    WEB <-->|"REST + WebSocket"| API
    TAURI <-->|"REST + WebSocket"| API
    PROM -->|"GET /metrics (5s)"| API
```

---

## 2. Operating Modes

1. **Standalone Mode:** A user opens ServerPulse on a single workstation and clicks **Sample Local Machine** or **Start Live Local Agent** (`POST /api/v1/agent/local/sync` / `/auto`). The backend auto-enrolls the local host (`is_local = 1`) and reads native OS/hardware sensors directly without configuring an external server.
2. **Centralized Mode:** Multiple Windows and Linux machines run `python -m agent.serverpulse_agent --server <URL> --token <sp_agent_token>` natively on each host (outside isolated containers so physical sensors remain accessible) and stream telemetry to one central ServerPulse backend.
3. **Hybrid Mode:** The Tauri v2 desktop application (`desktop/src-tauri`) packages the React frontend into a lightweight WebView2 binary and lets operators switch target endpoints in Settings between `http://127.0.0.1:8000` (local) and any remote/Kubernetes ServerPulse URL (`http://localhost:30800`).

---

## 3. Clear Separation of Monitoring Responsibilities

- **ServerPulse Application** monitors **customer/managed endpoints** (workstations and servers): CPU, RAM, GPU (`nvidia-smi`), logical filesystems (`psutil`), physical drive SMART registers (`smartctl`), network interfaces & sockets, running OS processes & services, and ClamAV malware scans.
- **Prometheus & Grafana** monitor the **ServerPulse platform infrastructure itself**: FastAPI HTTP request rates (`serverpulse_http_requests_total`), p95 response latency (`serverpulse_http_request_duration_seconds_bucket`), backend container RSS memory, CPU utilization, SQLite schema version, and Kubernetes scrape target availability (`up`).

---

## 4. SQLite Persistence & Concurrency Design

- Database engine: **SQLite 3** with `PRAGMA journal_mode = WAL`, `PRAGMA foreign_keys = ON`, `PRAGMA busy_timeout = 5000`, and numbered transactional SQL migrations (`schema_migrations` table, currently `v1` in `backend/app/migrations/001_initial_schema.sql`).
- **Kubernetes Single-Writer Guarantee:** In `kubernetes/04-backend-deployment.yaml`, `serverpulse-backend` runs with `replicas: 1` and `strategy.type: Recreate` backed by a `ReadWriteOnce` PersistentVolumeClaim (`serverpulse-sqlite-pvc`, `1Gi`). This prevents multi-writer SQLite lock corruption across pods while `serverpulse-frontend` scales statelessly (`replicas: 2`).

---

## 5. Security Architecture

- **No hardcoded credentials or committed secrets:** Runtime secrets (`SERVERPULSE_JWT_SECRET`, `SERVERPULSE_ENROLLMENT_KEY`) load from environment variables or Kubernetes Secrets.
- **Authentication & Authorization:** Bcrypt-hashed operator passwords (`rounds=12`), HS256 JWT Bearer tokens, initial first-run administrator bootstrap (`/api/v1/auth/setup`), and SHA-256 hashed agent tokens (`X-Agent-Token`).
- **Destructive Action Safeguards:** Process termination requires administrator JWT, explicit `confirm: true` modal approval, and blocks protected kernel/OS processes (`PID <= 4`, `System`, `lsass.exe`, `systemd`, etc.).
- **Safe Malware Review Workflow:** ClamAV (`clamscan`) never auto-deletes detected files; findings enter `pending_review` and support non-destructive quarantine and restore.
