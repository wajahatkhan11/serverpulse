# ServerPulse

**Unified System Health and Infrastructure Monitoring**  
**Project Owner / Author:** Wajahat (`wajahatkhan11`)  
**Repository:** https://github.com/wajahatkhan11/serverpulse

---

## 1. Problem Statement & Objectives

Modern developers, labs, and small infrastructure teams often rely on fragmented utilities to check CPU/RAM load, GPU thermals, NVMe SMART disk endurance, active network sockets, running processes, and malware scans across multiple machines. **ServerPulse** unifies these capabilities into one modular, SQLite-backed web and desktop platform while demonstrating a complete, real-world 10-tool DevOps engineering lifecycle.

### Core Objectives
1. Deliver a genuinely functional full-stack monitoring platform (**React + FastAPI + SQLite + Tauri + Host Agent**) with zero fabricated telemetry.
2. Support **Standalone** (local workstation), **Centralized** (multi-host agents), and **Hybrid** (desktop client targeting local or remote servers) architectures.
3. Implement a real 15-stage **Jenkins** CI/CD pipeline integrating **Git, GitHub, Apache Maven, SonarQube, Sonatype Nexus 3, Docker, Kubernetes, Prometheus, Grafana, Gitleaks, and Trivy**.
4. Provide complete automated QA (**Pytest, Jest, Integration, Playwright E2E, JUnit 5**) and genuine verifiable presentation evidence.

---

## 2. Implemented Features

- **Dashboard Overview:** Live registered/online/offline host counts, CPU/RAM/Storage/Uptime aggregates, recent alerts, audit trail, and empty-installation onboarding.
- **Multi-Device Management:** Device registration with SHA-256 hashed `sp_agent_...` tokens, heartbeat status tracking, individual device hardware/network/storage/alert inspection, and confirmed deletion.
- **CPU, Hardware & GPU Monitoring:** Real `psutil` + OS CIM/DMI hardware profile (CPU model/cores/threads/frequency, motherboard, BIOS, uptime) and live NVIDIA GPU telemetry via `nvidia-smi`.
- **Memory Monitoring:** Total, used, available RAM and historical memory utilization charts.
- **Storage Health (Smartmontools):** Strict separation between logical OS filesystem partitions and physical drive SMART registers (`smartctl 7.5`: health status, temperature, power-on hours, NVMe wear %, sectors, read/write counters) with transparent permission diagnostics.
- **Network & Process Monitoring:** NIC IP/MAC/speeds/traffic, live active TCP/UDP socket table, running OS processes & services, and admin-protected process termination with confirmation modal and protected-PID safeguards.
- **Security Scanning (ClamAV):** Real `ClamAV 1.5.5` quick & custom directory scans, scan history, threat review queue, and non-destructive Quarantine / Restore / Ignore workflow (never auto-deletes files; never fakes scan completion).
- **Alerts & Historical Monitoring:** Configurable SQLite alert thresholds (`high_cpu`, `critical_cpu`, `high_ram`, `low_disk_space`, `high_temperature`, `disk_smart_warning`, `device_offline`, `security_detection`), Acknowledge/Resolve workflow, and multi-metric Recharts time-series charts.
- **Tauri v2 Hybrid Desktop Client:** Reuses the React production bundle (`desktop/src-tauri`) with remote GitHub Actions Windows installer compilation (`.exe` / `.msi`).

---

## 3. Technology Stack

| Layer | Technologies Implemented |
|---|---|
| **Frontend** | React 18 (JavaScript), Tailwind CSS, Recharts, Lucide Icons, Webpack 5 (standard React structure, no Vite) |
| **Backend** | Python 3.12, FastAPI, Pydantic v2, Uvicorn, WebSockets (`/ws/live`), PyJWT, bcrypt, `prometheus-client` |
| **Database** | SQLite 3 (`WAL` mode, `PRAGMA foreign_keys = ON`, versioned SQL migrations, indexes, safe transactions) |
| **Desktop** | Tauri v2 (`desktop/src-tauri`), compiled on GitHub Actions `windows-latest` runner |
| **Monitoring Integrations** | `psutil`, `Smartmontools (smartctl 7.5)`, `ClamAV (clamscan 1.5.5)`, `NVIDIA nvidia-smi`, Windows CIM / Linux `/proc` & DMI |
| **DevOps Ecosystem (10 Tools)** | Git, GitHub, Apache Maven (`3.9`), Jenkins (`:8090`), SonarQube (`:9000`), Sonatype Nexus 3 (`:8081`), Docker, Kubernetes (`kind v1.31.2`), Prometheus (`:9090`), Grafana (`:3001`) |
| **Security & QA** | Pytest, Jest + React Testing Library, Playwright (Chrome E2E), JUnit 5 + JaCoCo, Gitleaks, Trivy |

---

## 4. Architecture Diagram

See full architectural breakdown in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

```mermaid
flowchart LR
    Agent["Native Host Agent (psutil, nvidia-smi, smartctl, clamscan)"] -->|"X-Agent-Token HTTP"| API["FastAPI Backend (:8000 / K8s :30800)"]
    API --> SQLite[("SQLite 3 WAL + PVC")]
    Web["React 18 Web UI (:3000 / K8s :30080)"] <-->|"REST + WebSocket"| API
    Desktop["Tauri v2 Desktop Client"] <-->|"Hybrid Local/Remote"| API
    Prom["Prometheus (:9090)"] -->|"Scrape /metrics"| API
    Prom --> Graf["Grafana (:3001)"]
```

---

## 5. Setup & Startup Instructions

### Local Development (Windows 11)
```powershell
# 1. Create virtual environment & install backend dependencies
python -m venv .venv
.\.venv\Scripts\pip.exe install -r backend\requirements.txt

# 2. Start FastAPI backend on http://127.0.0.1:8000
$env:PYTHONPATH = "."
.\.venv\Scripts\uvicorn.exe backend.app.main:app --host 127.0.0.1 --port 8000

# 3. In a second terminal, start React frontend on http://127.0.0.1:3000
Set-Location frontend
npm.cmd install
npm.cmd start
```

### Running the External Host Monitoring Agent (Centralized Mode)
```powershell
$env:PYTHONPATH = "."
$env:SERVERPULSE_SERVER_URL = "http://127.0.0.1:8000"
$env:SERVERPULSE_AGENT_TOKEN = "<ISSUED_SP_AGENT_TOKEN>"
.\.venv\Scripts\python.exe -m agent.serverpulse_agent --interval 5
```

### Running All Automated Tests
```powershell
$env:PYTHONPATH = "."
.\.venv\Scripts\pytest.exe tests/backend tests/integration tests/e2e -v
Set-Location frontend; npm.cmd test; Set-Location ..
Set-Location java-component; mvn clean test package; Set-Location ..
```

---

## 6. DevOps Pipeline, Ports & Evidence Documentation

- **System Architecture:** [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)
- **15-Stage Jenkins CI/CD Pipeline & Toolchain:** [docs/DEVOPS_PIPELINE.md](docs/DEVOPS_PIPELINE.md)
- **Automated Testing & Security Scan Report:** [docs/TESTING_REPORT.md](docs/TESTING_REPORT.md)
- **Verified Ports & Service URLs:** [docs/PORTS_AND_SERVICES.md](docs/PORTS_AND_SERVICES.md)
- **Environment Audit:** [docs/ENVIRONMENT_INSPECTION.md](docs/ENVIRONMENT_INSPECTION.md)
- **Known Limitations:** [docs/KNOWN_LIMITATIONS.md](docs/KNOWN_LIMITATIONS.md)
- **35 Genuine Presentation Screenshots & Index:** [evidence/README.md](evidence/README.md)
