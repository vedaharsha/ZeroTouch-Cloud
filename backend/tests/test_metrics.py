from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)


def test_prometheus_metrics():

    assert client.get("/health").status_code == 200

    result = client.get("/metrics")

    assert result.status_code == 200

    assert "text/plain" in result.headers["content-type"]

    for name in (
        "uptime_seconds",
        "memory_bytes",
        "cpu_seconds_total",
        "http_requests_total",
        "http_duration_seconds_count"
    ):
        assert "zerotouch_" + name in result.text


def test_metrics_exclude_unknown_paths():

    assert client.get("/missing-123").status_code == 404

    text = client.get("/metrics").text

    assert 'route="unmatched",status="404"' in text

    assert "/missing-123" not in text

    assert 'route="/metrics"' not in text