from fastapi import APIRouter, HTTPException

from app.schemas.rag import ChatRequest, ChatResponse
from app.services.chat_service import get_history, run_chat
from app.services.rag_service import RagValidationError
from app.services.retrieval_service import RetrievalValidationError
from app.database.analysis_database import AnalysisRecord, AnalysisSessionLocal


router = APIRouter(
    prefix="/api/chat",
    tags=["Chat"],
)


def validate_analysis_dataset(dataset_id: str) -> None:
    with AnalysisSessionLocal() as session:
        record = session.query(AnalysisRecord).filter(
            AnalysisRecord.dataset_id == dataset_id
        ).first()
        if record is None:
            raise HTTPException(
                status_code=404,
                detail="Dataset or analysis not found",
            )
        if record.status != "completed":
            raise HTTPException(
                status_code=409,
                detail=f"Analysis is not completed; current status is {record.status}",
            )


@router.post("", response_model=ChatResponse)
def chat(request: ChatRequest) -> ChatResponse:
    try:
        validate_analysis_dataset(request.dataset_id)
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


@router.get("/{session_id}/history")
def chat_history(
    session_id: str,
    dataset_id: str,
) -> dict:
    validate_analysis_dataset(dataset_id)
    return {
        "chat_session_id": session_id,
        "dataset_id": dataset_id,
        "messages": get_history(session_id, dataset_id),
    }
