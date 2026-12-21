import logging
import platform
import time
from datetime import datetime, timezone
from pathlib import Path

import psutil
from fastapi import FastAPI, Request, Response
from prometheus_client import (
    CONTENT_TYPE_LATEST,
    CollectorRegistry,
    Counter,
    Gauge,
    Histogram,
    generate_latest
)

app = FastAPI(
    title="ZeroTouch Cloud",
    description="Automated Cloud Infrastructure and DevSecOps Platform",
    version="1.1.0"
)

started = time.monotonic()
process = psutil.Process()
log = logging.getLogger("uvicorn.error")
registry = CollectorRegistry()


# HTTP Request Monitoring

requests = Counter(
    "zerotouch_http_requests_total",
    "API requests",
    ["route", "status"],
    registry=registry
)


# Response Time Monitoring

latency = Histogram(
    "zerotouch_http_duration_seconds",
    "API response time",
    ["route"],
    registry=registry
)


# Resource Monitoring

def gauge(name, description, reader):
    Gauge(
        "zerotouch_" + name,
        description,
        registry=registry
    ).set_function(reader)


gauge(
    "uptime_seconds",
    "Backend uptime",
    lambda: time.monotonic() - started
)

gauge(
    "memory_bytes",
    "Backend process RSS",
    lambda: process.memory_info().rss
)

gauge(
    "cpu_seconds_total",
    "Backend process CPU time",
    lambda: sum(process.cpu_times()[:2])
)


# Request Monitoring Middleware

@app.middleware("http")
async def measure(request: Request, call_next):

    if request.url.path == "/metrics":
        return await call_next(request)

    start = time.monotonic()
    status = 500

    try:
        response = await call_next(request)
        status = response.status_code
        return response

    finally:
        route = getattr(
            request.scope.get("route"),
            "path",
            "unmatched"
        )

        elapsed = time.monotonic() - start

        requests.labels(route, str(status)).inc()

        latency.labels(route).observe(elapsed)

        log.info(
            "route=%s status=%s duration_ms=%.2f",
            route,
            status,
            elapsed * 1000
        )


# Home API

@app.get("/")
def home():
    return {
        "project": "ZeroTouch Cloud",
        "version": app.version,
        "status": "Running",
        "message": "Welcome to ZeroTouch Cloud"
    }


# Application Health API

@app.get("/health")
def health_check():
    return {
        "status": "Healthy",
        "service": "ZeroTouch Cloud Backend",
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "uptime_seconds": round(
            time.monotonic() - started, 2
        )
    }


# System Information API

@app.get("/api/system")
def system_information():
    return {
        "operating_system": platform.system(),
        "architecture": platform.machine(),
        "python_version": platform.python_version(),
        "cpu_cores": psutil.cpu_count()
    }


# Resource Calculation

def usage(info):
    return {
        "total_gb": round(info.total / (1024 ** 3), 2),
        "used_gb": round(info.used / (1024 ** 3), 2),
        "usage_percent": info.percent
    }


# System Metrics API

@app.get("/api/metrics")
def system_metrics():
    return {
        "cpu_usage_percent": psutil.cpu_percent(interval=1),

        "memory": usage(
            psutil.virtual_memory()
        ),

        "disk": usage(
            psutil.disk_usage(Path.cwd().anchor)
        ),

        "timestamp": datetime.now(timezone.utc).isoformat()
    }


# Prometheus Monitoring Endpoint

@app.get("/metrics", response_class=Response)
def prometheus_metrics():
    return Response(
        generate_latest(registry),
        headers={
            "Content-Type": CONTENT_TYPE_LATEST
        }
    )