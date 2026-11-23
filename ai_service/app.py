import asyncio
import hmac
import json
import os
from typing import Dict, List, Optional

import psutil
from fastapi import FastAPI, File, Form, HTTPException, Query, Request, UploadFile
from fastapi.concurrency import run_in_threadpool
from pydantic import BaseModel, Field

from clip_encoder import (
    ClipInferenceError,
    ClipModelUnavailableError,
    InvalidImageError,
    get_clip_encoder,
    peek_clip_encoder,
)
from hybrid_ranker import (
    DEFAULT_ALPHA,
    DEFAULT_TAU_CLIP,
    DEFAULT_TAU_CLIP_FALLBACK,
    DEFAULT_TAU_HYBRID,
    DEFAULT_TAU_OCR,
    get_hybrid_ranker,
)
from ocr_engine import OcrEngineUnavailableError, get_ocr_engine
from vector_index import get_vector_index

MAX_IMAGE_BYTES = 8 * 1024 * 1024
READ_CHUNK_BYTES = 64 * 1024
MAX_BATCH_FILES = 5
MAX_CONCURRENT_INFERENCES = max(1, min(2, int(os.environ.get("AI_MAX_CONCURRENCY", "1"))))
LOCAL_CLIENTS = {"127.0.0.1", "::1", "localhost", "testclient"}

app = FastAPI(
    title="MiSa Book Visual AI Service",
    version="1.1.0",
    docs_url=None,
    redoc_url=None,
    openapi_url=None,
)
_INFERENCE_SEMAPHORE = asyncio.Semaphore(MAX_CONCURRENT_INFERENCES)


class IndexItemPayload(BaseModel):
    image_id: int
    book_id: int
    embedding: List[float]
    image_url: Optional[str] = ""
    image_hash: Optional[str] = ""
    model_version: Optional[str] = ""
    is_primary: Optional[bool] = True


class IndexReloadPayload(BaseModel):
    model_version: Optional[str] = None
    items: List[IndexItemPayload] = Field(default_factory=list)


class IndexRemovePayload(BaseModel):
    image_ids: List[int] = Field(default_factory=list)
    book_ids: List[int] = Field(default_factory=list)


class CatalogCandidateItem(BaseModel):
    book_id: int
    title: str
    authors: Optional[str] = ""
    isbn: Optional[str] = ""


class OcrMatchPayload(BaseModel):
    ocr_result: Dict[str, object]
    candidates: List[CatalogCandidateItem] = Field(default_factory=list)
    top_k: int = 10


def current_memory_mb() -> Dict[str, float]:
    proc = psutil.Process(os.getpid())
    mem = proc.memory_info()
    return {
        "rss_mb": round(mem.rss / (1024 * 1024), 2),
        "vms_mb": round(mem.vms / (1024 * 1024), 2),
    }


def ensure_local_request(request: Request) -> None:
    if os.environ.get("AI_ALLOW_REMOTE", "").lower() == "true":
        return
    client_host = (request.client.host if request.client else "") or ""
    if client_host and client_host not in LOCAL_CLIENTS:
        raise HTTPException(status_code=403, detail="Endpoint AI nội bộ chỉ cho phép truy cập từ localhost.")
    # Chặn các request được forward qua Reverse Proxy từ bên ngoài hoặc từ trình duyệt (Origin / Referer)
    for proxy_header in ("x-forwarded-for", "x-real-ip", "forwarded"):
        val = (request.headers.get(proxy_header) or "").strip()
        if val and val not in LOCAL_CLIENTS:
            raise HTTPException(status_code=403, detail="Từ chối truy cập qua proxy bên ngoài vào AI service nội bộ.")


def ensure_internal_index_auth(request: Request) -> None:
    """
    Bảo vệ các endpoint quản lý kho vector (/index/*):
    - Chỉ chấp nhận kết nối từ localhost.
    - Từ chối mọi request từ trình duyệt khách hàng (có header Origin hoặc Referer).
    - Nếu biến môi trường AI_INTERNAL_TOKEN được cấu hình, bắt buộc khớp X-AI-Internal-Token.
    """
    ensure_local_request(request)
    if request.headers.get("origin") or request.headers.get("referer"):
        raise HTTPException(status_code=403, detail="Không cho phép trình duyệt gọi trực tiếp endpoint quản lý index.")
    expected_token = (os.environ.get("AI_INTERNAL_TOKEN") or "").strip()
    if expected_token:
        provided = (request.headers.get("x-ai-internal-token") or "").strip()
        if not provided or not hmac.compare_digest(provided, expected_token):
            raise HTTPException(status_code=403, detail="Mã xác thực nội bộ (X-AI-Internal-Token) không hợp lệ.")


async def read_limited_upload(upload: UploadFile, max_bytes: int = MAX_IMAGE_BYTES) -> bytes:
    buf = bytearray()
    try:
        while True:
            chunk = await upload.read(READ_CHUNK_BYTES)
            if not chunk:
                break
            buf.extend(chunk)
            if len(buf) > max_bytes:
                raise HTTPException(status_code=413, detail="Kích thước ảnh vượt quá giới hạn tối đa 8MB.")
    finally:
        await upload.close()

    if not buf:
        raise HTTPException(status_code=400, detail="File ảnh rỗng.")
    return bytes(buf)


@app.get("/health")
async def health() -> Dict[str, object]:
    current = peek_clip_encoder()
    idx = get_vector_index()
    ocr = get_ocr_engine()
    if current is not None and current.is_ready:
        return {
            "status": "ok",
            "ready": True,
            "encoder": current.info(),
            "ocr": ocr.info(),
            "index": idx.stats(),
            "memory": current_memory_mb(),
        }
    return {
        "status": "ok",
        "ready": False,
        "encoder": {
            "ready": False,
            "backend": "uninitialized",
            "model_name": "ViT-B-32",
            "pretrained": "laion2b_s34b_b79k",
            "model_version": "clip-vit-b-32-laion2b_s34b_b79k",
            "dimension": 512,
        },
        "ocr": ocr.info(),
        "index": idx.stats(),
        "memory": current_memory_mb(),
    }


@app.get("/ready")
async def ready(request: Request) -> Dict[str, object]:
    ensure_local_request(request)
    try:
        async with _INFERENCE_SEMAPHORE:
            encoder = await run_in_threadpool(get_clip_encoder)
        if not encoder.is_ready:
            raise HTTPException(status_code=503, detail="Mô hình CLIP chưa sẵn sàng.")
        return {
            "status": "ready",
            "ready": True,
            "encoder": encoder.info(),
            "index": get_vector_index().stats(),
            "memory": current_memory_mb(),
        }
    except HTTPException:
        raise
    except ClipModelUnavailableError as exc:
        raise HTTPException(status_code=503, detail="Mô hình CLIP hiện không khả dụng.") from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail="Lỗi hệ thống khi kiểm tra trạng thái mô hình.") from exc


@app.post("/embed-image")
async def embed_image(request: Request, file: UploadFile = File(...)) -> Dict[str, object]:
    ensure_local_request(request)
    raw = await read_limited_upload(file, MAX_IMAGE_BYTES)

    def _process_single(data: bytes) -> Dict[str, object]:
        encoder = get_clip_encoder()
        image_hash = encoder.sha256_bytes(data)
        vec, elapsed_ms = encoder.encode_bytes(data)
        return {
            "image_hash": image_hash,
            "model_version": encoder.model_version,
            "dimension": encoder.dimension,
            "elapsed_ms": elapsed_ms,
            "embedding": [round(float(x), 6) for x in vec.tolist()],
            "memory": current_memory_mb(),
        }

    try:
        async with _INFERENCE_SEMAPHORE:
            return await run_in_threadpool(_process_single, raw)
    except InvalidImageError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except ClipModelUnavailableError as exc:
        raise HTTPException(status_code=503, detail="Mô hình CLIP chưa sẵn sàng để xử lý yêu cầu.") from exc
    except ClipInferenceError as exc:
        raise HTTPException(status_code=500, detail="Lỗi suy luận vector đặc trưng ảnh.") from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail="Lỗi máy chủ nội bộ khi xử lý ảnh.") from exc


@app.post("/embed-batch")
async def embed_batch(request: Request, files: List[UploadFile] = File(...)) -> Dict[str, object]:
    ensure_local_request(request)
    if not files:
        raise HTTPException(status_code=400, detail="Danh sách ảnh rỗng.")
    if len(files) > MAX_BATCH_FILES:
        raise HTTPException(
            status_code=400,
            detail=f"Số lượng ảnh trong một batch vượt quá giới hạn tối đa ({MAX_BATCH_FILES} ảnh).",
        )

    raw_items: List[bytes] = []
    names: List[str] = []
    for f in files:
        raw = await read_limited_upload(f, MAX_IMAGE_BYTES)
        raw_items.append(raw)
        names.append(f.filename or "")

    def _process_batch(payloads: List[bytes], filenames: List[str]) -> Dict[str, object]:
        encoder = get_clip_encoder()
        hashes = [encoder.sha256_bytes(data) for data in payloads]
        vecs, elapsed_ms = encoder.encode_batch_bytes(payloads)
        items = [
            {
                "filename": filenames[i],
                "image_hash": hashes[i],
                "embedding": [round(float(x), 6) for x in vecs[i].tolist()],
            }
            for i in range(len(vecs))
        ]
        return {
            "model_version": encoder.model_version,
            "dimension": encoder.dimension,
            "count": len(items),
            "elapsed_ms": elapsed_ms,
            "items": items,
            "memory": current_memory_mb(),
        }

    try:
        async with _INFERENCE_SEMAPHORE:
            return await run_in_threadpool(_process_batch, raw_items, names)
    except InvalidImageError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except ClipModelUnavailableError as exc:
        raise HTTPException(status_code=503, detail="Mô hình CLIP chưa sẵn sàng để xử lý batch ảnh.") from exc
    except ClipInferenceError as exc:
        raise HTTPException(status_code=500, detail="Lỗi suy luận vector đặc trưng batch ảnh.") from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail="Lỗi máy chủ nội bộ khi xử lý batch ảnh.") from exc


@app.get("/index/stats")
async def index_stats(request: Request) -> Dict[str, object]:
    ensure_internal_index_auth(request)
    return {
        "status": "ok",
        "index": get_vector_index().stats(),
        "memory": current_memory_mb(),
    }


@app.post("/index/reload")
async def index_reload(request: Request, payload: IndexReloadPayload) -> Dict[str, object]:
    ensure_internal_index_auth(request)
    idx = get_vector_index()
    entries = [item.model_dump() for item in payload.items]
    summary = await run_in_threadpool(idx.reload, entries, payload.model_version)
    return {
        "status": "ok",
        **summary,
        "index": idx.stats(),
    }


@app.post("/index/upsert")
async def index_upsert(request: Request, item: IndexItemPayload) -> Dict[str, object]:
    ensure_internal_index_auth(request)
    idx = get_vector_index()
    try:
        res = await run_in_threadpool(
            idx.upsert,
            item.image_id,
            item.book_id,
            item.embedding,
            item.image_url or "",
            item.image_hash or "",
            item.model_version or "",
            bool(item.is_primary if item.is_primary is not None else True),
        )
        return {"status": "ok", **res}
    except (ClipInferenceError, ValueError) as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/index/remove")
async def index_remove(request: Request, payload: IndexRemovePayload) -> Dict[str, object]:
    ensure_internal_index_auth(request)
    idx = get_vector_index()
    removed_images = idx.remove_images(payload.image_ids) if payload.image_ids else 0
    removed_books = idx.remove_books(payload.book_ids) if payload.book_ids else 0
    return {
        "status": "ok",
        "removed_count": removed_images + removed_books,
        "index": idx.stats(),
    }


@app.post("/search-clip")
async def search_clip(
    request: Request,
    file: UploadFile = File(...),
    top_k: int = Query(default=10, ge=1, le=50),
    min_score: float = Query(default=0.0, ge=-1.0, le=1.0),
) -> Dict[str, object]:
    ensure_local_request(request)
    raw = await read_limited_upload(file, MAX_IMAGE_BYTES)

    def _encode_and_search(data: bytes) -> Dict[str, object]:
        encoder = get_clip_encoder()
        image_hash = encoder.sha256_bytes(data)
        vec, encode_ms = encoder.encode_bytes(data)
        idx = get_vector_index()
        search_res = idx.search(vec, top_k=top_k, min_score=min_score)
        return {
            "query_image_hash": image_hash,
            "model_version": encoder.model_version,
            "encode_ms": encode_ms,
            **search_res,
        }

    try:
        async with _INFERENCE_SEMAPHORE:
            return await run_in_threadpool(_encode_and_search, raw)
    except InvalidImageError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except ClipModelUnavailableError as exc:
        raise HTTPException(status_code=503, detail="Mô hình CLIP chưa sẵn sàng để tìm kiếm.") from exc
    except ClipInferenceError as exc:
        raise HTTPException(status_code=500, detail="Lỗi suy luận khi tìm kiếm bằng ảnh.") from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail="Lỗi máy chủ nội bộ khi tìm kiếm bằng ảnh.") from exc


@app.post("/ocr-image")
async def ocr_image(request: Request, file: UploadFile = File(...)) -> Dict[str, object]:
    ensure_local_request(request)
    raw = await read_limited_upload(file, MAX_IMAGE_BYTES)

    def _run_ocr(data: bytes) -> Dict[str, object]:
        ocr = get_ocr_engine()
        return ocr.extract_from_bytes(data)

    try:
        async with _INFERENCE_SEMAPHORE:
            return await run_in_threadpool(_run_ocr, raw)
    except InvalidImageError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except OcrEngineUnavailableError as exc:
        raise HTTPException(status_code=503, detail="Tesseract OCR hiện không khả dụng trên hệ thống.") from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail="Lỗi máy chủ nội bộ khi nhận diện văn bản OCR.") from exc


@app.post("/ocr-match")
async def ocr_match(request: Request, payload: OcrMatchPayload) -> Dict[str, object]:
    ensure_local_request(request)
    ocr = get_ocr_engine()
    cands = [c.model_dump() for c in payload.candidates]
    return await run_in_threadpool(ocr.match_catalog_candidates, payload.ocr_result, cands, payload.top_k)


@app.post("/search")
async def search_hybrid(
    request: Request,
    file: UploadFile = File(...),
    catalog_json: str = Form(default="[]"),
    mode: str = Query(default="hybrid"),
    top_k: int = Query(default=5, ge=1, le=50),
    alpha: float = Query(default=DEFAULT_ALPHA, ge=0.0, le=1.0),
    tau_clip: float = Query(default=DEFAULT_TAU_CLIP, ge=0.0, le=1.0),
    tau_ocr: float = Query(default=DEFAULT_TAU_OCR, ge=0.0, le=1.0),
    tau_hybrid: float = Query(default=DEFAULT_TAU_HYBRID, ge=0.0, le=1.0),
    tau_clip_fallback: float = Query(default=DEFAULT_TAU_CLIP_FALLBACK, ge=0.0, le=1.0),
) -> Dict[str, object]:
    ensure_local_request(request)
    raw = await read_limited_upload(file, MAX_IMAGE_BYTES)
    try:
        catalog_books = json.loads(catalog_json) if catalog_json else []
        if not isinstance(catalog_books, list):
            raise ValueError("catalog_json phải là mảng JSON.")
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Dữ liệu catalog_json không hợp lệ: {exc}") from exc

    def _run_hybrid() -> Dict[str, object]:
        ranker = get_hybrid_ranker()
        return ranker.rank(
            image_bytes=raw,
            catalog_books=catalog_books,
            mode=mode,
            top_k=top_k,
            alpha=alpha,
            tau_clip=tau_clip,
            tau_ocr=tau_ocr,
            tau_hybrid=tau_hybrid,
            tau_clip_fallback=tau_clip_fallback,
        )

    try:
        async with _INFERENCE_SEMAPHORE:
            return await run_in_threadpool(_run_hybrid)
    except (InvalidImageError, ValueError) as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except (ClipModelUnavailableError, OcrEngineUnavailableError) as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except ClipInferenceError as exc:
        raise HTTPException(status_code=500, detail="Lỗi suy luận khi tìm kiếm kết hợp.") from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail="Lỗi máy chủ nội bộ khi tìm kiếm kết hợp.") from exc
