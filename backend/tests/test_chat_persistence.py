import pytest

import app.services.chat_service as chat_service


class FakeMessage:
    def __init__(self, role, content):
        self.role = role
        self.content = content


class FakeScalarSession:
    def __init__(self, session):
        self.session = session

    def scalar(self, statement):
        return type("ChatSession", (), {"id": "session", "dataset_id": "dataset"})()

    def get(self, model, key):
        if getattr(self, "existing", True):
            return type("ChatSession", (), {"id": key, "dataset_id": "dataset"})()
        return None

    def scalars(self, statement):
        return self

    def all(self):
        return [
            FakeMessage("assistant", "Second answer"),
            FakeMessage("user", "Second question"),
        ]


def test_history_is_bounded(monkeypatch):
    class FakeSessionContext:
        def __enter__(self):
            return FakeScalarSession(self)

        def __exit__(self, *args):
            return None

    monkeypatch.setattr(
        chat_service,
        "SessionLocal",
        lambda: FakeSessionContext(),
    )

    history = chat_service.get_history(
        "session",
        "dataset",
        limit=2,
    )

    assert len(history) == 2
    assert history[0]["role"] == "user"
    assert history[1]["role"] == "assistant"
