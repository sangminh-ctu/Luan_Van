import csv
import json
import os
import time
from pathlib import Path
from typing import Dict, List, Optional, Tuple

import numpy as np
import psutil

from clip_encoder import get_clip_encoder
from ocr_engine import get_ocr_engine
from text_matcher import evaluate_ocr_reliability, score_candidate_ocr
from vector_index import get_vector_index


def rss_mb() -> float:
    return round(psutil.Process(os.getpid()).memory_info().rss / (1024 * 1024), 2)


def load_eval_environment(ai_dir: Path) -> Tuple[List[Dict[str, object]], Dict[str, object]]:
    dataset_dir = ai_dir / "dataset"
    catalog_books = json.loads((dataset_dir / "catalog_books.json").read_text(encoding="utf-8"))
    catalog_embeddings = json.loads((dataset_dir / "catalog_embeddings.json").read_text(encoding="utf-8"))
    manifest = json.loads((dataset_dir / "manifest.json").read_text(encoding="utf-8"))

    idx = get_vector_index()
    reload_res = idx.reload(
        catalog_embeddings,
        model_version=catalog_embeddings[0]["model_version"] if catalog_embeddings else None,
    )
    print(f"[evaluate] Loaded {reload_res['loaded']} book embeddings into RAM index.")
    return catalog_books, manifest


def extract_features_for_samples(
    ai_dir: Path,
    catalog_books: List[Dict[str, object]],
    samples: List[Dict[str, object]],
) -> List[Dict[str, object]]:
    """
    Chạy suy luận thực tế CLIP và Tesseract OCR một lần cho từng ảnh trong manifest,
    ghi nhận thời gian xử lý thực tế và điểm thô của cả 2 nhánh.
    """
    encoder = get_clip_encoder()
    ocr_engine = get_ocr_engine()
    idx = get_vector_index()

    # Warm-up 2 mẫu đầu để ổn định cache CPU trước khi đo latency
    if samples:
        first_bytes = (ai_dir / str(samples[0]["image_path"])).read_bytes()
        encoder.encode_bytes(first_bytes)
        ocr_engine.extract_from_bytes(first_bytes)

    extracted: List[Dict[str, object]] = []
    for i, sample in enumerate(samples):
        img_path = ai_dir / str(sample["image_path"])
        raw_bytes = img_path.read_bytes()

        # 1. Đo nhánh CLIP (encode + search trong RAM)
        t_c0 = time.perf_counter()
        vec, clip_encode_ms = encoder.encode_bytes(raw_bytes)
        clip_res = idx.search(vec, top_k=len(catalog_books), min_score=-1.0)
        clip_total_ms = round((time.perf_counter() - t_c0) * 1000.0, 2)

        clip_scores: Dict[int, float] = {}
        for m in clip_res.get("matches", []):
            b_id = int(m["book_id"])
            clip_scores[b_id] = float(min(1.0, max(0.0, float(m["clip_score"]))))

        # 2. Đo nhánh OCR + đối chiếu văn bản
        t_o0 = time.perf_counter()
        ocr_info = ocr_engine.extract_from_bytes(raw_bytes)
        ocr_text = str(ocr_info.get("text") or "")
        ocr_lines = list(ocr_info.get("lines") or [])
        ocr_isbns = list(ocr_info.get("isbns") or [])

        ocr_scores: Dict[int, Dict[str, object]] = {}
        max_ocr_s = 0.0
        for cand in catalog_books:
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
        ocr_total_ms = round((time.perf_counter() - t_o0) * 1000.0, 2)

        # Tổng thời gian Hybrid = CLIP + OCR + re-ranking (~0.5ms)
        hybrid_total_ms = round(clip_total_ms + ocr_total_ms, 2)

        extracted.append(
            {
                **sample,
                "clip_scores": clip_scores,
                "ocr_scores": ocr_scores,
                "ocr_reliability": ocr_reliability,
                "ocr_text": ocr_text.replace("\n", " | "),
                "ocr_mean_conf": float(ocr_info.get("mean_confidence") or 0.0),
                "ocr_isbns": ocr_isbns,
                "timings_ms": {
                    "clip_ms": clip_total_ms,
                    "ocr_ms": ocr_total_ms,
                    "hybrid_ms": hybrid_total_ms,
                },
            }
        )
        if (i + 1) % 25 == 0 or (i + 1) == len(samples):
            print(f"[evaluate] Processed {i + 1}/{len(samples)} samples (RSS={rss_mb()} MB)")

    return extracted


def score_sample(
    item: Dict[str, object],
    catalog_books: List[Dict[str, object]],
    mode: str,
    alpha: float,
    tau_clip: float,
    tau_ocr: float,
    tau_hybrid: float,
    tau_clip_fallback: float,
) -> Dict[str, object]:
    clip_scores: Dict[int, float] = item["clip_scores"]  # type: ignore[assignment]
    ocr_scores: Dict[int, Dict[str, object]] = item["ocr_scores"]  # type: ignore[assignment]
    is_ocr_reliable = bool(item["ocr_reliability"]["reliable"])  # type: ignore[index]

    if mode == "clip":
        threshold = tau_clip
    elif mode == "ocr":
        threshold = tau_ocr
    else:
        threshold = tau_hybrid if is_ocr_reliable else tau_clip_fallback

    ranked: List[Dict[str, object]] = []
    for book in catalog_books:
        b_id = int(book["book_id"])
        s_clip = float(clip_scores.get(b_id, 0.0))
        ocr_d = ocr_scores.get(b_id, {})
        s_ocr = float(ocr_d.get("ocr_score", 0.0))
        isbn_matched = bool(ocr_d.get("isbn_matched", False))

        if mode == "clip":
            s_final = s_clip
        elif mode == "ocr":
            s_final = s_ocr if is_ocr_reliable else 0.0
        else:
            if isbn_matched:
                s_final = max(0.95, alpha * s_clip + (1.0 - alpha) * 1.0)
            elif is_ocr_reliable:
                s_final = alpha * s_clip + (1.0 - alpha) * s_ocr
            else:
                s_final = s_clip

        ranked.append(
            {
                "book_id": b_id,
                "title": book["title"],
                "isbn_matched": isbn_matched,
                "clip_score": s_clip,
                "ocr_score": s_ocr,
                "final_score": s_final,
            }
        )

    ranked.sort(key=lambda x: (bool(x["isbn_matched"]), float(x["final_score"]), float(x["clip_score"])), reverse=True)
    accepted_list = [r for r in ranked if float(r["final_score"]) >= threshold][:5]
    accepted = len(accepted_list) > 0
    top1_id = int(accepted_list[0]["book_id"]) if accepted else None
    top5_ids = [int(r["book_id"]) for r in accepted_list]

    return {
        "accepted": accepted,
        "top1_id": top1_id,
        "top5_ids": top5_ids,
        "top_candidate": ranked[0] if ranked else None,
        "threshold": threshold,
    }


def compute_metrics(
    items: List[Dict[str, object]],
    catalog_books: List[Dict[str, object]],
    mode: str,
    alpha: float,
    tau_clip: float,
    tau_ocr: float,
    tau_hybrid: float,
    tau_clip_fallback: float,
) -> Dict[str, object]:
    pos_items = [x for x in items if x["is_positive"]]
    neg_items = [x for x in items if not x["is_positive"]]

    top1_hits = 0
    top5_hits = 0
    false_rejects = 0
    false_accepts = 0
    latencies: List[float] = []
    errors: List[Dict[str, object]] = []

    timing_key = "clip_ms" if mode == "clip" else ("ocr_ms" if mode == "ocr" else "hybrid_ms")

    for item in pos_items:
        latencies.append(float(item["timings_ms"][timing_key]))  # type: ignore[index]
        res = score_sample(item, catalog_books, mode, alpha, tau_clip, tau_ocr, tau_hybrid, tau_clip_fallback)
        exp_id = int(item["expected_book_id"])
        if not res["accepted"]:
            false_rejects += 1
            errors.append(
                {
                    "sample_id": item["sample_id"],
                    "condition": item["condition"],
                    "type": "false_rejection",
                    "expected_book_id": exp_id,
                    "expected_title": item["title"],
                    "predicted_book_id": res["top_candidate"]["book_id"] if res["top_candidate"] else None,
                    "predicted_title": res["top_candidate"]["title"] if res["top_candidate"] else None,
                    "top_score": round(float(res["top_candidate"]["final_score"]), 4) if res["top_candidate"] else 0.0,
                    "clip_score": round(float(res["top_candidate"]["clip_score"]), 4) if res["top_candidate"] else 0.0,
                    "ocr_score": round(float(res["top_candidate"]["ocr_score"]), 4) if res["top_candidate"] else 0.0,
                    "ocr_reliable": item["ocr_reliability"]["reliable"],  # type: ignore[index]
                    "ocr_text": item["ocr_text"],
                }
            )
        else:
            if res["top1_id"] == exp_id:
                top1_hits += 1
            else:
                errors.append(
                    {
                        "sample_id": item["sample_id"],
                        "condition": item["condition"],
                        "type": "misclassification",
                        "expected_book_id": exp_id,
                        "expected_title": item["title"],
                        "predicted_book_id": res["top1_id"],
                        "predicted_title": res["top_candidate"]["title"] if res["top_candidate"] else None,
                        "top_score": round(float(res["top_candidate"]["final_score"]), 4) if res["top_candidate"] else 0.0,
                        "clip_score": round(float(res["top_candidate"]["clip_score"]), 4) if res["top_candidate"] else 0.0,
                        "ocr_score": round(float(res["top_candidate"]["ocr_score"]), 4) if res["top_candidate"] else 0.0,
                        "ocr_reliable": item["ocr_reliability"]["reliable"],  # type: ignore[index]
                        "ocr_text": item["ocr_text"],
                    }
                )
            if exp_id in res["top5_ids"]:
                top5_hits += 1

    for item in neg_items:
        latencies.append(float(item["timings_ms"][timing_key]))  # type: ignore[index]
        res = score_sample(item, catalog_books, mode, alpha, tau_clip, tau_ocr, tau_hybrid, tau_clip_fallback)
        if res["accepted"]:
            false_accepts += 1
            errors.append(
                {
                    "sample_id": item["sample_id"],
                    "condition": item["condition"],
                    "type": "false_acceptance",
                    "expected_book_id": None,
                    "expected_title": item["title"],
                    "predicted_book_id": res["top1_id"],
                    "predicted_title": res["top_candidate"]["title"] if res["top_candidate"] else None,
                    "top_score": round(float(res["top_candidate"]["final_score"]), 4) if res["top_candidate"] else 0.0,
                    "clip_score": round(float(res["top_candidate"]["clip_score"]), 4) if res["top_candidate"] else 0.0,
                    "ocr_score": round(float(res["top_candidate"]["ocr_score"]), 4) if res["top_candidate"] else 0.0,
                    "ocr_reliable": item["ocr_reliability"]["reliable"],  # type: ignore[index]
                    "ocr_text": item["ocr_text"],
                }
            )

    n_pos = max(1, len(pos_items))
    n_neg = max(1, len(neg_items))
    return {
        "mode": mode,
        "positive_samples": len(pos_items),
        "negative_samples": len(neg_items),
        "top1_acc_pct": round(100.0 * top1_hits / n_pos, 2),
        "top5_acc_pct": round(100.0 * top5_hits / n_pos, 2),
        "frr_pct": round(100.0 * false_rejects / n_pos, 2),
        "far_pct": round(100.0 * false_accepts / n_neg, 2),
        "mean_latency_ms": round(float(np.mean(latencies)), 2) if latencies else 0.0,
        "p95_latency_ms": round(float(np.percentile(latencies, 95)), 2) if latencies else 0.0,
        "errors": errors,
    }


def tune_on_validation(
    val_items: List[Dict[str, object]],
    catalog_books: List[Dict[str, object]],
) -> Dict[str, float]:
    """
    Dò tìm tham số tối ưu trên tập Validation độc lập:
    Mục tiêu: tối đa hóa (Top1_Acc - 0.5 * FAR - 0.3 * FRR), ưu tiên giữ FAR thấp.
    """
    best_tau_clip = 0.55
    best_clip_obj = -1e9
    for tau in np.arange(0.35, 0.86, 0.05):
        m = compute_metrics(val_items, catalog_books, "clip", 1.0, float(tau), 0.45, 0.50, float(tau))
        obj = m["top1_acc_pct"] - 0.6 * m["far_pct"] - 0.4 * m["frr_pct"]
        if obj > best_clip_obj:
            best_clip_obj = obj
            best_tau_clip = round(float(tau), 2)

    best_tau_ocr = 0.45
    best_ocr_obj = -1e9
    for tau in np.arange(0.30, 0.81, 0.05):
        m = compute_metrics(val_items, catalog_books, "ocr", 0.0, best_tau_clip, float(tau), 0.50, best_tau_clip)
        obj = m["top1_acc_pct"] - 0.6 * m["far_pct"] - 0.4 * m["frr_pct"]
        if obj > best_ocr_obj:
            best_ocr_obj = obj
            best_tau_ocr = round(float(tau), 2)

    best_alpha = 0.60
    best_tau_hybrid = 0.50
    best_hyb_obj = -1e9
    for alpha in (0.40, 0.50, 0.60, 0.70, 0.80):
        for tau_h in np.arange(0.35, 0.81, 0.05):
            m = compute_metrics(
                val_items,
                catalog_books,
                "hybrid",
                float(alpha),
                best_tau_clip,
                best_tau_ocr,
                float(tau_h),
                best_tau_clip,
            )
            obj = m["top1_acc_pct"] - 0.6 * m["far_pct"] - 0.4 * m["frr_pct"]
            if obj > best_hyb_obj:
                best_hyb_obj = obj
                best_alpha = round(float(alpha), 2)
                best_tau_hybrid = round(float(tau_h), 2)

    return {
        "alpha": best_alpha,
        "tau_clip": best_tau_clip,
        "tau_ocr": best_tau_ocr,
        "tau_hybrid": best_tau_hybrid,
        "tau_clip_fallback": best_tau_clip,
    }


def run_evaluation() -> Dict[str, object]:
    ai_dir = Path(__file__).resolve().parent
    reports_dir = ai_dir / "reports"
    reports_dir.mkdir(parents=True, exist_ok=True)

    catalog_books, manifest = load_eval_environment(ai_dir)
    samples: List[Dict[str, object]] = manifest["samples"]
    extracted = extract_features_for_samples(ai_dir, catalog_books, samples)

    val_items = [x for x in extracted if x["split"] == "validation"]
    test_items = [x for x in extracted if x["split"] == "test"]

    # 1. Tối ưu tham số trên Validation
    tuned = tune_on_validation(val_items, catalog_books)
    print(f"[evaluate] Tuned hyperparameters on Validation: {tuned}")

    # 2. Khóa tham số và đánh giá trên Test độc lập cho TN1, TN2, TN3
    experiments = [
        ("TN1", "CLIP pretrained (ViT-B/32)", "clip"),
        ("TN2", "Tesseract OCR (vie+eng)", "ocr"),
        ("TN3", "CLIP + OCR (Adaptive Fusion)", "hybrid"),
    ]

    summary_rows: List[Dict[str, object]] = []
    condition_rows: List[Dict[str, object]] = []
    all_test_errors: Dict[str, List[Dict[str, object]]] = {}

    conditions = sorted({str(x["condition"]) for x in test_items if x["is_positive"]})

    for exp_code, exp_label, mode in experiments:
        res_test = compute_metrics(
            test_items,
            catalog_books,
            mode,
            tuned["alpha"],
            tuned["tau_clip"],
            tuned["tau_ocr"],
            tuned["tau_hybrid"],
            tuned["tau_clip_fallback"],
        )
        all_test_errors[exp_code] = res_test["errors"]
        summary_rows.append(
            {
                "experiment": exp_code,
                "method": exp_label,
                "mode": mode,
                "test_positive": res_test["positive_samples"],
                "test_negative": res_test["negative_samples"],
                "top1_acc_pct": res_test["top1_acc_pct"],
                "top5_acc_pct": res_test["top5_acc_pct"],
                "far_pct": res_test["far_pct"],
                "frr_pct": res_test["frr_pct"],
                "mean_latency_ms": res_test["mean_latency_ms"],
                "p95_latency_ms": res_test["p95_latency_ms"],
            }
        )

        for cond in conditions:
            cond_items = [x for x in test_items if x["is_positive"] and x["condition"] == cond]
            m_cond = compute_metrics(
                cond_items,
                catalog_books,
                mode,
                tuned["alpha"],
                tuned["tau_clip"],
                tuned["tau_ocr"],
                tuned["tau_hybrid"],
                tuned["tau_clip_fallback"],
            )
            condition_rows.append(
                {
                    "experiment": exp_code,
                    "method": exp_label,
                    "condition": cond,
                    "samples": len(cond_items),
                    "top1_acc_pct": m_cond["top1_acc_pct"],
                    "top5_acc_pct": m_cond["top5_acc_pct"],
                    "frr_pct": m_cond["frr_pct"],
                }
            )

    # 3. Xuất file CSV tổng hợp & CSV theo điều kiện ảnh
    summary_csv = reports_dir / "eval_summary.csv"
    with summary_csv.open("w", newline="", encoding="utf-8-sig") as f:
        writer = csv.DictWriter(f, fieldnames=list(summary_rows[0].keys()))
        writer.writeheader()
        writer.writerows(summary_rows)

    cond_csv = reports_dir / "eval_by_condition.csv"
    with cond_csv.open("w", newline="", encoding="utf-8-sig") as f:
        writer = csv.DictWriter(f, fieldnames=list(condition_rows[0].keys()))
        writer.writeheader()
        writer.writerows(condition_rows)

    # 4. Xuất báo cáo Markdown kèm phân tích lỗi cho luận văn
    md_lines = [
        "# Báo cáo Thực nghiệm Nhận diện Bìa Sách MiSa (TN1, TN2, TN3)",
        "",
        f"- **Quy mô danh mục**: {len(catalog_books)} đầu sách",
        f"- **Tập Validation (chọn tham số)**: {len(val_items)} ảnh ({sum(1 for x in val_items if x['is_positive'])} trong kho, {sum(1 for x in val_items if not x['is_positive'])} ngoài kho)",
        f"- **Tập Test độc lập (báo cáo kết quả)**: {len(test_items)} ảnh ({sum(1 for x in test_items if x['is_positive'])} trong kho, {sum(1 for x in test_items if not x['is_positive'])} ngoài kho)",
        f"- **Tham số tối ưu cố định từ Validation**: `alpha = {tuned['alpha']}`, `tau_clip = {tuned['tau_clip']}`, `tau_ocr = {tuned['tau_ocr']}`, `tau_hybrid = {tuned['tau_hybrid']}`, `tau_clip_fallback = {tuned['tau_clip_fallback']}`",
        f"- **Mức RAM tiến trình sau đánh giá**: `{rss_mb()} MB`",
        "",
        "## 1. Bảng So sánh Tổng thể 3 Phương pháp trên Tập Test",
        "",
        "| Thí nghiệm | Phương pháp | Top-1 (%) | Top-5 (%) | FAR (%) | FRR (%) | Mean (ms) | p95 (ms) |",
        "| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: |",
    ]
    for r in summary_rows:
        md_lines.append(
            f"| **{r['experiment']}** | {r['method']} | {r['top1_acc_pct']} | {r['top5_acc_pct']} | {r['far_pct']} | {r['frr_pct']} | {r['mean_latency_ms']} | {r['p95_latency_ms']} |"
        )

    md_lines.extend(
        [
            "",
            "## 2. Độ chính xác Top-1 (%) theo Từng Điều kiện Ảnh trên Tập Test",
            "",
            "| Thí nghiệm | Điều kiện ảnh | Số mẫu | Top-1 (%) | Top-5 (%) | FRR (%) |",
            "| :--- | :--- | :---: | :---: | :---: | :---: |",
        ]
    )
    for r in condition_rows:
        md_lines.append(
            f"| **{r['experiment']}** | `{r['condition']}` | {r['samples']} | {r['top1_acc_pct']} | {r['top5_acc_pct']} | {r['frr_pct']} |"
        )

    md_lines.extend(["", "## 3. Phân tích Các Trường hợp Nhận diện Sai trên Tập Test (Error Analysis)", ""])
    for exp_code, errs in all_test_errors.items():
        md_lines.append(f"### {exp_code} ({len(errs)} lỗi)")
        if not errs:
            md_lines.append("- Không có lỗi nào trên tập Test.")
        else:
            for e in errs[:12]:
                md_lines.append(
                    f"- `{e['sample_id']}` (`{e['condition']}`, `{e['type']}`): Mong đợi **{e['expected_title']}** (`{e['expected_book_id']}`) $\\rightarrow$ Dự đoán **{e['predicted_title']}** (`{e['predicted_book_id']}`), `score={e['top_score']}` (`clip={e['clip_score']}`, `ocr={e['ocr_score']}`, `ocr_reliable={e['ocr_reliable']}`)"
                )
        md_lines.append("")

    eval_md = reports_dir / "eval_report.md"
    eval_md.write_text("\n".join(md_lines), encoding="utf-8")

    details_json = reports_dir / "eval_details.json"
    details_json.write_text(
        json.dumps(
            {
                "tuned_params": tuned,
                "summary": summary_rows,
                "by_condition": condition_rows,
                "errors": all_test_errors,
            },
            indent=2,
            ensure_ascii=False,
        ),
        encoding="utf-8",
    )

    print("\n".join(md_lines[:35]))
    return {"tuned": tuned, "summary": summary_rows, "by_condition": condition_rows}


if __name__ == "__main__":
    run_evaluation()
