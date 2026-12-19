"""ServerPulse FastAPI Application Entrypoint."""

from __future__ import annotations

import time
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware

from backend.app.config import get_settings
from backend.app.database import run_migrations
from backend.app.metrics import HTTP_REQUEST_DURATION_SECONDS, HTTP_REQUESTS_TOTAL
from backend.app.routers import (
    agent,
    alerts,
    auth,
    devices,
    health,
    overview,
    processes,
    security,
    settings as settings_router,
)
from backend.app.security import ensure_bootstrap_admin_if_configured


@asynccontextmanager
async def lifespan(_app: FastAPI):
    run_migrations()
    ensure_bootstrap_admin_if_configured()
    try:
        yield
    finally:
        await agent.stop_background_local_collector()


def create_app() -> FastAPI:
    cfg = get_settings()
    app = FastAPI(
        title="ServerPulse API",
        description="Unified System Health and Infrastructure Monitoring Platform — Built by Wajahat",
        version=cfg.app_version,
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=cfg.cors_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @app.middleware("http")
    async def prometheus_http_middleware(request: Request, call_next):
        start = time.perf_counter()
        response = await call_next(request)
        duration = time.perf_counter() - start
        route = request.scope.get("route")
        endpoint = getattr(route, "path", request.url.path)
        HTTP_REQUEST_DURATION_SECONDS.labels(method=request.method, endpoint=endpoint).observe(duration)
        HTTP_REQUESTS_TOTAL.labels(
            method=request.method,
            endpoint=endpoint,
            status_code=str(response.status_code),
        ).inc()
        return response

    app.include_router(health.router)
    app.include_router(auth.router)
    app.include_router(overview.router)
    app.include_router(devices.router)
    app.include_router(agent.router)
    app.include_router(processes.router)
    app.include_router(security.router)
    app.include_router(alerts.router)
    app.include_router(settings_router.router)
    return app


app = create_app()
