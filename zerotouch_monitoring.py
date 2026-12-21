from pathlib import Path
import json
import secrets

root = Path(__file__).resolve().parent

if not (root / "backend/app/main.py").is_file():
    raise SystemExit("Save this script in the project root.")

folder = root / "monitoring/zerotouch"
folder.mkdir(parents=True, exist_ok=True)


def save(name, text):
    path = folder / name

    if path.exists() and path.read_text(encoding="utf-8") != text:
        raise SystemExit(f"Existing file differs: {path}")

    path.write_text(text, encoding="utf-8", newline="\n")


# Grafana Password Configuration

save(".gitignore", ".grafana-password\n")

password = folder / ".grafana-password"

if not password.exists():
    password.write_text(
        secrets.token_urlsafe(32),
        encoding="ascii"
    )


# Prometheus Configuration

save("prometheus.yml", """global:
  scrape_interval: 15s
  evaluation_interval: 15s

rule_files:
  - /etc/prometheus/alerts.yml

scrape_configs:
  - job_name: zerotouch-ec2
    static_configs:
      - targets: ['host.docker.internal:18000']
""")


# Alert Configuration

save("alerts.yml", """groups:
  - name: zerotouch
    rules:
      - alert: ZeroTouchScrapeDown
        expr: up{job="zerotouch-ec2"} == 0
        for: 1m
        annotations:
          summary: Check the SSM tunnel and API

      - alert: ZeroTouchServerErrors
        expr: sum(increase(zerotouch_http_requests_total{status=~"5.."}[5m])) > 0
        annotations:
          summary: Server errors in the last five minutes
""")


# Grafana Data Source

save("datasource.yml", """apiVersion: 1

datasources:
  - name: ZeroTouch Prometheus
    uid: ztprom
    type: prometheus
    access: proxy
    url: http://prometheus:9090
    isDefault: true
    jsonData:
      timeInterval: 15s
""")


# Dashboard Provider

save("provider.yml", """apiVersion: 1

providers:
  - name: ZeroTouch
    type: file
    options:
      path: /var/lib/zerotouch
""")


# Grafana Dashboard Monitoring Panels

requests = "zerotouch_http_requests_total"

errors = 'sum(rate(zerotouch_http_requests_total{status=~"5.."}[5m]))'

charts = [
    (
        "Metrics Connection",
        'up{job="zerotouch-ec2"}',
        "none"
    ),
    (
        "Application Uptime",
        "zerotouch_uptime_seconds",
        "s"
    ),
    (
        "Process Memory",
        "zerotouch_memory_bytes",
        "bytes"
    ),
    (
        "Total Requests",
        f"sum({requests})",
        "short"
    ),
    (
        "CPU Usage",
        "100 * rate(zerotouch_cpu_seconds_total[2m])",
        "percent"
    ),
    (
        "API Traffic",
        f"sum by(route)(rate({requests}[2m]))",
        "reqps"
    ),
    (
        "API Response Time",
        "histogram_quantile(0.95,sum by(le,route)(rate(zerotouch_http_duration_seconds_bucket[5m])))",
        "s"
    ),
    (
        "HTTP Status Codes",
        f"sum by(status)(increase({requests}[5m]))",
        "short"
    ),
    (
        "Server Error Rate",
        f"100 * ({errors} or vector(0)) / clamp_min(sum(rate({requests}[5m])),0.000001)",
        "percent"
    ),
    (
        "Memory Utilization History",
        "zerotouch_memory_bytes",
        "bytes"
    )
]


panels = []

for i, (title, query, unit) in enumerate(charts):

    stat = i < 4

    defaults = {"unit": unit}

    if i == 0:
        defaults["mappings"] = [
            {
                "type": "value",
                "options": {
                    "0": {
                        "text": "DOWN",
                        "color": "red"
                    },
                    "1": {
                        "text": "UP",
                        "color": "green"
                    }
                }
            }
        ]

    panels.append({
        "id": i + 1,
        "title": title,
        "type": "stat" if stat else "timeseries",

        "datasource": {
            "type": "prometheus",
            "uid": "ztprom"
        },

        "targets": [
            {
                "refId": "A",
                "expr": query
            }
        ],

        "fieldConfig": {
            "defaults": defaults,
            "overrides": []
        },

        "gridPos": {
            "x": i * 6,
            "y": 0,
            "w": 6,
            "h": 5
        } if stat else {
            "x": (i % 2) * 12,
            "y": 5 + 8 * ((i - 4) // 2),
            "w": 12,
            "h": 8
        }
    })


# Generate Grafana Dashboard

save("dashboard.json", json.dumps({
    "uid": "zerotouch-ec2",
    "title": "ZeroTouch Cloud | EC2 API",
    "schemaVersion": 39,
    "refresh": "15s",
    "version": 1,

    "time": {
        "from": "now-15m",
        "to": "now"
    },

    "panels": panels
}, indent=2))


# Docker Compose Configuration

save("compose.yml", """name: zerotouch-monitor

services:

  prometheus:
    image: prom/prometheus:latest

    ports:
      - "127.0.0.1:19090:9090"

    volumes:
      - ./prometheus.yml:/etc/prometheus/prometheus.yml:ro
      - ./alerts.yml:/etc/prometheus/alerts.yml:ro
      - metrics:/prometheus

    command:
      - --config.file=/etc/prometheus/prometheus.yml
      - --storage.tsdb.path=/prometheus
      - --storage.tsdb.retention.time=3d
      - --storage.tsdb.retention.size=512MB

  grafana:
    image: grafana/grafana:latest

    depends_on:
      - prometheus

    ports:
      - "127.0.0.1:13000:3000"

    environment:
      GF_SECURITY_ADMIN_PASSWORD__FILE: /run/secrets/admin_password
      GF_AUTH_ANONYMOUS_ENABLED: "true"
      GF_AUTH_ANONYMOUS_ORG_ROLE: Viewer
      GF_USERS_ALLOW_SIGN_UP: "false"
      GF_DASHBOARDS_DEFAULT_HOME_DASHBOARD_PATH: /var/lib/zerotouch/dashboard.json

    secrets:
      - admin_password

    volumes:
      - ./datasource.yml:/etc/grafana/provisioning/datasources/zt.yml:ro
      - ./provider.yml:/etc/grafana/provisioning/dashboards/zt.yml:ro
      - ./dashboard.json:/var/lib/zerotouch/dashboard.json:ro
      - grafana_data:/var/lib/grafana

secrets:
  admin_password:
    file: ./.grafana-password

volumes:
  metrics:
  grafana_data:
""")


print("======================================")
print("ZEROTOUCH CLOUD MONITORING SETUP")
print("======================================")
print("Prometheus Configuration Created")
print("Grafana Dashboard Created")
print("Monitoring Alerts Created")
print("Docker Compose Created")
print("10 Dashboard Panels Configured")
print("======================================")
print("Setup Completed Successfully")
print("======================================")