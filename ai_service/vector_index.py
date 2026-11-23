import threading
import time
from typing import Dict, List, Optional, Tuple

import numpy as np

from clip_encoder import EXPECTED_DIMENSION, ClipImageEncoder


class InMemoryVectorIndex:
    """
    Quản lý ma trận vector đặc trưng ảnh bìa (N x 512, chuẩn hóa L2) trong RAM bằng NumPy.
    - Sử dụng Copy-on-Write snapshot để các phép tìm kiếm (search) không bao giờ đọc phải ma trận đang cập nhật dở.
    - Bắt buộc tất cả vector trong index phải có cùng model_version và mỗi book_id chỉ giữ vector của ảnh bìa hiện hành.
    """

    def __init__(self, dimension: int = EXPECTED_DIMENSION) -> None:
        self.dimension = dimension
        self._lock = threading.RLock()
        self._items: Dict[int, Dict[str, object]] = {}
        self._vectors: Dict[int, np.ndarray] = {}
        self._matrix: Optional[np.ndarray] = None
        self._ordered_ids: Tuple[int, ...] = ()
        self._snapshot_items: Tuple[Dict[str, object], ...] = ()
        self._model_version: Optional[str] = None
        self._revision: int = 0
        self._last_updated_at: Optional[float] = None

    def _rebuild_snapshot_unlocked(self) -> None:
        if not self._vectors:
            self._matrix = None
            self._ordered_ids = ()
            self._snapshot_items = ()
            return
        ids = tuple(sorted(self._vectors.keys()))
        mat = np.stack([self._vectors[i] for i in ids], axis=0).astype(np.float32)
        mat.setflags(write=False)
        snap_items = tuple(dict(self._items[i]) for i in ids)
        self._ordered_ids = ids
        self._matrix = mat
        self._snapshot_items = snap_items

    def reload(self, entries: List[Dict[str, object]], model_version: Optional[str] = None) -> Dict[str, object]:
        t0 = time.perf_counter()
        target_version = (model_version or self._model_version or "").strip() or None
        new_items: Dict[int, Dict[str, object]] = {}
        new_vectors: Dict[int, np.ndarray] = {}
        seen_books: Dict[int, int] = {}
        skipped = 0

        for entry in entries:
            try:
                if entry.get("is_primary") is False:
                    skipped += 1
                    continue
                image_id = int(entry["image_id"])
                book_id = int(entry["book_id"])
                if image_id <= 0 or book_id <= 0:
                    skipped += 1
                    continue
                item_version = str(entry.get("model_version") or "").strip()
                if target_version and item_version and item_version != target_version:
                    skipped += 1
                    continue
                effective_version = target_version or item_version
                if not target_version and effective_version:
                    target_version = effective_version

                raw_vec = entry["embedding"]
                vec = ClipImageEncoder.validate_and_normalize_vector(np.asarray(raw_vec, dtype=np.float32))

                # Nếu cùng book_id xuất hiện nhiều hơn 1 ảnh bìa trong payload, chỉ giữ ảnh mới nhất
                prev_img_id = seen_books.get(book_id)
                if prev_img_id is not None and prev_img_id != image_id:
                    new_items.pop(prev_img_id, None)
                    new_vectors.pop(prev_img_id, None)
                seen_books[book_id] = image_id

                new_items[image_id] = {
                    "image_id": image_id,
                    "book_id": book_id,
                    "image_url": str(entry.get("image_url") or ""),
                    "image_hash": str(entry.get("image_hash") or ""),
                    "model_version": effective_version or "",
                }
                new_vectors[image_id] = vec
            except Exception:
                skipped += 1

        # Hoán đổi nguyên tử toàn bộ trạng thái và snapshot trong khóa ngắn
        with self._lock:
            self._items = new_items
            self._vectors = new_vectors
            self._model_version = target_version
            self._rebuild_snapshot_unlocked()
            self._revision += 1
            self._last_updated_at = time.time()
            count = len(self._ordered_ids)
            rev = self._revision

        return {
            "loaded": count,
            "skipped": skipped,
            "revision": rev,
            "model_version": target_version,
            "elapsed_ms": round((time.perf_counter() - t0) * 1000.0, 2),
        }

    def upsert(
        self,
        image_id: int,
        book_id: int,
        embedding: List[float],
        image_url: str = "",
        image_hash: str = "",
        model_version: str = "",
        is_primary: bool = True,
    ) -> Dict[str, object]:
        img_id = int(image_id)
        b_id = int(book_id)
        if img_id <= 0 or b_id <= 0:
            raise ValueError("image_id và book_id phải là số nguyên dương.")
        if not is_primary:
            raise ValueError("Chỉ cho phép đưa ảnh bìa chính (is_primary=True) vào kho vector.")

        vec = ClipImageEncoder.validate_and_normalize_vector(np.asarray(embedding, dtype=np.float32))
        incoming_version = (model_version or "").strip()

        with self._lock:
            if self._model_version and incoming_version and incoming_version != self._model_version:
                raise ValueError(
                    f"Không thể trộn model_version '{incoming_version}' vào index đang dùng '{self._model_version}'."
                )
            effective_version = self._model_version or incoming_version
            if not self._model_version and effective_version:
                self._model_version = effective_version

            # Loại bỏ mọi ảnh bìa cũ của cùng book_id (nếu Admin thay sang image_id mới)
            stale_ids = [
                old_id
                for old_id, meta in self._items.items()
                if int(meta["book_id"]) == b_id and old_id != img_id
            ]
            for old_id in stale_ids:
                self._items.pop(old_id, None)
                self._vectors.pop(old_id, None)

            self._items[img_id] = {
                "image_id": img_id,
                "book_id": b_id,
                "image_url": image_url,
                "image_hash": image_hash,
                "model_version": effective_version,
            }
            self._vectors[img_id] = vec
            self._rebuild_snapshot_unlocked()
            self._revision += 1
            self._last_updated_at = time.time()
            total = len(self._ordered_ids)
            rev = self._revision

        return {
            "image_id": img_id,
            "book_id": b_id,
            "replaced_image_ids": stale_ids,
            "total_indexed": total,
            "revision": rev,
        }

    def remove_images(self, image_ids: List[int]) -> int:
        removed = 0
        with self._lock:
            for raw_id in image_ids:
                img_id = int(raw_id)
                if img_id in self._vectors:
                    del self._vectors[img_id]
                    self._items.pop(img_id, None)
                    removed += 1
            if removed > 0:
                self._rebuild_snapshot_unlocked()
                self._revision += 1
                self._last_updated_at = time.time()
        return removed

    def remove_books(self, book_ids: List[int]) -> int:
        target_books = {int(b) for b in book_ids}
        with self._lock:
            to_delete = [
                img_id
                for img_id, meta in self._items.items()
                if int(meta["book_id"]) in target_books
            ]
        return self.remove_images(to_delete)

    def search(
        self,
        query_vec: np.ndarray,
        top_k: int = 10,
        min_score: float = 0.0,
    ) -> Dict[str, object]:
        t0 = time.perf_counter()
        q = ClipImageEncoder.validate_and_normalize_vector(query_vec)

        # Lấy tham chiếu nguyên tử tới snapshot bất biến (immutable tuple & read-only ndarray)
        with self._lock:
            mat = self._matrix
            snap_items = self._snapshot_items
            rev = self._revision
            model_ver = self._model_version

        if mat is None or not snap_items:
            return {
                "matches": [],
                "total_indexed": 0,
                "revision": rev,
                "index_model_version": model_ver,
                "search_ms": 0.0,
            }

        scores = (mat @ q).astype(np.float32)

        best_by_book: Dict[int, Dict[str, object]] = {}
        for idx, meta in enumerate(snap_items):
            score = float(scores[idx])
            if not np.isfinite(score) or score < min_score:
                continue
            book_id = int(meta["book_id"])
            prev = best_by_book.get(book_id)
            if prev is None or score > float(prev["clip_score"]):
                best_by_book[book_id] = {
                    "book_id": book_id,
                    "image_id": int(meta["image_id"]),
                    "image_url": meta["image_url"],
                    "image_hash": meta["image_hash"],
                    "model_version": meta["model_version"],
                    "clip_score": round(score, 6),
                }

        ranked = sorted(best_by_book.values(), key=lambda x: float(x["clip_score"]), reverse=True)
        limit = max(1, min(50, int(top_k)))
        elapsed_ms = round((time.perf_counter() - t0) * 1000.0, 4)
        return {
            "matches": ranked[:limit],
            "total_indexed": len(snap_items),
            "revision": rev,
            "index_model_version": model_ver,
            "search_ms": elapsed_ms,
        }

    def stats(self) -> Dict[str, object]:
        with self._lock:
            distinct_books = len({int(m["book_id"]) for m in self._items.values()})
            matrix_bytes = int(self._matrix.nbytes) if self._matrix is not None else 0
            return {
                "total_vectors": len(self._ordered_ids),
                "distinct_books": distinct_books,
                "dimension": self.dimension,
                "matrix_bytes": matrix_bytes,
                "model_version": self._model_version,
                "revision": self._revision,
                "last_updated_at": self._last_updated_at,
            }


_INDEX_INSTANCE: Optional[InMemoryVectorIndex] = None
_INDEX_LOCK = threading.Lock()


def get_vector_index() -> InMemoryVectorIndex:
    global _INDEX_INSTANCE
    if _INDEX_INSTANCE is None:
        with _INDEX_LOCK:
            if _INDEX_INSTANCE is None:
                _INDEX_INSTANCE = InMemoryVectorIndex()
    return _INDEX_INSTANCE


def reset_vector_index_for_testing() -> None:
    global _INDEX_INSTANCE
    with _INDEX_LOCK:
        _INDEX_INSTANCE = InMemoryVectorIndex()
