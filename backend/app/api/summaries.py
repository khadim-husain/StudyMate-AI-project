import threading
import time
from typing import List, Dict, Tuple
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from app.db.session import get_db
from app.core.dependencies import get_current_user
from app.models.user import User
from app.models.document import Document
from app.models.chunk import DocumentChunk
from app.models.summary import Summary
from app.schemas.summary import SummaryCreate, SummaryResponse
from app.ai.gemini_service import gemini_service
from app.rag.ingestion import DocumentIngestionService

router = APIRouter(tags=["AI Summaries"])

_summary_locks: Dict[Tuple[str, str], threading.Lock] = {}
_locks_guard = threading.Lock()

SUMMARY_CHAR_BUDGETS = {
    "short": 5000,
    "medium": 8500,
    "detailed": 13500,
}


def _get_summary_lock(document_id: str, summary_type: str) -> threading.Lock:
    """Serialize identical uncached summary generation requests to avoid duplicate Gemini calls."""
    key = (document_id, summary_type)
    with _locks_guard:
        if key not in _summary_locks:
            _summary_locks[key] = threading.Lock()
        return _summary_locks[key]


def _sample_chunks_within_budget(chunk_texts: List[str], max_chars: int) -> str:
    """Select representative non-empty chunks evenly across the document within token budget."""
    if not chunk_texts:
        return ""

    selected: List[str] = []
    total_len = 0

    # If whole document fits inside budget, combine directly
    approx_total = sum(len(c) + 2 for c in chunk_texts)
    if approx_total <= max_chars:
        return "\n\n".join(chunk_texts)

    # Sample evenly spaced chunks (always include first and last) to cover large PDFs cleanly
    n = len(chunk_texts)
    est_avg = max(200, approx_total // n)
    target_count = max(3, min(n, max_chars // est_avg))
    step = (n - 1) / max(1, target_count - 1)

    picked_indices = []
    seen = set()
    for i in range(target_count):
        idx = min(n - 1, round(i * step))
        if idx not in seen:
            seen.add(idx)
            picked_indices.append(idx)

    for idx in picked_indices:
        piece = chunk_texts[idx]
        if total_len + len(piece) + 2 > max_chars:
            remaining = max_chars - total_len
            if remaining > 150:
                selected.append(piece[:remaining])
            break
        selected.append(piece)
        total_len += len(piece) + 2

    return "\n\n".join(selected)


def _to_summary_response(summary: Summary, cached: bool = False, generation_ms: int | None = None) -> SummaryResponse:
    return SummaryResponse(
        id=summary.id,
        user_id=summary.user_id,
        document_id=summary.document_id,
        summary_type=summary.summary_type,
        content_hash=summary.content_hash,
        content=summary.content,
        key_concepts=summary.key_concepts or [],
        revision_notes=summary.revision_notes or [],
        cached=cached,
        generation_ms=generation_ms,
        created_at=summary.created_at,
        updated_at=getattr(summary, "updated_at", summary.created_at),
    )


@router.post("/documents/{document_id}/summaries", response_model=SummaryResponse, status_code=status.HTTP_201_CREATED)
def generate_document_summary(
    document_id: str,
    payload: SummaryCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """Return a cached AI summary if current for content hash, or generate and cache a new one."""
    start_ts = time.perf_counter()

    doc = db.query(Document).filter(Document.id == document_id, Document.user_id == current_user.id).first()
    if not doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found.")

    # Query only chunk text column (avoid transferring large vector embedding arrays from PostgreSQL)
    chunk_rows = (
        db.query(DocumentChunk.content)
        .filter(DocumentChunk.document_id == doc.id)
        .order_by(DocumentChunk.chunk_index.asc())
        .all()
    )
    chunk_texts = [row[0] for row in chunk_rows if row and row[0]]
    if not chunk_texts:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Document has no extracted text to summarize.")

    current_hash = doc.content_hash
    if not current_hash:
        current_hash = DocumentIngestionService.compute_content_hash(chunk_texts)
        doc.content_hash = current_hash
        db.commit()

    lock = _get_summary_lock(doc.id, payload.summary_type)
    with lock:
        if not payload.force_refresh:
            cached = (
                db.query(Summary)
                .filter(
                    Summary.document_id == doc.id,
                    Summary.user_id == current_user.id,
                    Summary.summary_type == payload.summary_type,
                    Summary.content_hash == current_hash,
                )
                .order_by(Summary.created_at.desc())
                .first()
            )
            if cached:
                elapsed_ms = int((time.perf_counter() - start_ts) * 1000)
                return _to_summary_response(cached, cached=True, generation_ms=elapsed_ms)

        max_chars = SUMMARY_CHAR_BUDGETS.get(payload.summary_type, 8500)
        combined_text = _sample_chunks_within_budget(chunk_texts, max_chars=max_chars)

        ai_result = gemini_service.generate_summary(
            doc_title=doc.filename,
            text_content=combined_text,
            summary_type=payload.summary_type
        )

        summary = Summary(
            user_id=current_user.id,
            document_id=doc.id,
            summary_type=payload.summary_type,
            content_hash=current_hash,
            content=ai_result["summary"],
            key_concepts=ai_result.get("key_concepts", []),
            revision_notes=ai_result.get("revision_notes", [])
        )
        db.add(summary)
        db.commit()
        db.refresh(summary)

        elapsed_ms = int((time.perf_counter() - start_ts) * 1000)
        return _to_summary_response(summary, cached=False, generation_ms=elapsed_ms)

@router.get("/documents/{document_id}/summaries", response_model=List[SummaryResponse])
def list_document_summaries(
    document_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """List valid cached AI summaries for a document, invalidated automatically if content hash changed."""
    doc = db.query(Document).filter(Document.id == document_id, Document.user_id == current_user.id).first()
    if not doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found.")

    query = db.query(Summary).filter(
        Summary.document_id == doc.id,
        Summary.user_id == current_user.id,
    )
    if doc.content_hash:
        query = query.filter(Summary.content_hash == doc.content_hash)

    summaries = query.order_by(Summary.created_at.desc()).all()
    return [_to_summary_response(s, cached=True) for s in summaries]

@router.get("/summaries/{summary_id}", response_model=SummaryResponse)
def get_summary(
    summary_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """Get a specific summary by ID."""
    summary = db.query(Summary).filter(Summary.id == summary_id, Summary.user_id == current_user.id).first()
    if not summary:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Summary not found.")
    return summary

@router.delete("/summaries/{summary_id}")
def delete_summary(
    summary_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """Delete a summary."""
    summary = db.query(Summary).filter(Summary.id == summary_id, Summary.user_id == current_user.id).first()
    if not summary:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Summary not found.")
    db.delete(summary)
    db.commit()
    return {"message": "Summary deleted successfully."}
