from fastapi import APIRouter, HTTPException

from app.schemas.rag import ChatRequest, ChatResponse
from app.services.chat_service import run_chat
from app.services.rag_service import RagValidationError
from app.services.retrieval_service import RetrievalValidationError


router = APIRouter(
    prefix="/api/chat",
    tags=["Chat"],
)


@router.post("", response_model=ChatResponse)
def chat(request: ChatRequest) -> ChatResponse:
    try:
        result = run_chat(
            question=request.question,
            dataset_id=request.dataset_id,
            chat_session_id=request.chat_session_id,
            filters=request.filters,
            top_k=request.top_k,
        )
        return ChatResponse(
            **result,
        )
    except (RagValidationError, RetrievalValidationError) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
