# ServerPulse — Presentation Evidence & Screenshots Index

**Captured on:** 2026-12-19  
**Project:** ServerPulse — Built by Wajahat

Every screenshot in [screenshots/](screenshots/) is a **genuine capture** taken directly from running ServerPulse services, live DevOps web dashboards, or verbatim command outputs from real executions. No results were fabricated or edited.

---

## 1. Application Screenshots (Live ServerPulse Web UI)

| # | Screenshot | Tool / Page Shown | What Was Executed & Proved | Status |
|---|---|---|---|---|
| 01 | [01_serverpulse_dashboard.png](screenshots/01_serverpulse_dashboard.png) | ServerPulse Overview (`:3000/`) | Live KPIs (2 hosts, 1 online, real CPU/RAM/Storage/Uptime), live fleet table, recent threshold alert, and audit event log | **PASS** |
| 02 | [02_device_management.png](screenshots/02_device_management.png) | Device Management (`:3000/devices`) | Multi-device fleet inventory (`Wajahatkhan (Local Host)` + `WSL2-Build-Server`), status badges, hardware summary, and destructive delete control | **PASS** |
| 03 | [03_device_details.png](screenshots/03_device_details.png) | Device Details (`:3000/devices/:id`) | Individual host identification, Intel i9-14900HX, RTX 5070, OS/IP/MAC, and live metrics | **PASS** |
| 04 | [04_cpu_ram_monitoring.png](screenshots/04_cpu_ram_monitoring.png) | CPU & Hardware (`:3000/hardware`) | Genuine CPU load/frequency, honest `Unavailable` Windows CPU thermal label, Motherboard/BIOS, and live NVIDIA RTX 5070 GPU metrics (`nvidia-smi`) | **PASS** |
| 04b | [04b_memory_monitoring.png](screenshots/04b_memory_monitoring.png) | Memory Monitoring (`:3000/memory`) | Total/Used/Available RAM (`15.7 GB`) and Recharts area chart from persisted SQLite snapshots | **PASS** |
| 05 | [05_storage_health_smart.png](screenshots/05_storage_health_smart.png) | Storage Health (`:3000/storage`) | Clear separation of logical `C:\` filesystem usage vs. physical `SAMSUNG MZAL81T0HFLB-00BL2` NVMe SMART telemetry (`smartctl 7.5`: `PASSED`, `39 °C`, `1,876` power-on hrs, `1%` SSD wear) | **PASS** |
| 06 | [06_network_monitoring.png](screenshots/06_network_monitoring.png) | Network Monitoring (`:3000/network`) | Active NICs, IPv4/MAC, upload/download rates, total traffic, and live TCP/UDP socket table | **PASS** |
| 07 | [07_process_monitoring.png](screenshots/07_process_monitoring.png) | Process Monitoring (`:3000/processes`) | Live Windows running processes (`PID`, CPU %, RAM RSS), protected OS process indicators, confirmed Terminate controls, and OS services list | **PASS** |
| 08 | [08_security_scanning_clamav.png](screenshots/08_security_scanning_clamav.png) | Security Scanning (`:3000/security`) | Live `ClamAV 1.5.5` engine ready status and completed quick scan record (`14` files scanned, `0` infected) | **PASS** |
| 09 | [09_alerts_management.png](screenshots/09_alerts_management.png) | Alerts (`:3000/alerts`) | SQLite-persisted `High Memory Utilization` alert with working Acknowledge/Resolve lifecycle actions and configurable alert rules table | **PASS** |
| 10 | [10_historical_charts.png](screenshots/10_historical_charts.png) | Historical Monitoring (`:3000/history`) | Multi-chart Recharts history (CPU/RAM %, Network throughput KB/s, Storage % & GPU temp °C) from stored SQLite snapshots | **PASS** |

---

## 2. DevOps Toolchain Screenshots

| # | Screenshot | Tool Shown | What Was Executed & Proved | Status |
|---|---|---|---|---|
| 11 | [11_github_repository.png](screenshots/11_github_repository.png) | GitHub (`wajahatkhan11/serverpulse`) | Live public repository structure, README, branches, and tags | **PASS** |
| 12 | [12_git_commit_history.png](screenshots/12_git_commit_history.png) | GitHub Commit History | Meaningful milestone commits and merged Pull Requests authored by `Wajahat` | **PASS** |
| 13 | [13_jenkins_login_port_8090.png](screenshots/13_jenkins_login_port_8090.png) | Jenkins (`http://localhost:8090/login`) | Live Jenkins server running on authorized port `8090` with authentication enforced (`wajahat` administrator configured; authenticated UI dashboard & visual Stage View can be shown live after signing in as `wajahat`) | **PASS** *(Auth-gated UI noted honestly)* |
| 14 | [14_jenkins_pipeline_15_stages.png](screenshots/14_jenkins_pipeline_15_stages.png) | Jenkins Build #2 Log Summary | Verbatim Jenkins Build #2 execution proving all 15 pipeline stages executed and ended `Finished: SUCCESS` | **PASS** |
| 17 | [17_maven_build_output.png](screenshots/17_maven_build_output.png) | Apache Maven (`3.9.16`) | Verbatim `mvn test` execution for `serverpulse-deployment-verifier` (`4/4` JUnit 5 tests passed) | **PASS** |
| 18 | [18_sonarqube_project_dashboard.png](screenshots/18_sonarqube_project_dashboard.png) | SonarQube (`http://localhost:9000`) | Live SonarQube project view for `serverpulse` | **PASS** |
| 19 | [19_sonarqube_quality_gate.png](screenshots/19_sonarqube_quality_gate.png) | SonarQube Activity / Quality Gate | Live SonarQube analysis activity confirming `Quality Gate: OK` (`sonarqube-quality-gate.json`) | **PASS** |
| 20 | [20_nexus_repository_artifacts.png](screenshots/20_nexus_repository_artifacts.png) | Sonatype Nexus 3 (`http://localhost:8081`) | Live Nexus `serverpulse-maven` repository hosting published `serverpulse-deployment-verifier-1.0.2.jar` | **PASS** |
| 21 | [21_docker_images.png](screenshots/21_docker_images.png) | Docker Images | Verbatim `docker images` showing `serverpulse-backend:1.0.2` (`283MB`) and `serverpulse-frontend:1.0.2` (`75.9MB`) | **PASS** |
| 22 | [22_docker_containers.png](screenshots/22_docker_containers.png) | Docker Containers | Verbatim `docker ps` showing active `sonarqube`, `nexus`, `serverpulse-prometheus`, `serverpulse-grafana`, and `kind` control-plane | **PASS** |
| 23 | [23_kubernetes_pods.png](screenshots/23_kubernetes_pods.png) | Kubernetes Pods (`kind-serverpulse`) | Verbatim `kubectl -n serverpulse get pods -o wide` (`1/1` backend + `2/2` frontend `Running`) and `describe deployment` | **PASS** |
| 24 | [24_kubernetes_services.png](screenshots/24_kubernetes_services.png) | Kubernetes Services & PVC | Verbatim `kubectl -n serverpulse get svc,deploy,pvc` showing NodePorts `30800`/`30080` and `Bound` `1Gi` `RWO` PVC | **PASS** |
| 25 | [25_prometheus_targets.png](screenshots/25_prometheus_targets.png) | Prometheus (`http://localhost:9090/targets`) | Live Prometheus targets scraping `serverpulse-kubernetes-backend` (`127.0.0.1:30800/metrics`) in `UP` state | **PASS** |
| 26 | [26_prometheus_metrics.png](screenshots/26_prometheus_metrics.png) | Prometheus Metrics Graph | Live PromQL query `serverpulse_http_requests_total` returning genuine time-series metrics | **PASS** |
| 27 | [27_grafana_dashboard.png](screenshots/27_grafana_dashboard.png) | Grafana (`http://localhost:3001`) | Live `ServerPulse Infrastructure & Kubernetes Observability` dashboard displaying `UP (HEALTHY)`, SQLite Schema `v1`, `59.4 MiB` Backend RSS, FastAPI request rates, and p95 latency | **PASS** |

---

## 3. Testing, Security & Port Verification Screenshots

| # | Screenshot | Verification Proved | Status |
|---|---|---|---|
| 28 | [28_backend_test_output.png](screenshots/28_backend_test_output.png) | `pytest tests/backend -v` — `17 passed` (including live `smartctl` and `ClamAV`) | **PASS** |
| 29 | [29_frontend_test_output.png](screenshots/29_frontend_test_output.png) | `npm test` (Jest + React Testing Library) — `3 passed` | **PASS** |
| 30 | [30_integration_test_output.png](screenshots/30_integration_test_output.png) | `pytest tests/integration -v` — `1 passed` (Agent + WebSocket) | **PASS** |
| 31 | [31_e2e_test_output.png](screenshots/31_e2e_test_output.png) | `pytest tests/e2e/test_e2e_serverpulse.py -v` — `1 passed` (Playwright Chrome E2E) | **PASS** |
| 32 | [32_security_scan_reports.png](screenshots/32_security_scan_reports.png) | Real `Gitleaks` (`0` secrets) + `Trivy 0.77.0` container vulnerability summary | **PASS** |
| 33 | [33_application_health_checks.png](screenshots/33_application_health_checks.png) | Live `/api/v1/health` JSON (`:8000` & K8s `:30800`) + Java verifier CLI `[PASS]` | **PASS** |
| 34 | [34_listening_ports_output.png](screenshots/34_listening_ports_output.png) | Actual Windows `Get-NetTCPConnection` & WSL2 `ss -tlnp` listening ports | **PASS** |
| 35 | [35_application_browser_url.png](screenshots/35_application_browser_url.png) | Live Kubernetes-deployed ServerPulse SPA accessed at `http://127.0.0.1:30080/` | **PASS** |
| 36 | [36_service_verification.png](screenshots/36_service_verification.png) | Real Windows Terminal live HTTP `200` verification across Kubernetes Frontend, Backend, Metrics, Prometheus & Grafana | **PASS** |
| 37 | [37_jenkins_auto_triggered_pipeline.png](screenshots/37_jenkins_auto_triggered_pipeline.png) | Live Jenkins `ServerPulse-Pipeline` Stage View showing auto-triggered Build `#5` GREEN (22 passed, 0 failed) & SonarQube Quality Gate `Passed` | **PASS** |
| 38 | [38_jenkins_scm_trigger_build5.png](screenshots/38_jenkins_scm_trigger_build5.png) | Live Jenkins Build `#5` detail proving **`Started by an SCM change`** for GitHub commit `e039a4f` by `Wajahat` | **PASS** |
| 39 | [39_kubernetes_hpa_live.png](screenshots/39_kubernetes_hpa_live.png) | Real Windows Terminal `kubectl -n serverpulse describe hpa serverpulse-frontend-hpa` showing live CPU `2%/70%`, Memory `36%/80%`, `ScalingActive: True (ValidMetricFound)` | **PASS** |
| 40 | [40_kubernetes_terminal_overview.png](screenshots/40_kubernetes_terminal_overview.png) | Real Windows Terminal `kubectl get nodes`, `kubectl -n serverpulse get hpa,pods,svc`, `top pods`, and `docker ps` running in Docker Desktop | **PASS** |
| 41 | [41_jenkins_build9_success.png](screenshots/41_jenkins_build9_success.png) | Live Jenkins Build `#9` (`Started by an SCM change`, `65bf1c0`) — all 15/15 stages **`SUCCESS`** (`291.6s`) | **PASS** |

> **Note:** All 16 terminal evidence screenshots (`12`, `17`, `21`–`24`, `28`–`34`, `36`, `39`, `40`) were executed live inside Windows Terminal (`powershell.exe`) and captured directly from the native terminal window.
