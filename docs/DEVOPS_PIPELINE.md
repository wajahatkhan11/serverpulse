# ServerPulse — DevOps Engineering Pipeline

**Primary CI/CD Orchestrator:** Jenkins (`http://localhost:8090`, Administrator: `wajahat`)  
**Source Repository:** `https://github.com/wajahatkhan11/serverpulse`

---

## 1. End-to-End CI/CD Flow

```mermaid
flowchart TD
    G["Git (Local Feature Branches & Tags)"] --> GH["GitHub (wajahatkhan11/serverpulse + Pull Requests)"]
    GH --> J["Jenkins Pipeline on :8090 (Jenkinsfile — 15 Stages)"]
    J --> S1["1. Checkout & 2. Environment Validation + Gitleaks"]
    S1 --> S3["3. Dependency Install & 4. Apache Maven Build (Java Verifier JAR)"]
    S3 --> S5["5. Backend Pytest & 6. Frontend Jest & 7. Integration Tests"]
    S5 --> SQ["8. SonarQube Analysis (:9000) & 9. Quality Gate"]
    SQ --> NX["10. Sonatype Nexus 3 (:8081) Artifact Publish & HTTP Verify"]
    NX --> DK["11. Docker Build (Backend + Frontend) & 12. Trivy Scan + Smoke Test"]
    DK --> K8S["13. Kubernetes Deployment (kind-serverpulse) & 14. Java Verifier Health Check"]
    K8S --> PM["15. Prometheus (:9090) Scrape Verify -> Grafana (:3001) Dashboards"]
```

---

## 2. All 10 Required DevOps Technologies

| # | Technology | Role in ServerPulse |
|---|---|---|
| 1 | **Git** | Local branching (`feature/milestone-*`), meaningful commit history authored by `Wajahat`, semantic version tags (`v0.1.0-milestone1` .. `v1.0.0`). |
| 2 | **GitHub** | Central repository `wajahatkhan11/serverpulse`, Pull Requests (#1–#4), release tags, and remote `windows-latest` GitHub Actions workflow compiling the downloadable Tauri desktop installer. |
| 3 | **Apache Maven** | Builds, tests (JUnit 5 + JaCoCo), and shades `java-component/` (`com.wajahat.serverpulse:serverpulse-deployment-verifier`), a real Java 17/21 CLI used in Jenkins Stages 12, 14, and 15 to verify `/api/v1/health` JSON contracts and `/metrics` Prometheus exposition. |
| 4 | **Jenkins** | Reused existing WSL2 Ubuntu `jenkins.service` reconfigured to `http://localhost:8090` with administrator user `wajahat`, executing the 15-stage declarative `Jenkinsfile`. |
| 5 | **SonarQube** | Reused existing WSL2 Docker container (`http://localhost:9000`), analyzing Python backend, React JS frontend, and Java Maven code with coverage reports and enforcing Quality Gate pass/fail in Stage 9. |
| 6 | **Sonatype Nexus 3** | Reused existing WSL2 Docker container (`http://localhost:8081`) with hosted Maven repository `serverpulse-maven`, storing versioned `serverpulse-deployment-verifier` JAR & POM artifacts verified via HTTP `200` retrieval. |
| 7 | **Docker** | Multi-stage `docker/Dockerfile.frontend` (Node 20 build -> Nginx 1.27 Alpine SPA + API/WS reverse proxy) and non-root `docker/Dockerfile.backend` (Python 3.12-slim + FastAPI + SQLite volume + `HEALTHCHECK`), validated with Trivy vulnerability scanning. |
| 8 | **Kubernetes** | CNCF-conformant `kind` cluster (`kind-serverpulse`, `v1.31.2`) running `namespace: serverpulse`, `ConfigMap`, runtime `Secret`, `PersistentVolumeClaim` (`1Gi` `ReadWriteOnce`), `serverpulse-backend` (`replicas: 1`, `Recreate`), `serverpulse-frontend` (`replicas: 2`), and NodePort Services (`:30080` UI, `:30800` API). |
| 9 | **Prometheus** | On-demand container (`prom/prometheus:v2.55.1` on `:9090`) scraping ServerPulse `/metrics` every 5 seconds. |
| 10 | **Grafana** | On-demand container (`grafana/grafana-oss:11.3.1` on `:3001`) auto-provisioned with Prometheus datasource and `ServerPulse Infrastructure & Kubernetes Observability` dashboard. |

---

## 3. Security Scanning in CI/CD

- **Gitleaks (`gitleaks detect`):** Runs in Stage 2 across Git history to ensure zero API keys, tokens, or passwords are committed. JSON output archived in `reports/gitleaks-report.json`.
- **Trivy (`trivy fs` & `trivy image`):** Runs in Stage 12 against repository dependencies, Kubernetes/Docker misconfigurations, and built Docker images. Reports archived in `reports/trivy-fs.json` and `reports/trivy-backend-image.json`.
