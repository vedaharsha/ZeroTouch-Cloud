from fastapi import FastAPI
from datetime import datetime, timezone
from pathlib import Path
import platform
import psutil
import time

app = FastAPI(
    title="ZeroTouch Cloud",
    description="Automated Cloud Infrastructure and DevSecOps Platform",
    version="1.0.0"
)

start_time = time.monotonic()


@app.get("/")
def home():
    return {
        "project": "ZeroTouch Cloud",
        "version": "1.0.0",
        "status": "Running",
        "message": "Welcome to ZeroTouch Cloud"
    }


@app.get("/health")
def health_check():
    return {
        "status": "Healthy",
        "service": "ZeroTouch Cloud Backend",
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "uptime_seconds": round(time.monotonic() - start_time, 2)
    }


@app.get("/api/system")
def system_information():
    return {
        "operating_system": platform.system(),
        "architecture": platform.machine(),
        "python_version": platform.python_version(),
        "cpu_cores": psutil.cpu_count()
    }


@app.get("/api/metrics")
def system_metrics():

    memory = psutil.virtual_memory()
    disk = psutil.disk_usage(Path.cwd().anchor)

    return {
        "cpu_usage_percent": psutil.cpu_percent(interval=1),

        "memory": {
            "total_gb": round(memory.total / (1024 ** 3), 2),
            "used_gb": round(memory.used / (1024 ** 3), 2),
            "usage_percent": memory.percent
        },

        "disk": {
            "total_gb": round(disk.total / (1024 ** 3), 2),
            "used_gb": round(disk.used / (1024 ** 3), 2),
            "usage_percent": disk.percent
        },

        "timestamp": datetime.now(timezone.utc).isoformat()
    }