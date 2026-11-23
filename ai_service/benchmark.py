import argparse
import glob
import json
import os
import platform
import time
from pathlib import Path
from typing import Dict, List, Optional, Tuple

import numpy as np
import psutil

from clip_encoder import ClipImageEncoder


def get_process_memory_info() -> Tuple[float, float]:
    """
    Trả về (current_rss_mb, os_peak_working_set_mb).
    Trên Windows, psutil trả về trường peak_wset (Peak Working Set thực sự do OS ghi nhận).
    """
    mem = psutil.Process(os.getpid()).memory_info()
    rss_mb = round(mem.rss / (1024 * 1024), 2)
    peak_bytes = getattr(mem, "peak_wset", mem.rss)
    peak_mb = round(peak_bytes / (1024 * 1024), 2)
    return rss_mb, peak_mb


def collect_benchmark_images(root: Path, manifest_path: Optional[str] = None) -> Tuple[List[Dict[str, object]], str]:
    books_dir = root / "backend" / "uploads" / "books"
    items: List[Dict[str, object]] = []

    if manifest_path:
        mpath = Path(manifest_path)
        if mpath.exists():
            data = json.loads(mpath.read_text(encoding="utf-8"))
            for row in data:
                if not row.get("is_primary", True):
                    continue
                rel = str(row.get("image_url", "")).lstrip("/\\")
                full = root / "backend" / rel
                if full.exists():
                    items.append(
                        {
                            "path": str(full),
                            "filename": full.name,
                            "book_id": row.get("book_id"),
                            "is_primary": True,
                        }
                    )
            if items:
                return items, "manifest_primary_covers"

    image_paths = sorted(
        [
            p
            for ext in ("*.jpg", "*.jpeg", "*.png", "*.webp")
            for p in glob.glob(str(books_dir / ext))
        ]
    )
    for p in image_paths:
        path_obj = Path(p)
        items.append(
            {
                "path": str(path_obj),
                "filename": path_obj.name,
                "book_id": None,
                "is_primary": None,
            }
        )
    return items, "uploads_directory_files"


def get_package_versions() -> Dict[str, str]:
    versions = {
        "python": platform.python_version(),
        "numpy": np.__version__,
        "psutil": psutil.__version__,
    }
    try:
        import PIL

        versions["pillow"] = PIL.__version__
    except Exception:
        versions["pillow"] = "unknown"
    try:
        import torch

        versions["torch"] = torch.__version__
    except Exception:
        versions["torch"] = "unavailable"
    try:
        import open_clip

        versions["open_clip"] = getattr(open_clip, "__version__", "installed")
    except Exception:
        versions["open_clip"] = "unavailable"
    return versions


def run_benchmark(
    rounds: int = 100,
    warmup: int = 3,
    manifest_path: Optional[str] = None,
    output_filename: str = "stage2_clip_benchmark_v2.json",
) -> Dict[str, object]:
    root = Path(__file__).resolve().parent.parent
    image_items, source_mode = collect_benchmark_images(root, manifest_path)
    if not image_items:
        raise RuntimeError("Không tìm thấy file ảnh nào để chạy benchmark.")

    raw_images: List[bytes] = [Path(str(item["path"])).read_bytes() for item in image_items]
    unique_hashes = {ClipImageEncoder.sha256_bytes(raw) for raw in raw_images}
    verified_book_ids = [item["book_id"] for item in image_items if item.get("book_id") is not None]
    has_verified_distinct_books = len(verified_book_ids) == len(image_items) and len(set(verified_book_ids)) > 1

    rss_before_load, peak_before_load = get_process_memory_info()
    t_load0 = time.perf_counter()
    encoder = ClipImageEncoder()
    load_ms = round((time.perf_counter() - t_load0) * 1000.0, 2)
    rss_after_load, _ = get_process_memory_info()

    sampled_rss: List[float] = [rss_before_load, rss_after_load]

    for i in range(max(1, warmup)):
        encoder.encode_bytes(raw_images[i % len(raw_images)])
        curr_rss, _ = get_process_memory_info()
        sampled_rss.append(curr_rss)

    rss_after_warmup, _ = get_process_memory_info()

    latencies: List[float] = []
    vectors: List[np.ndarray] = []
    for r in range(rounds):
        raw = raw_images[r % len(raw_images)]
        vec, elapsed_ms = encoder.encode_bytes(raw)
        latencies.append(elapsed_ms)
        curr_rss, _ = get_process_memory_info()
        sampled_rss.append(curr_rss)
        if r < len(raw_images):
            vectors.append(vec)

    rss_after_benchmark, os_peak_working_set_mb = get_process_memory_info()
    max_sampled_rss_mb = round(float(max(sampled_rss)), 2)

    matrix_timings: Dict[str, Dict[str, float]] = {}
    q = vectors[0]
    for size in (100, 1000, 10000):
        rng = np.random.default_rng(42)
        mat = rng.standard_normal((size, encoder.dimension), dtype=np.float32)
        mat /= np.linalg.norm(mat, axis=1, keepdims=True)
        mat_samples: List[float] = []
        for _ in range(50):
            t_m0 = time.perf_counter()
            _ = mat @ q
            mat_samples.append((time.perf_counter() - t_m0) * 1000.0)
        matrix_timings[f"vectors_{size}"] = {
            "mean_ms": round(float(np.mean(mat_samples)), 4),
            "median_p50_ms": round(float(np.percentile(mat_samples, 50)), 4),
            "p95_ms": round(float(np.percentile(mat_samples, 95)), 4),
            "min_ms": round(float(np.min(mat_samples)), 4),
            "max_ms": round(float(np.max(mat_samples)), 4),
        }

    mat_real = np.stack(vectors, axis=0)
    sim_matrix = mat_real @ mat_real.T
    off_diag = sim_matrix[~np.eye(len(vectors), dtype=bool)]

    pairwise_key = (
        "verified_different_books_similarity"
        if has_verified_distinct_books
        else "distinct_image_files_unverified_book_ids_similarity"
    )

    report: Dict[str, object] = {
        "environment": {
            "platform": platform.platform(),
            "processor": platform.processor(),
            "cpu_count_logical": os.cpu_count(),
            "torch_num_threads": encoder.cpu_threads,
            "total_system_ram_gb": round(psutil.virtual_memory().total / (1024**3), 2),
            "packages": get_package_versions(),
        },
        "encoder": encoder.info(),
        "dataset_info": {
            "source_mode": source_mode,
            "image_files_count": len(raw_images),
            "unique_sha256_files_count": len(unique_hashes),
            "verified_distinct_book_ids": has_verified_distinct_books,
            "filenames": [item["filename"] for item in image_items],
        },
        "memory_mb": {
            "before_model_load_rss_mb": rss_before_load,
            "after_model_load_rss_mb": rss_after_load,
            "after_warmup_rss_mb": rss_after_warmup,
            "after_benchmark_rss_mb": rss_after_benchmark,
            "max_sampled_rss_mb": max_sampled_rss_mb,
            "os_peak_working_set_mb": os_peak_working_set_mb,
            "model_load_delta_rss_mb": round(rss_after_load - rss_before_load, 2),
        },
        "latency_single_image_ms": {
            "warmup_runs": warmup,
            "measured_runs": rounds,
            "model_load_time_ms": load_ms,
            "mean_ms": round(float(np.mean(latencies)), 2),
            "median_p50_ms": round(float(np.percentile(latencies, 50)), 2),
            "p95_ms": round(float(np.percentile(latencies, 95)), 2),
            "min_ms": round(float(np.min(latencies)), 2),
            "max_ms": round(float(np.max(latencies)), 2),
        },
        "cosine_search_in_memory_ms": matrix_timings,
        "pairwise_similarity": {
            "self_similarity_mean": round(float(np.diag(sim_matrix).mean()), 4),
            f"{pairwise_key}_mean": round(float(off_diag.mean()), 4) if off_diag.size else 0.0,
            f"{pairwise_key}_max": round(float(off_diag.max()), 4) if off_diag.size else 0.0,
            f"{pairwise_key}_min": round(float(off_diag.min()), 4) if off_diag.size else 0.0,
        },
    }

    reports_dir = Path(__file__).resolve().parent / "reports"
    reports_dir.mkdir(parents=True, exist_ok=True)
    out_file = reports_dir / output_filename
    out_file.write_text(json.dumps(report, indent=2, ensure_ascii=False), encoding="utf-8")
    print(json.dumps(report, indent=2, ensure_ascii=False))
    return report


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Benchmark CLIP ViT-B-32 trên CPU.")
    parser.add_argument("--rounds", type=int, default=100, help="Số lượt đo suy luận (mặc định: 100)")
    parser.add_argument("--warmup", type=int, default=3, help="Số lượt warm-up trước khi đo (mặc định: 3)")
    parser.add_argument("--manifest", type=str, default=None, help="Đường dẫn file manifest JSON ảnh bìa chính")
    parser.add_argument(
        "--output",
        type=str,
        default="stage2_clip_benchmark_v2.json",
        help="Tên file báo cáo JSON xuất ra trong ai_service/reports/",
    )
    args = parser.parse_args()
    run_benchmark(rounds=args.rounds, warmup=args.warmup, manifest_path=args.manifest, output_filename=args.output)
