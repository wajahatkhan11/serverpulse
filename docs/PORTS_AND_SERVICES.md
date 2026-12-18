# ServerPulse — Ports and Services Verification Registry

**Last Verified:** 2026-12-19 (Milestone 1 Baseline)

This document records **actual verified** service endpoints, ports, protocols, authentication requirements, and live verification commands. No port is marked active without live `Get-NetTCPConnection` / HTTP health check verification.

---

## Service Port Registry

| Service | Purpose | Configured Port | Protocol | Location | Actual URL | Current Status (M1 Baseline) | Auth Required | Verification Method |
|---|---|---:|---|---|---|---|---|---|
| **ServerPulse FastAPI Backend** | REST API, WebSocket stream, SQLite persistence, `/metrics` | `8000` | HTTP / WS | Local (Workspace `.venv`) | `http://localhost:8000` | Configured in M1 (Verified during test run) | JWT Bearer / `X-Agent-Token` (`/api/v1/health` & `/metrics` public) | `Invoke-RestMethod http://localhost:8000/api/v1/health` |
| **ServerPulse React Frontend** | Web monitoring dashboard (13 views) | `3000` | HTTP | Local / Container | `http://localhost:3000` | Configured in M1 | User session login | `Test-NetConnection localhost -Port 3000` |
| **Jenkins CI/CD** | Primary CI/CD pipeline orchestrator | `8080` *(existing WSL2 config; prompt suggested `8090`)* | HTTP | Local WSL2 Ubuntu (`jenkins.service`) | `http://localhost:8080` | Installed, currently `inactive` (saves RAM until M5) | Yes (`wajahat` admin) | `wsl -d Ubuntu -- systemctl is-active jenkins` |
| **SonarQube** | Static code quality & security analysis | `9000` | HTTP | Local WSL2 Docker (`sonarqube`) | `http://localhost:9000` | Existing container present, stopped until M5 | Yes (Token / Admin) | `Invoke-RestMethod http://localhost:9000/api/system/status` |
| **Sonatype Nexus 3** | Maven & artifact repository manager | `8081` | HTTP | Local WSL2 Docker (`nexus`) | `http://localhost:8081` | Existing container present, stopped until M5 | Yes (`nexus-credentials`) | `Invoke-RestMethod http://localhost:8081/service/rest/v1/status` |
| **Prometheus** | Infrastructure & FastAPI metrics scraping | `9090` | HTTP | On-demand Container / Remote | `http://localhost:9090` | Pending M5 setup | Local-only access | `Invoke-RestMethod http://localhost:9090/-/healthy` |
| **Grafana** | Infrastructure observability dashboards | `3001` *(avoids `3000` conflict with React)* | HTTP | On-demand Container / Remote | `http://localhost:3001` | Pending M5 setup | Yes (Admin login) | `Invoke-RestMethod http://localhost:3001/api/health` |
| **Kubernetes Service** | Orchestrated ServerPulse deployment | NodePort / ClusterIP (TBD in M5) | HTTP | `docker-desktop` K8s context | Pending M5 deployment | Context `docker-desktop` installed; cluster stopped until M5 | Application JWT | `kubectl get svc -n serverpulse` |

---

## Host Port Conflict Notes (Verified via `Get-NetTCPConnection`)

- Port `9080` is occupied on Windows by `NahimicService` (PID `7096`) and is excluded from ServerPulse usage.
- Port `27017` is occupied by local `mongod` and is unused by ServerPulse (ServerPulse uses SQLite).
- Ports `3000`, `3001`, `8000`, `8080`, `8081`, `8090`, `9000`, and `9090` were verified free of background Windows conflicts.
