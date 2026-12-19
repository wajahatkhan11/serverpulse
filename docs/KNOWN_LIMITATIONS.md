# ServerPulse — Known Limitations & Engineering Trade-offs

This document transparently records genuine technical boundaries and environment constraints observed during development and verification.

1. **Windows CPU Die Temperature Sensor Availability:**
   - Standard unprivileged Windows APIs (`psutil`) do not expose raw Intel Core i9 CPU package die temperatures without a kernel-mode ring-0 driver (such as LibreHardwareMonitor/WinRing0). ServerPulse strictly displays `Unavailable` for CPU temperature on Windows rather than fabricating values, while displaying genuine live GPU temperatures (`nvidia-smi`) and NVMe SSD temperatures (`smartctl`).
2. **SQLite Single-Writer Concurrency in Kubernetes:**
   - Because ServerPulse uses SQLite (`ReadWriteOnce` PersistentVolumeClaim), the Kubernetes `serverpulse-backend` Deployment is intentionally constrained to `replicas: 1` with `strategy.type: Recreate`. Horizontal multi-replica backend scaling would require migrating to a client-server RDBMS (e.g., PostgreSQL) in a future release.
3. **Containerized vs. Native Host Sensor Access:**
   - The FastAPI server and React frontend run inside Docker/Kubernetes containers, whereas hardware monitoring agents (`agent/serverpulse_agent`) must execute natively on monitored Windows/Linux hosts so `psutil`, `nvidia-smi`, `smartctl`, and `clamscan` can read physical host hardware directly.
4. **Host RAM Constraints (16 GB Laptop):**
   - Running Windows 11, Chrome, WSL2 Ubuntu, Jenkins, SonarQube, Sonatype Nexus 3, `kind` Kubernetes, Prometheus, and Grafana concurrently consumes significant RAM (~4.5–6 GB inside WSL2 alone). Infrastructure services should be started on demand for CI/CD runs and university demonstrations and stopped afterward (`docker stop ...`).
5. **Local Rust Toolchain Omitted by Design:**
   - Per user authorization to avoid installing ~1.5 GB of Rust + MSVC Build Tools permanently on the laptop, the Tauri v2 Windows desktop installer (`.exe` / `.msi`) is compiled remotely on GitHub Actions (`windows-latest`) via `.github/workflows/tauri-desktop-build.yml` rather than locally.
6. **Non-Elevated Windows Process & Socket Visibility:**
   - When the local agent runs without Administrator elevation on Windows, certain elevated OS processes and system socket PIDs return `AccessDenied`; ServerPulse labels those entries `restricted` / `Protected` transparently.
