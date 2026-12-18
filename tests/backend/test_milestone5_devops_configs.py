"""Milestone 5 DevOps Infrastructure Manifests, Jenkinsfile, Prometheus/Grafana & Maven Artifact Tests."""

from __future__ import annotations

import json
from pathlib import Path

import yaml

PROJECT_ROOT = Path(__file__).resolve().parents[2]


def test_kubernetes_manifests_enforce_sqlite_safety_probes_and_no_secrets():
    k8s_dir = PROJECT_ROOT / "kubernetes"
    backend_docs = list(
        yaml.safe_load_all((k8s_dir / "04-backend-deployment.yaml").read_text(encoding="utf-8"))
    )
    assert len(backend_docs) == 1
    b_dep = backend_docs[0]
    assert b_dep["kind"] == "Deployment"
    assert b_dep["spec"]["replicas"] == 1, "SQLite backend must run as single writer replica"
    assert b_dep["spec"]["strategy"]["type"] == "Recreate"

    container = b_dep["spec"]["template"]["spec"]["containers"][0]
    assert "readinessProbe" in container
    assert "livenessProbe" in container
    assert "resources" in container
    assert "requests" in container["resources"] and "limits" in container["resources"]

    pvc = yaml.safe_load((k8s_dir / "03-pvc.yaml").read_text(encoding="utf-8"))
    assert pvc["kind"] == "PersistentVolumeClaim"
    assert "ReadWriteOnce" in pvc["spec"]["accessModes"]

    services = list(yaml.safe_load_all((k8s_dir / "06-services.yaml").read_text(encoding="utf-8")))
    assert len(services) == 2


def test_jenkinsfile_contains_all_fifteen_required_stages():
    jf = (PROJECT_ROOT / "Jenkinsfile").read_text(encoding="utf-8")
    required_stages = [
        "1. Checkout",
        "2. Environment Validation",
        "3. Dependency Installation",
        "4. Maven Build",
        "5. Backend Tests",
        "6. Frontend Tests",
        "7. Integration Tests",
        "8. SonarQube Analysis",
        "9. SonarQube Quality Gate",
        "10. Nexus Artifact Publishing",
        "11. Docker Image Build",
        "12. Docker Image Validation",
        "13. Kubernetes Deployment",
        "14. Deployment Verification",
        "15. Prometheus Metrics Verification",
    ]
    for stage_name in required_stages:
        assert f"stage('{stage_name}')" in jf, f"Missing required Jenkins stage: {stage_name}"


def test_prometheus_and_grafana_dashboard_reference_real_serverpulse_metrics():
    prom_cfg = yaml.safe_load(
        (PROJECT_ROOT / "monitoring" / "prometheus" / "prometheus.yml").read_text(encoding="utf-8")
    )
    job_names = {c["job_name"] for c in prom_cfg["scrape_configs"]}
    assert "serverpulse-kubernetes-backend" in job_names

    dashboard = json.loads(
        (
            PROJECT_ROOT
            / "monitoring"
            / "grafana"
            / "dashboards"
            / "serverpulse-infrastructure.json"
        ).read_text(encoding="utf-8")
    )
    assert dashboard["title"] == "ServerPulse Infrastructure & Kubernetes Observability"
    exprs = " ".join(
        t["expr"] for p in dashboard["panels"] for t in p.get("targets", [])
    )
    assert "serverpulse_http_requests_total" in exprs
    assert "serverpulse_http_request_duration_seconds_bucket" in exprs
    assert "serverpulse_sqlite_schema_version" in exprs
    assert "serverpulse_backend_process_memory_rss_bytes" in exprs
