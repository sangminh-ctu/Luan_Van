import gc
import hashlib
import io
import os
import threading
import time
from typing import Any, Callable, Dict, List, Optional, Tuple

import numpy as np
from PIL import Image, ImageOps, UnidentifiedImageError

MAX_IMAGE_PIXELS = 25_000_000
Image.MAX_IMAGE_PIXELS = MAX_IMAGE_PIXELS
ALLOWED_IMAGE_FORMATS = {"JPEG", "PNG", "WEBP"}
EXPECTED_DIMENSION = 512


class ClipModelUnavailableError(RuntimeError):
    """Báo lỗi khi mô hình CLIP không thể khởi tạo hoặc chưa sẵn sàng."""


class InvalidImageError(ValueError):
    """Báo lỗi khi dữ liệu ảnh rỗng, hỏng, sai định dạng hoặc vượt quá số pixel cho phép."""


class ClipInferenceError(RuntimeError):
    """Báo lỗi khi quá trình suy luận hoặc kiểm tra tính hợp lệ của vector thất bại."""


class ClipImageEncoder:
    """
    Bộ trích xuất vector đặc trưng ảnh bìa sách chuẩn hóa L2 (||v||_2 = 1).
    Sử dụng duy nhất CLIP ViT-B-32 (pretrained laion2b_s34b_b79k) trên CPU qua open_clip.
    Không tự động chuyển sang mô hình thay thế nếu CLIP lỗi.
    """

    def __init__(self, model_name: str = "ViT-B-32", pretrained: str = "laion2b_s34b_b79k") -> None:
        self.model_name = model_name
        self.pretrained = pretrained
        self.backend = "uninitialized"
        self.model_version = f"clip-{model_name.lower()}-{pretrained}"
        self.dimension = EXPECTED_DIMENSION
        self._model: Optional[Any] = None
        self._preprocess: Optional[Callable[[Image.Image], Any]] = None
        self._torch: Optional[Any] = None
        self.load_time_ms = 0.0
        self.cpu_threads = 1
        self._init_encoder()

    def _init_encoder(self) -> None:
        start = time.perf_counter()
        if os.environ.get("CLIP_FORCE_LOAD_FAILURE", "").lower() == "true":
            raise ClipModelUnavailableError("CLIP_FORCE_LOAD_FAILURE đang bật để kiểm thử lỗi nạp model.")

        try:
            import open_clip
            import torch
        except Exception as exc:
            raise ClipModelUnavailableError(f"Không thể nạp thư viện open_clip hoặc torch: {exc}") from exc

        try:
            os.environ.setdefault("HF_HUB_DISABLE_SYMLINKS_WARNING", "1")
            threads = max(1, min(4, os.cpu_count() or 2))
            torch.set_num_threads(threads)
            self.cpu_threads = int(torch.get_num_threads())

            model, _, preprocess = open_clip.create_model_and_transforms(
                self.model_name,
                pretrained=self.pretrained,
                device="cpu",
            )
            model.eval()

            if not hasattr(model, "visual"):
                raise ClipModelUnavailableError("Mô hình CLIP không có thành phần visual encoder.")

            # Chỉ giải phóng các thuộc tính thuộc nhánh Text Transformer ở cấp root của CLIP,
            # tuyệt đối không đụng tới model.visual (nơi chứa model.visual.positional_embedding, conv1, transformer...).
            for text_attr in ("transformer", "token_embedding", "ln_final", "text_projection", "positional_embedding"):
                if hasattr(model, text_attr):
                    delattr(model, text_attr)
            gc.collect()

            self._model = model
            self._preprocess = preprocess
            self._torch = torch
            self.backend = "open_clip_cpu"
            self.dimension = EXPECTED_DIMENSION
            self.load_time_ms = round((time.perf_counter() - start) * 1000.0, 2)
        except ClipModelUnavailableError:
            raise
        except Exception as exc:
            raise ClipModelUnavailableError(
                f"Không thể khởi tạo CLIP {self.model_name} ({self.pretrained}): {exc}"
            ) from exc

    @property
    def is_ready(self) -> bool:
        return (
            self.backend == "open_clip_cpu"
            and self._model is not None
            and self._preprocess is not None
            and self._torch is not None
        )

    def _ensure_ready(self) -> None:
        if not self.is_ready:
            raise ClipModelUnavailableError("Mô hình CLIP chưa sẵn sàng để suy luận.")

    @staticmethod
    def sha256_bytes(data: bytes) -> str:
        return hashlib.sha256(data).hexdigest()

    @staticmethod
    def load_pil_image(data: bytes) -> Image.Image:
        if not data:
            raise InvalidImageError("Dữ liệu ảnh rỗng.")
        try:
            with Image.open(io.BytesIO(data)) as raw_img:
                fmt = (raw_img.format or "").upper()
                if fmt not in ALLOWED_IMAGE_FORMATS:
                    raise InvalidImageError(f"Định dạng ảnh không được hỗ trợ: {fmt or 'unknown'}.")
                width, height = raw_img.size
                if width <= 0 or height <= 0:
                    raise InvalidImageError("Kích thước ảnh không hợp lệ.")
                if width * height > MAX_IMAGE_PIXELS:
                    raise InvalidImageError("Số điểm ảnh vượt quá giới hạn an toàn.")
                raw_img.load()
                transposed = ImageOps.exif_transpose(raw_img)
                return transposed.convert("RGB")
        except InvalidImageError:
            raise
        except (UnidentifiedImageError, Image.DecompressionBombError, OSError, SyntaxError, ValueError) as exc:
            raise InvalidImageError("File ảnh bị hỏng hoặc không thể giải mã.") from exc

    @staticmethod
    def validate_and_normalize_vector(vec: np.ndarray) -> np.ndarray:
        arr = np.asarray(vec, dtype=np.float32)
        if arr.ndim != 1 or arr.shape[0] != EXPECTED_DIMENSION:
            raise ClipInferenceError(
                f"Embedding phải là vector 1 chiều {EXPECTED_DIMENSION} phần tử, nhận được shape={arr.shape}."
            )
        if not np.all(np.isfinite(arr)):
            raise ClipInferenceError("Embedding chứa giá trị NaN hoặc Infinity.")
        norm = float(np.linalg.norm(arr))
        if not np.isfinite(norm) or norm <= 1e-8:
            raise ClipInferenceError("Embedding có chuẩn L2 bằng 0 hoặc không hợp lệ.")
        normalized = (arr / norm).astype(np.float32)
        final_norm = float(np.linalg.norm(normalized))
        if not np.all(np.isfinite(normalized)) or abs(final_norm - 1.0) > 1e-3:
            raise ClipInferenceError(f"Chuẩn hóa L2 thất bại (norm={final_norm}).")
        return normalized

    def encode_pil(self, img: Image.Image) -> np.ndarray:
        self._ensure_ready()
        assert self._torch is not None and self._preprocess is not None and self._model is not None
        try:
            with self._torch.inference_mode():
                tensor = self._preprocess(img).unsqueeze(0)
                features = self._model.encode_image(tensor)
                raw_vec = features[0].detach().cpu().numpy().astype(np.float32)
        except Exception as exc:
            raise ClipInferenceError(f"Lỗi khi trích xuất đặc trưng ảnh đơn: {exc}") from exc
        return self.validate_and_normalize_vector(raw_vec)

    def encode_bytes(self, data: bytes) -> Tuple[np.ndarray, float]:
        self._ensure_ready()
        t0 = time.perf_counter()
        img = self.load_pil_image(data)
        vec = self.encode_pil(img)
        elapsed_ms = round((time.perf_counter() - t0) * 1000.0, 2)
        return vec, elapsed_ms

    def encode_batch_bytes(self, items: List[bytes]) -> Tuple[List[np.ndarray], float]:
        self._ensure_ready()
        if not items:
            raise InvalidImageError("Danh sách ảnh batch rỗng.")
        t0 = time.perf_counter()
        imgs = [self.load_pil_image(raw) for raw in items]
        assert self._torch is not None and self._preprocess is not None and self._model is not None
        try:
            with self._torch.inference_mode():
                batch = self._torch.stack([self._preprocess(img) for img in imgs], dim=0)
                features = self._model.encode_image(batch).detach().cpu().numpy().astype(np.float32)
        except Exception as exc:
            raise ClipInferenceError(f"Lỗi khi trích xuất đặc trưng batch ảnh: {exc}") from exc

        if features.ndim != 2 or features.shape[0] != len(items) or features.shape[1] != EXPECTED_DIMENSION:
            raise ClipInferenceError(
                f"Kích thước đầu ra batch không hợp lệ: {features.shape}, mong đợi ({len(items)}, {EXPECTED_DIMENSION})."
            )

        vecs = [self.validate_and_normalize_vector(features[i]) for i in range(len(items))]
        elapsed_ms = round((time.perf_counter() - t0) * 1000.0, 2)
        return vecs, elapsed_ms

    def info(self) -> Dict[str, object]:
        return {
            "ready": self.is_ready,
            "backend": self.backend,
            "model_name": self.model_name,
            "pretrained": self.pretrained,
            "model_version": self.model_version,
            "dimension": self.dimension,
            "cpu_threads": self.cpu_threads,
            "load_time_ms": self.load_time_ms,
        }


_ENCODER_INSTANCE: Optional[ClipImageEncoder] = None
_ENCODER_LOCK = threading.Lock()


def get_clip_encoder() -> ClipImageEncoder:
    global _ENCODER_INSTANCE
    if _ENCODER_INSTANCE is None:
        with _ENCODER_LOCK:
            if _ENCODER_INSTANCE is None:
                _ENCODER_INSTANCE = ClipImageEncoder()
    return _ENCODER_INSTANCE


def peek_clip_encoder() -> Optional[ClipImageEncoder]:
    return _ENCODER_INSTANCE


def reset_clip_encoder_for_testing() -> None:
    global _ENCODER_INSTANCE
    with _ENCODER_LOCK:
        _ENCODER_INSTANCE = None
