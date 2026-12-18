# ServerPulse

**Unified System Health and Infrastructure Monitoring**  
**Author / Project Owner:** Wajahat

---

## Project Overview

ServerPulse is a centralized and standalone system health monitoring platform engineered with a full DevOps CI/CD and observability lifecycle. It provides real hardware telemetry, storage health diagnostics, network and process monitoring, ClamAV security scanning integration, configurable SQLite-persisted alerting, and a restrained commercial HCI web/desktop interface.

## Milestone Implementation Status

- [x] **Milestone 1 — Environment Inspection & Foundation** *(Completed)*
  - Read-only Windows 11 + WSL2 Ubuntu environment & infrastructure audit ([docs/ENVIRONMENT_INSPECTION.md](docs/ENVIRONMENT_INSPECTION.md), [docs/PORTS_AND_SERVICES.md](docs/PORTS_AND_SERVICES.md))
  - Modular repository layout & Git initialization (`Wajahat <waseef@gmail.com>`)
  - SQLite persistence engine with versioned migrations, WAL mode, foreign keys, and safe transactions (`backend/app/database.py`, `backend/app/migrations/001_initial_schema.sql`)
  - FastAPI REST foundation with JWT RBAC bootstrap, device registration, honest empty-state overview, settings/alert threshold APIs, `/api/v1/health`, and Prometheus `/metrics`
  - React 18 + Tailwind CSS + Recharts + Lucide UI foundation (Webpack 5, standard React `public/` + `src/` structure, all 13 routes wired, dark/light themes)
  - Automated backend (`pytest`) and frontend (`jest`) foundation test suites verified
- [ ] **Milestone 2 — Core Monitoring & Agent Communication** *(Next)*
- [ ] **Milestone 3 — Hardware, SMART, Network, Processes, ClamAV & Alerts**
- [ ] **Milestone 4 — Tauri Desktop Application**
- [ ] **Milestone 5 — Full DevOps CI/CD & Observability Pipeline**
- [ ] **Milestone 6 — End-to-End QA, Security Scans, Screenshots & Presentation Evidence**

## Quick Local Development Startup

### 1. Start FastAPI Backend (`http://localhost:8000`)
```powershell
$env:PYTHONPATH = "."
.\.venv\Scripts\uvicorn.exe backend.app.main:app --host 127.0.0.1 --port 8000
```

### 2. Start React Web Dashboard (`http://localhost:3000`)
```powershell
Set-Location frontend
npm.cmd start
```

### 3. Run Automated Foundation Tests
```powershell
# Backend tests
$env:PYTHONPATH = "."
.\.venv\Scripts\pytest.exe tests/backend -v

# Frontend tests
Set-Location frontend
npm.cmd test
```
