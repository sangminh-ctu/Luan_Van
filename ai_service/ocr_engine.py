import os
import re
import shutil
import threading
import time
import urllib.request
from pathlib import Path
from typing import Dict, List, Optional

from PIL import Image, ImageFilter, ImageOps

from clip_encoder import ClipImageEncoder
from text_matcher import (
    evaluate_ocr_reliability,
    extract_valid_isbns,
    normalize_vi,
    score_candidate_ocr,
    tokenize_vi,
)

DEFAULT_TESSERACT_PATHS = [
    r"C:\Program Files\Tesseract-OCR\tesseract.exe",
    r"C:\Program Files (x86)\Tesseract-OCR\tesseract.exe",
    os.path.expandvars(r"%LOCALAPPDATA%\Programs\Tesseract-OCR\tesseract.exe"),
    os.path.expandvars(r"%LOCALAPPDATA%\Tesseract-OCR\tesseract.exe"),
]
VIE_TESSDATA_URL = "https://github.com/tesseract-ocr/tessdata_fast/raw/main/vie.traineddata"
ENG_TESSDATA_URL = "https://github.com/tesseract-ocr/tessdata_fast/raw/main/eng.traineddata"


class OcrEngineUnavailableError(RuntimeError):
    """Báo lỗi khi không tìm thấy hoặc không thể chạy Tesseract OCR."""


class BookCoverOcrEngine:
    """
    Bộ nhận diện văn bản trên bìa sách sử dụng Tesseract OCR (vie+eng):
    - Tiền xử lý ảnh bìa đa bước (chuyển xám, chuẩn hóa kích thước, tăng tương phản cục bộ, làm sắc nét cạnh chữ).
    - Trích xuất văn bản từng dòng, tính điểm tin cậy trung bình (mean_confidence) từ image_to_data.
    - Trích xuất mã ISBN-10 / ISBN-13 có kiểm tra checksum.
    """

    def __init__(self) -> None:
        self.tessdata_dir = Path(__file__).resolve().parent / "tessdata"
        self.tesseract_cmd: Optional[str] = None
        self.available_languages: List[str] = []
        self.lang_config = "eng"
        self._init_tesseract()

    def _find_tesseract_binary(self) -> Optional[str]:
        env_cmd = (os.environ.get("TESSERACT_CMD") or "").strip()
        if env_cmd and Path(env_cmd).exists():
            return env_cmd
        which_cmd = shutil.which("tesseract")
        if which_cmd:
            return which_cmd
        for candidate in DEFAULT_TESSERACT_PATHS:
            if candidate and Path(candidate).exists():
                return candidate
        return None

    def _ensure_local_tessdata(self, system_tessdata: Optional[Path]) -> Path:
        self.tessdata_dir.mkdir(parents=True, exist_ok=True)
        for lang, url in [("eng", ENG_TESSDATA_URL), ("vie", VIE_TESSDATA_URL)]:
            local_file = self.tessdata_dir / f"{lang}.traineddata"
            if local_file.exists() and local_file.stat().st_size > 100_000:
                continue
            if system_tessdata and (system_tessdata / f"{lang}.traineddata").exists():
                shutil.copyfile(system_tessdata / f"{lang}.traineddata", local_file)
                continue
            try:
                urllib.request.urlretrieve(url, str(local_file))
            except Exception as exc:
                print(f"[ocr_engine] Warning: could not download {lang}.traineddata: {exc}")
        return self.tessdata_dir

    def _init_tesseract(self) -> None:
        import pytesseract

        binary = self._find_tesseract_binary()
        if not binary:
            self.tesseract_cmd = None
            return

        self.tesseract_cmd = binary
        pytesseract.pytesseract.tesseract_cmd = binary
        sys_tessdata = Path(binary).resolve().parent / "tessdata"
        active_tessdata = self._ensure_local_tessdata(sys_tessdata if sys_tessdata.exists() else None)
        os.environ["TESSDATA_PREFIX"] = str(active_tessdata)

        langs: List[str] = []
        for lang in ("vie", "eng"):
            if (active_tessdata / f"{lang}.traineddata").exists():
                langs.append(lang)
        self.available_languages = langs
        if "vie" in langs and "eng" in langs:
            self.lang_config = "vie+eng"
        elif "vie" in langs:
            self.lang_config = "vie"
        else:
            self.lang_config = "eng"

    @property
    def is_ready(self) -> bool:
        if not self.tesseract_cmd:
            self._init_tesseract()
        return bool(self.tesseract_cmd and Path(self.tesseract_cmd).exists() and self.available_languages)

    @staticmethod
    def preprocess_cover_image(img: Image.Image) -> List[Image.Image]:
        """
        Tạo 2 biến thể tiền xử lý ảnh bìa cho Tesseract:
        1. Bản Grayscale + Auto-Contrast + Sharpen (tối ưu cho bìa nền sáng/trung tính).
        2. Bản Inverted Grayscale + Auto-Contrast (tối ưu cho bìa nền tối, chữ trắng/vàng sáng).
        """
        w, h = img.size
        # Phóng đại nếu ảnh bìa quá nhỏ (< 900px chiều cao) và thu nhỏ nếu quá lớn (> 1800px)
        target_max = 1400
        scale = 1.0
        if max(w, h) < 900:
            scale = 900.0 / float(max(1, max(w, h)))
        elif max(w, h) > target_max:
            scale = float(target_max) / float(max(w, h))

        if abs(scale - 1.0) > 0.05:
            new_size = (max(1, int(w * scale)), max(1, int(h * scale)))
            work = img.resize(new_size, Image.Resampling.BICUBIC)
        else:
            work = img.copy()

        gray = ImageOps.grayscale(work)
        contrasted = ImageOps.autocontrast(gray, cutoff=2)
        sharpened = contrasted.filter(ImageFilter.SHARPEN)

        inverted = ImageOps.invert(contrasted)
        inverted_sharp = inverted.filter(ImageFilter.SHARPEN)
        return [sharpened, inverted_sharp]

    def _run_tesseract_variant(self, pil_variant: Image.Image) -> Dict[str, object]:
        import pytesseract

        custom_config = "--oem 1 --psm 6"
        data = pytesseract.image_to_data(
            pil_variant,
            lang=self.lang_config,
            config=custom_config,
            output_type=pytesseract.Output.DICT,
        )

        words: List[str] = []
        confidences: List[float] = []
        lines_map: Dict[tuple, List[str]] = {}

        n_boxes = len(data.get("text", []))
        for i in range(n_boxes):
            raw_word = str(data["text"][i] or "").strip()
            if not raw_word:
                continue
            try:
                conf = float(data["conf"][i])
            except (ValueError, TypeError):
                conf = -1.0
            if conf < 0:
                continue

            words.append(raw_word)
            if len(normalize_vi(raw_word)) >= 2:
                confidences.append(conf)

            line_key = (
                int(data.get("block_num", [0] * n_boxes)[i]),
                int(data.get("par_num", [0] * n_boxes)[i]),
                int(data.get("line_num", [0] * n_boxes)[i]),
            )
            lines_map.setdefault(line_key, []).append(raw_word)

        lines = [" ".join(tokens).strip() for tokens in lines_map.values() if tokens]
        full_text = "\n".join(lines).strip()
        valid_tokens = tokenize_vi(full_text, min_len=2)
        non_space = re.sub(r"\s+", "", full_text)
        alnum_chars = sum(1 for ch in non_space if ch.isalnum())
        alnum_ratio = (float(alnum_chars) / float(len(non_space))) if non_space else 0.0
        mean_conf = float(sum(confidences) / len(confidences)) if confidences else 0.0

        # Điểm chất lượng nội tại của biến thể để chọn giữa bản thường và bản đảo màu
        quality_score = mean_conf * min(1.0, len(valid_tokens) / 3.0) * alnum_ratio
        return {
            "text": full_text,
            "normalized_text": normalize_vi(full_text),
            "lines": lines,
            "valid_tokens": valid_tokens,
            "valid_word_count": len(valid_tokens),
            "mean_confidence": round(mean_conf, 2),
            "alnum_ratio": round(alnum_ratio, 4),
            "quality_score": round(quality_score, 4),
        }

    def extract_from_bytes(self, data: bytes) -> Dict[str, object]:
        t0 = time.perf_counter()
        if not self.is_ready:
            raise OcrEngineUnavailableError("Tesseract OCR chưa sẵn sàng trên hệ thống.")

        img = ClipImageEncoder.load_pil_image(data)
        variants = self.preprocess_cover_image(img)

        best_res: Optional[Dict[str, object]] = None
        all_lines: List[str] = []
        all_texts: List[str] = []

        for idx, var_img in enumerate(variants):
            res = self._run_tesseract_variant(var_img)
            if res["text"]:
                all_texts.append(str(res["text"]))
                for ln in res["lines"]:
                    if ln not in all_lines:
                        all_lines.append(ln)
            if best_res is None or float(res["quality_score"]) > float(best_res["quality_score"]):
                best_res = res
            # Nếu biến thể đầu tiên đã rất rõ chữ (mean_conf >= 65 và >= 3 từ hợp lệ), không cần chạy biến thể 2
            if idx == 0 and float(res["mean_confidence"]) >= 65.0 and int(res["valid_word_count"]) >= 3:
                break

        assert best_res is not None
        combined_text = "\n".join(all_texts).strip() or str(best_res["text"])
        isbns = extract_valid_isbns(combined_text)
        elapsed_ms = round((time.perf_counter() - t0) * 1000.0, 2)

        return {
            "engine": "tesseract",
            "lang": self.lang_config,
            "text": best_res["text"],
            "normalized_text": best_res["normalized_text"],
            "lines": all_lines or best_res["lines"],
            "valid_tokens": best_res["valid_tokens"],
            "valid_word_count": best_res["valid_word_count"],
            "mean_confidence": best_res["mean_confidence"],
            "alnum_ratio": best_res["alnum_ratio"],
            "isbns": isbns,
            "elapsed_ms": elapsed_ms,
        }

    def match_catalog_candidates(
        self,
        ocr_result: Dict[str, object],
        candidates: List[Dict[str, object]],
        top_k: int = 10,
    ) -> Dict[str, object]:
        ocr_text = str(ocr_result.get("text") or "")
        ocr_lines = list(ocr_result.get("lines") or [])
        ocr_isbns = list(ocr_result.get("isbns") or [])

        scored: List[Dict[str, object]] = []
        for cand in candidates:
            scored.append(score_candidate_ocr(ocr_text, ocr_lines, ocr_isbns, cand))

        scored.sort(key=lambda x: (bool(x["isbn_matched"]), float(x["ocr_score"]), float(x["title_score"])), reverse=True)
        max_ocr_score = float(scored[0]["ocr_score"]) if scored else 0.0

        reliability = evaluate_ocr_reliability(
            ocr_text=ocr_text,
            mean_confidence=float(ocr_result.get("mean_confidence") or 0.0),
            valid_word_count=int(ocr_result.get("valid_word_count") or 0),
            alnum_ratio=float(ocr_result.get("alnum_ratio") or 0.0),
            ocr_isbns=ocr_isbns,
            max_candidate_ocr_score=max_ocr_score,
        )

        limit = max(1, min(50, int(top_k)))
        return {
            "ocr": ocr_result,
            "reliability": reliability,
            "matches": scored[:limit],
        }

    def info(self) -> Dict[str, object]:
        return {
            "ready": self.is_ready,
            "engine": "tesseract",
            "tesseract_cmd": self.tesseract_cmd,
            "languages": self.available_languages,
            "lang_config": self.lang_config,
        }


_OCR_INSTANCE: Optional[BookCoverOcrEngine] = None
_OCR_LOCK = threading.Lock()


def get_ocr_engine() -> BookCoverOcrEngine:
    global _OCR_INSTANCE
    if _OCR_INSTANCE is None:
        with _OCR_LOCK:
            if _OCR_INSTANCE is None:
                _OCR_INSTANCE = BookCoverOcrEngine()
    return _OCR_INSTANCE
