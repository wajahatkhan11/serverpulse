# ServerPulse — Development Environment Inspection Report

**Inspected on:** 2026-12-19  
**Project:** ServerPulse — Unified System Health and Infrastructure Monitoring  
**Project Owner:** Wajahat  
**Workspace:** `c:\Users\wajer danger\Desktop\Semester 7\Dev ops\Devops final`

---

## 1. Host Hardware & Operating System Baseline

| Property | Verified Value |
|---|---|
| Operating System | Microsoft Windows 11 Home (`10.0.26300`) |
| CPU | Intel(R) Core(TM) i9-14900HX (24 physical cores, 32 logical processors) |
| Physical RAM | 16 GB (`16,494,456 KB` visible; ~3.7 GB free during inspection) |
| GPU | NVIDIA GeForce RTX 5070 Laptop GPU (`8151 MiB` VRAM, Driver `621.47`) |
| Primary Storage | `SAMSUNG MZAL81T0HFLB-00BL2` NVMe SSD (~1.02 TB, `Healthy`) |
| WSL2 Distributions | `Ubuntu` (WSL2, Ubuntu 26.04.1 LTS) and `docker-desktop` (WSL2) |

> **Resource Constraint Note:** With 16 GB total RAM, running Windows 11 + IDE + WSL2 + Jenkins + SonarQube + Nexus + Docker Desktop Kubernetes simultaneously would exhaust host memory. Infrastructure services must only be started on demand for build/deployment verification rather than left permanently running in the background.

---

## 2. Installed Tools & Versions (Verified)

### Windows 11 Host
| Tool | Status | Version / Path |
|---|---|---|
| Git | Installed | `git version 2.53.0.windows.2` (`PortableGit\cmd\git.exe`) |
| GitHub CLI (`gh`) | Installed & Authenticated | Logged in to `github.com` as `wajahatkhan11` (`repo`, `workflow`, `read:org`, `gist` scopes) |
| Python | Installed | `Python 3.12.7` (`C:\Program Files\Python312\python.exe`) |
| Python Key Libraries | Partial | Global: `fastapi 0.165.0`, `uvicorn 0.55.0`, `pydantic 2.14.4`, `httpx 0.29.0`, `pytest 9.2.0`, `sqlite3`. Missing globally (to be installed in workspace `.venv` only): `psutil`, `websockets`, `prometheus-client`, `pyjwt`, `bcrypt`, `playwright` |
| Node.js & npm | Installed | `Node.js v24.13.1`, `npm 11.8.0` |
| Java (JDK) | Installed | Microsoft OpenJDK `21.0.11` LTS (plus Corretto 17 via Chocolatey) |
| Apache Maven | Installed | `Apache Maven 3.9.16` (`C:\ProgramData\chocolatey\lib\maven\...`) |
| Docker CLI & Desktop | Installed (Stopped) | `Docker version 29.9.3`, `Docker Desktop.exe` present (`com.docker.service` currently `Stopped`) |
| Kubernetes CLI (`kubectl`) | Installed | `Client Version: v1.36.1`, context `docker-desktop` configured |
| Helm | Installed | `C:\Users\wajer danger\AppData\Local\Programs\helm\helm.exe` |
| NVIDIA SMI (`nvidia-smi`) | Installed & Functional | `C:\Windows\system32\nvidia-smi.exe` — returns live GPU utilization, VRAM, temperature, and driver version |
| Chocolatey | Installed | `Chocolatey v2.7.4` |
| Rust / Cargo (`rustc`, `cargo`) | Not Installed | Required only if compiling Tauri native binary locally |
| Smartmontools (`smartctl`) | Not Installed | Missing on Windows & WSL2 (Windows `Get-PhysicalDisk` / CIM disk health is available natively) |
| ClamAV (`clamscan`) | Not Installed | Missing on Windows & WSL2 |
| Trivy / Gitleaks | Not Installed | Can be run via lightweight container or standalone CLI binary in CI |

### WSL2 Ubuntu (`Ubuntu`)
| Tool / Service | Status | Details |
|---|---|---|
| Git / Python3 / Java / Maven | Installed | `/usr/bin/git`, `/usr/bin/python3`, `/usr/bin/java`, `/usr/bin/mvn` |
| Jenkins (`jenkins.service`) | Installed (Inactive) | `/usr/bin/jenkins`, systemd unit configured in `/etc/default/jenkins` on `HTTP_PORT=8080`, JVM heap `-Xms512m -Xmx1024m`, Maven tool `'maven3'` and `'sonarscanner'` already configured |
| SonarScanner CLI | Installed | `/usr/local/bin/sonar-scanner` (`/opt/sonar-scanner`) |
| Docker Engine (`docker.service`) | Installed (Inactive) | Native WSL2 Docker daemon managing pre-configured `sonarqube` (`localhost:9000`) and `nexus` (`localhost:8081`, Sonatype Nexus 3) containers |

---

## 3. Existing Configuration & Listening Ports Baseline

### Git Configuration
- **Global Git Config (Left Untouched):** `Wajahat Khan <waseef@gmail.com>`
- **Workspace Local Git Config (Configured for ServerPulse):** `Wajahat <waseef@gmail.com>` on branch `main`

### Currently Listening TCP Ports (At Inspection Time)
- Target DevOps/App ports checked (`3000`, `3001`, `5000`, `5173`, `6443`, `8000`, `8080`, `8081`, `8090`, `9000`, `9090`, `9093`): **None currently bound** (all free while WSL2 and Docker Desktop are stopped).
- Active non-system ports observed on Windows:
  - `1434` (`sqlservr`)
  - `9080` (`NahimicService` — avoid port `9080`)
  - `27017` (`mongod`)
  - `42050` (`OneDrive.Sync.Service`)

---

## 4. Reusability Matrix (Zero Duplicate Infrastructure Policy)

| Ecosystem Component | Reuse / Setup Strategy |
|---|---|
| **Git & GitHub** | Reuse installed Git 2.53 + authenticated `gh` CLI (`wajahatkhan11`). |
| **FastAPI + SQLite + Agent** | Run in isolated workspace `.venv` on Windows (`Python 3.12.7`) with direct access to host CPU, RAM, disk, network, processes, and RTX 5070 `nvidia-smi`. |
| **React Frontend** | Standard React (`public/` + `src/`) built with Webpack 5, Babel, Tailwind CSS, Recharts, and Lucide icons (no Vite). |
| **Apache Maven** | Reuse installed `Maven 3.9.16` + `JDK 21` (and Jenkins `'maven3'` tool in WSL2) for a genuine Java component (`serverpulse-metrics-exporter` / health verifier CLI & library published to Nexus 3). |
| **Jenkins** | Reuse existing WSL2 `jenkins.service` (`http://localhost:8080` — or `8090` if user authorizes port change) rather than installing a second Jenkins instance. |
| **SonarQube** | Reuse existing WSL2 Docker container `sonarqube` (`http://localhost:9000`) and `/opt/sonar-scanner`. |
| **Sonatype Nexus 3** | Reuse existing WSL2 Docker container `nexus` (`http://localhost:8081`). |
| **Docker & Kubernetes** | Reuse installed Docker + `docker-desktop` Kubernetes cluster (`kubectl` context `docker-desktop`) on demand during deployment & verification. |
| **Prometheus & Grafana** | Run either via hosted Grafana Cloud Free Tier or lightweight on-demand containers (`prom/prometheus`, `grafana/grafana-oss`) during monitoring verification — no permanent Windows service installation. |

---

## 5. Operations Requiring User Authorization

Before executing external or host-modifying steps in upcoming milestones, explicit approval is requested for:

1. **GitHub Remote Repository Creation & Push:** Creating `https://github.com/wajahatkhan11/serverpulse` (public or private) and pushing branches/tags.
2. **Jenkins Port & User Reuse (`8080` vs `8090`):** Your existing WSL2 Jenkins runs on `http://localhost:8080` (used by `vprofile-ci-pipeline`). Confirm whether to keep Jenkins on `http://localhost:8080` (recommended so existing lab configuration isn't broken) or reconfigure it to `8090`, and confirm existing admin login / `wajahat` user setup.
3. **Optional Host Utilities (`smartctl`, `clamscan`, `rustc`/`cargo`):**
   - Whether to install `smartmontools` and `clamav` via Chocolatey/WSL so physical SMART attributes and live ClamAV malware scans run natively (otherwise ServerPulse explicitly reports binary installation requirements while still providing real OS disk telemetry).
   - Whether to install Rust (`rustup`) locally to compile a `.exe`/`.msi` Tauri bundle on the laptop, or keep the laptop light and compile the Tauri desktop bundle via a remote GitHub Actions build workflow.
4. **Prometheus & Grafana Runtime Mode:** Confirm whether to run Prometheus (`9090`) and Grafana (`3001`) as temporary on-demand Docker containers during verification (zero permanent install) or connect to a hosted Grafana Cloud account.
