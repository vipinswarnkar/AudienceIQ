import uuid
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.database.chat_database import (
    ChatMessage,
    ChatSession,
    SessionLocal,
)
from app.services.rag_service import run_rag


def create_chat_session(dataset_id: str) -> ChatSession:
    if not isinstance(dataset_id, str) or not dataset_id.strip():
        raise ValueError("Dataset ID cannot be empty")

    with SessionLocal() as session:
        chat_session = ChatSession(
            id=str(uuid.uuid4()),
            dataset_id=dataset_id.strip(),
        )
        session.add(chat_session)
        session.commit()
        session.refresh(chat_session)
        return chat_session


def get_chat_session(
    session_id: str,
    dataset_id: str,
) -> ChatSession | None:
    with SessionLocal() as session:
        chat_session = session.scalar(
            select(ChatSession).where(
                ChatSession.id == session_id,
                ChatSession.dataset_id == dataset_id,
            )
        )
        return chat_session


def get_history(
    session_id: str,
    dataset_id: str,
    limit: int | None = None,
) -> list[dict[str, Any]]:
    history_limit = limit or settings.rag_history_limit
    if history_limit <= 0:
        return []

    with SessionLocal() as session:
        chat_session = session.scalar(
            select(ChatSession).where(
                ChatSession.id == session_id,
                ChatSession.dataset_id == dataset_id,
            )
        )
        if chat_session is None:
            return []

        messages = session.scalars(
            select(ChatMessage)
            .where(ChatMessage.session_id == session_id)
            .order_by(ChatMessage.id.desc())
            .limit(history_limit)
        ).all()

    return [
        {
            "role": message.role,
            "content": message.content,
        }
        for message in reversed(messages)
    ]


def add_chat_message(
    session_id: str,
    role: str,
    content: str,
    citations: list[dict[str, Any]] | None = None,
    retrieved_count: int = 0,
) -> ChatMessage:
    if role not in {"user", "assistant"}:
        raise ValueError("Invalid chat message role")

    with SessionLocal() as session:
        chat_session = session.get(ChatSession, session_id)
        if chat_session is None:
            raise ValueError("Chat session not found")

        message = ChatMessage(
            session_id=session_id,
            role=role,
            content=content,
            citations=citations,
            retrieved_count=retrieved_count,
        )
        session.add(message)
        session.commit()
        session.refresh(message)
        return message


def run_chat(
    question: str,
    dataset_id: str,
    chat_session_id: str | None = None,
    filters: dict[str, Any] | None = None,
    top_k: int = 10,
    llm=None,
) -> dict[str, Any]:
    if chat_session_id:
        chat_session = get_chat_session(chat_session_id, dataset_id)
        if chat_session is None:
            raise ValueError(
                "Chat session was not found for the selected dataset"
            )
        session_id = chat_session_id
    else:
        chat_session = create_chat_session(dataset_id)
        session_id = chat_session.id

    history = get_history(session_id, dataset_id)
    result = run_rag(
        question=question,
        dataset_id=dataset_id,
        top_k=top_k,
        filters=filters,
        history=history,
        llm=llm,
    )

    add_chat_message(
        session_id=session_id,
        role="user",
        content=question,
    )
    add_chat_message(
        session_id=session_id,
        role="assistant",
        content=result["answer"],
        citations=result["citations"],
        retrieved_count=result["retrieved_count"],
    )

    return {
        **result,
        "chat_session_id": session_id,
    }
