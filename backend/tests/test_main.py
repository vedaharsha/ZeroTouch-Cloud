from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)


def test_home():
    response = client.get("/")
    assert response.status_code == 200
    assert response.json()["project"] == "ZeroTouch Cloud"


def test_health():
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json()["status"] == "Healthy"


def test_system_information():
    response = client.get("/api/system")
    assert response.status_code == 200
    assert "operating_system" in response.json()
    assert "cpu_cores" in response.json()


def test_system_metrics():
    response = client.get("/api/metrics")
    assert response.status_code == 200

    data = response.json()

    assert "cpu_usage_percent" in data
    assert "memory" in data
    assert "disk" in data

    assert 0 <= data["cpu_usage_percent"] <= 100
    assert 0 <= data["memory"]["usage_percent"] <= 100
    assert 0 <= data["disk"]["usage_percent"] <= 100


def test_invalid_endpoint():
    response = client.get("/invalid")
    assert response.status_code == 404