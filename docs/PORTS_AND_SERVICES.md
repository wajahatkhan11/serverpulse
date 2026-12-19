# ServerPulse — Ports and Services Verification Registry

**Last Verified:** 2026-12-19 (Milestone 6 Final Live Verification)

All ports and URLs below were verified live via Windows `Get-NetTCPConnection`, WSL2 `ss -tlnp`, `docker ps`, `kubectl -n serverpulse get svc`, and live HTTP health checks (see [34_listening_ports_output.png](../evidence/screenshots/34_listening_ports_output.png) and [36_service_verification.png](../evidence/screenshots/36_service_verification.png)).

---

## Verified Service Registry

| Service | Purpose | Port | Protocol | Location | Actual URL | Verified Status | Auth Required | Verification Method |
|---|---|---:|---|---|---|---|---|---|
| **ServerPulse FastAPI Backend (Local)** | Host-mode REST API, WebSocket `/ws/live`, SQLite WAL, `/metrics` | `8000` | HTTP / WS | Local Windows host (`.venv`) | `http://127.0.0.1:8000` | Verified `HTTP 200` (`healthy`) | JWT Bearer / `X-Agent-Token` (`/api/v1/health` & `/metrics` public) | `Invoke-RestMethod http://127.0.0.1:8000/api/v1/health` |
| **ServerPulse React Frontend (Local)** | Web monitoring dashboard (13 routes) | `3005` *(changed from `3000` to avoid conflict with user's other Node project)* | HTTP | Local Windows host | `http://127.0.0.1:3005` | Verified Free & Configured | Operator JWT login | `Get-NetTCPConnection -LocalPort 3005` |
| **Kubernetes Frontend Service** | Orchestrated Nginx + React SPA (`replicas: 2`) | `30080` | HTTP | Local `kind-serverpulse` cluster | `http://127.0.0.1:30080` | Verified `HTTP 200` (`2/2 Running`) | Operator JWT login | `kubectl -n serverpulse get svc` + Chrome check |
| **Kubernetes Backend Service** | Orchestrated FastAPI + SQLite PVC (`replicas: 1`, `Recreate`) | `30800` | HTTP / WS | Local `kind-serverpulse` cluster | `http://127.0.0.1:30800` | Verified `HTTP 200` (`1/1 Running`) | JWT Bearer / `X-Agent-Token` | `java -jar serverpulse-deployment-verifier-1.0.0.jar --base-url http://127.0.0.1:30800` |
| **Jenkins CI/CD** | 15-stage primary CI/CD pipeline (`ServerPulse-Pipeline`) | `8090` | HTTP | Local WSL2 Ubuntu (`jenkins.service`) | `http://localhost:8090` | Verified `HTTP 200` (`active`) | Yes (`wajahat` administrator) | `curl -I http://127.0.0.1:8090/login` + `ss -tlnp` |
| **SonarQube LTS** | Static analysis, coverage & Quality Gate (`serverpulse`) | `9000` | HTTP | Local WSL2 Docker (`sonarqube`) | `http://localhost:9000/dashboard?id=serverpulse` | Verified `status: UP` (`QG: OK`) | Yes (Token / Admin) | `curl http://127.0.0.1:9000/api/system/status` |
| **Sonatype Nexus 3** | Hosted Maven repository (`serverpulse-maven`) | `8081` | HTTP | Local WSL2 Docker (`nexus`) | `http://localhost:8081/#browse/browse:serverpulse-maven` | Verified `HTTP 200` | Yes (`nexus-credentials`) | `curl http://127.0.0.1:8081/service/rest/v1/status` |
| **Prometheus** | Infrastructure & FastAPI metrics scraping (5s interval) | `9090` | HTTP | Local WSL2 Docker (`serverpulse-prometheus`) | `http://localhost:9090/targets` | Verified `Prometheus Server is Healthy.` | Localhost-bound (`127.0.0.1`) | `curl http://127.0.0.1:9090/-/healthy` |
| **Grafana OSS `11.3.1`** | Infrastructure & Kubernetes observability dashboards | `3001` | HTTP | Local WSL2 Docker (`serverpulse-grafana`) | `http://localhost:3001/d/serverpulse-infra-v1/` | Verified `{"database":"ok"}` | Admin (`wajahat`) / Localhost Viewer | `curl http://127.0.0.1:3001/api/health` |
| **GitHub Repository & Remote CI** | Source control, PRs (#1–#4), tags & Tauri Windows desktop builder | `443` | HTTPS | Remote GitHub | `https://github.com/wajahatkhan11/serverpulse` | Verified Live | GitHub account (`wajahatkhan11`) | `gh repo view wajahatkhan11/serverpulse` |

---

## Port Conflict Prevention Notes

- Grafana is bound to `127.0.0.1:3001` to avoid conflicting with the local React development server on `3000`.
- Jenkins was reconfigured from `8080` to `8090` per user authorization (`A2`).
- Windows host port `9080` (`NahimicService`) and `27017` (`mongod`) are avoided.
- All administrative interfaces (`8090`, `9090`, `3001`, `30080`, `30800`) are bound to localhost rather than exposed publicly.
