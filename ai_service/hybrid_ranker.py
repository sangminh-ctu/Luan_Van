import time
from typing import Dict, List, Optional

from clip_encoder import get_clip_encoder
from ocr_engine import get_ocr_engine
from text_matcher import evaluate_ocr_reliability, score_candidate_ocr
from vector_index import get_vector_index

VALID_SEARCH_MODES = {"clip", "ocr", "hybrid"}

DEFAULT_ALPHA = 0.40
DEFAULT_TAU_CLIP = 0.60
DEFAULT_TAU_OCR = 0.55
DEFAULT_TAU_HYBRID = 0.50
DEFAULT_TAU_CLIP_FALLBACK = 0.60


class HybridBookRanker:
    """
    Bộ xếp hạng kết hợp thích nghi CLIP + OCR (Adaptive Fusion) hỗ trợ 3 chế độ thực nghiệm:
    - mode="clip"   (TN1): S_final = S_CLIP, ngưỡng chấp nhận tau_clip.
    - mode="ocr"    (TN2): S_final = S_OCR, yêu cầu OCR_Reliable = True và S_final >= tau_ocr.
    - mode="hybrid" (TN3):
        + Nếu khớp chính xác mã ISBN hợp lệ (đã qua checksum): S_final = max(0.95, alpha*S_CLIP + (1-alpha)*1.0).
        + Nếu OCR_Reliable = True: S_final = alpha * S_CLIP + (1 - alpha) * S_OCR, ngưỡng chấp nhận tau_hybrid.
        + Nếu OCR_Reliable = False: không phạt ứng viên bằng S_OCR = 0, giữ S_final = S_CLIP, ngưỡng tau_clip_fallback.
    """

    def rank(
        self,
        image_bytes: bytes,
        catalog_books: List[Dict[str, object]],
        mode: str = "hybrid",
        top_k: int = 5,
        alpha: float = DEFAULT_ALPHA,
        tau_clip: float = DEFAULT_TAU_CLIP,
        tau_ocr: float = DEFAULT_TAU_OCR,
        tau_hybrid: float = DEFAULT_TAU_HYBRID,
        tau_clip_fallback: float = DEFAULT_TAU_CLIP_FALLBACK,
    ) -> Dict[str, object]:
        t0 = time.perf_counter()
        search_mode = (mode or "hybrid").strip().lower()
        if search_mode not in VALID_SEARCH_MODES:
            raise ValueError(f"Chế độ tìm kiếm không hợp lệ: '{mode}'. Chỉ hỗ trợ {sorted(VALID_SEARCH_MODES)}.")

        alpha_val = float(min(1.0, max(0.0, alpha)))
        limit = max(1, min(50, int(top_k)))

        catalog_by_id: Dict[int, Dict[str, object]] = {}
        for item in catalog_books or []:
            try:
                b_id = int(item["book_id"])
                if b_id > 0:
                    catalog_by_id[b_id] = {
                        "book_id": b_id,
                        "title": str(item.get("title") or ""),
                        "authors": str(item.get("authors") or ""),
                        "isbn": str(item.get("isbn") or ""),
                    }
            except Exception:
                continue

        clip_scores: Dict[int, float] = {}
        clip_meta: Dict[int, Dict[str, object]] = {}
        clip_encode_ms = 0.0
        clip_search_ms = 0.0
        model_version = ""
        query_hash = ""

        # 1. Nhánh CLIP (chạy cho mode 'clip' và 'hybrid')
        if search_mode in ("clip", "hybrid"):
            encoder = get_clip_encoder()
            query_hash = encoder.sha256_bytes(image_bytes)
            model_version = encoder.model_version
            vec, clip_encode_ms = encoder.encode_bytes(image_bytes)
            idx = get_vector_index()
            # Lấy toàn bộ ứng viên trong index (tối đa 50) để kết hợp với danh sách OCR
            clip_res = idx.search(vec, top_k=50, min_score=-1.0)
            clip_search_ms = float(clip_res.get("search_ms") or 0.0)
            for m in clip_res.get("matches", []):
                b_id = int(m["book_id"])
                score_01 = float(min(1.0, max(0.0, float(m["clip_score"]))))
                clip_scores[b_id] = score_01
                clip_meta[b_id] = m

        # 2. Nhánh OCR (chạy cho mode 'ocr' và 'hybrid')
        ocr_info: Optional[Dict[str, object]] = None
        ocr_reliability: Dict[str, object] = {
            "reliable": False,
            "has_valid_isbn": False,
            "confidence_ok": False,
            "text_quality_ok": False,
            "catalog_match_ok": False,
            "max_candidate_ocr_score": 0.0,
            "reasons": ["ocr_skipped_in_clip_mode"],
        }
        ocr_scores: Dict[int, Dict[str, object]] = {}
        ocr_elapsed_ms = 0.0

        if search_mode in ("ocr", "hybrid"):
            ocr_engine = get_ocr_engine()
            ocr_info = ocr_engine.extract_from_bytes(image_bytes)
            ocr_elapsed_ms = float(ocr_info.get("elapsed_ms") or 0.0)
            if not query_hash:
                query_hash = get_clip_encoder().sha256_bytes(image_bytes) if catalog_by_id else ""

            candidates_list = list(catalog_by_id.values())
            for b_id in clip_scores:
                if b_id not in catalog_by_id:
                    candidates_list.append({"book_id": b_id, "title": "", "authors": "", "isbn": ""})

            ocr_text = str(ocr_info.get("text") or "")
            ocr_lines = list(ocr_info.get("lines") or [])
            ocr_isbns = list(ocr_info.get("isbns") or [])

            max_ocr_s = 0.0
            for cand in candidates_list:
                b_id = int(cand["book_id"])
                sc = score_candidate_ocr(ocr_text, ocr_lines, ocr_isbns, cand)
                ocr_scores[b_id] = sc
                if float(sc["ocr_score"]) > max_ocr_s:
                    max_ocr_s = float(sc["ocr_score"])

            ocr_reliability = evaluate_ocr_reliability(
                ocr_text=ocr_text,
                mean_confidence=float(ocr_info.get("mean_confidence") or 0.0),
                valid_word_count=int(ocr_info.get("valid_word_count") or 0),
                alnum_ratio=float(ocr_info.get("alnum_ratio") or 0.0),
                ocr_isbns=ocr_isbns,
                max_candidate_ocr_score=max_ocr_s,
            )

        # 3. Tập hợp ứng viên từ cả 2 nhánh (Candidate Union)
        all_book_ids = set(clip_scores.keys()) | set(ocr_scores.keys()) | set(catalog_by_id.keys())
        is_ocr_reliable = bool(ocr_reliability.get("reliable"))

        if search_mode == "clip":
            active_threshold = float(tau_clip)
            fusion_rule = "clip_only"
        elif search_mode == "ocr":
            active_threshold = float(tau_ocr)
            fusion_rule = "ocr_only"
        else:
            if is_ocr_reliable:
                active_threshold = float(tau_hybrid)
                fusion_rule = "hybrid_weighted"
            else:
                active_threshold = float(tau_clip_fallback)
                fusion_rule = "clip_fallback_unreliable_ocr"

        scored_candidates: List[Dict[str, object]] = []
        for b_id in sorted(all_book_ids):
            s_clip = float(clip_scores.get(b_id, 0.0))
            ocr_detail = ocr_scores.get(b_id, {})
            s_ocr = float(ocr_detail.get("ocr_score", 0.0))
            isbn_matched = bool(ocr_detail.get("isbn_matched", False))

            if search_mode == "clip":
                s_final = s_clip
            elif search_mode == "ocr":
                s_final = s_ocr if is_ocr_reliable else 0.0
            else:
                if isbn_matched:
                    s_final = max(0.95, alpha_val * s_clip + (1.0 - alpha_val) * 1.0)
                elif is_ocr_reliable:
                    s_final = alpha_val * s_clip + (1.0 - alpha_val) * s_ocr
                else:
                    s_final = s_clip

            c_meta = clip_meta.get(b_id, {})
            b_meta = catalog_by_id.get(b_id, {})
            scored_candidates.append(
                {
                    "book_id": b_id,
                    "title": b_meta.get("title") or ocr_detail.get("title") or "",
                    "authors": b_meta.get("authors") or ocr_detail.get("authors") or "",
                    "isbn": ocr_detail.get("isbn") or b_meta.get("isbn") or None,
                    "image_id": c_meta.get("image_id"),
                    "image_url": c_meta.get("image_url"),
                    "image_hash": c_meta.get("image_hash"),
                    "isbn_matched": isbn_matched,
                    "clip_score": round(s_clip, 6),
                    "ocr_score": round(s_ocr, 6),
                    "title_score": round(float(ocr_detail.get("title_score", 0.0)), 6),
                    "author_score": round(float(ocr_detail.get("author_score", 0.0)), 6),
                    "final_score": round(float(s_final), 6),
                }
            )

        scored_candidates.sort(
            key=lambda x: (bool(x["isbn_matched"]), float(x["final_score"]), float(x["clip_score"])),
            reverse=True,
        )

        # 4. Áp dụng cổng kiểm tra ngưỡng chấp nhận (Threshold Rejection Gate)
        accepted_matches = [
            item
            for item in scored_candidates
            if float(item["final_score"]) >= active_threshold
        ][:limit]

        top_candidate = scored_candidates[0] if scored_candidates else None
        top_score = float(top_candidate["final_score"]) if top_candidate else 0.0
        accepted = len(accepted_matches) > 0

        if accepted:
            rejection_reason = None
        elif not scored_candidates:
            rejection_reason = "empty_catalog"
        elif search_mode == "ocr" and not is_ocr_reliable:
            rejection_reason = "ocr_unreliable"
        else:
            rejection_reason = "below_threshold"

        total_ms = round((time.perf_counter() - t0) * 1000.0, 2)
        return {
            "mode": search_mode,
            "fusion_rule": fusion_rule,
            "accepted": accepted,
            "rejection_reason": rejection_reason,
            "threshold_applied": round(active_threshold, 4),
            "alpha": round(alpha_val, 4),
            "top_score": round(top_score, 6),
            "model_version": model_version,
            "query_image_hash": query_hash,
            "ocr": ocr_info,
            "ocr_reliability": ocr_reliability,
            "timings_ms": {
                "clip_encode_ms": clip_encode_ms,
                "clip_search_ms": clip_search_ms,
                "ocr_ms": ocr_elapsed_ms,
                "total_ms": total_ms,
            },
            "matches": accepted_matches,
            "top_candidates_debug": scored_candidates[: min(5, len(scored_candidates))],
        }


_RANKER_INSTANCE: Optional[HybridBookRanker] = None


def get_hybrid_ranker() -> HybridBookRanker:
    global _RANKER_INSTANCE
    if _RANKER_INSTANCE is None:
        _RANKER_INSTANCE = HybridBookRanker()
    return _RANKER_INSTANCE
