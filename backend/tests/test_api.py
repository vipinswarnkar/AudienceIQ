from fastapi.testclient import TestClient
from app.main import app


client = TestClient(app)


def test_health():

    response = client.get("/health")

    assert response.status_code == 200
    assert response.json()["status"] == "healthy"


def test_valid_channel():

    response = client.post(
        "/api/channel/validate",
        json={
            "channel_url": "@example",
            "max_videos": 5
        }
    )

    assert response.status_code == 200
    assert response.json()["valid"] is True


def test_invalid_channel():

    response = client.post(
        "/api/channel/validate",
        json={
            "channel_url": "@example",
            "max_videos": 50
        }
    )

    assert response.status_code == 422