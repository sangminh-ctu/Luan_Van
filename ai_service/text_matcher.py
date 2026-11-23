import re
import unicodedata
from difflib import SequenceMatcher
from typing import Dict, List, Optional, Set, Tuple

VIETNAMESE_STOP_WORDS = {
    "xuat", "nxb", "sach", "cuon", "quyen", "tap", "tai",
    "lan", "thu", "bia", "mem", "cung", "phien", "dac", "biet",
}


def normalize_vi(text: str) -> str:
    """
    Chuẩn hóa chuỗi tiếng Việt: chữ thường, bỏ dấu thanh & dấu phụ, thay 'đ' -> 'd',
    chỉ giữ chữ cái a-z và chữ số 0-9.
    """
    if not text:
        return ""
    lowered = str(text).lower().replace("đ", "d")
    decomposed = unicodedata.normalize("NFD", lowered)
    stripped = "".join(ch for ch in decomposed if unicodedata.category(ch) != "Mn")
    cleaned = re.sub(r"[^a-z0-9]+", " ", stripped)
    return re.sub(r"\s+", " ", cleaned).strip()


def normalize_tone_vi(text: str) -> str:
    """
    Chuẩn hóa chuỗi giữ nguyên dấu tiếng Việt (NFC), chỉ loại bỏ ký tự đặc biệt.
    """
    if not text:
        return ""
    nfc = unicodedata.normalize("NFC", str(text).lower())
    cleaned = re.sub(r"[^\w\s]+", " ", nfc, flags=re.UNICODE)
    return re.sub(r"\s+", " ", cleaned).strip()


def base_book_title(title: str) -> str:
    """
    Loại bỏ phần hậu tố phiên bản trong ngoặc đơn/ngoặc vuông, ví dụ:
    'Nhà Giả Kim (Bản Đặc Biệt Bìa Cứng)' -> 'Nhà Giả Kim'
    """
    if not title:
        return ""
    cleaned = re.sub(r"\s*\([^)]*\)\s*", " ", str(title))
    cleaned = re.sub(r"\s*\[[^\]]*\]\s*", " ", cleaned)
    return re.sub(r"\s+", " ", cleaned).strip()


def tokenize_vi(text: str, min_len: int = 2) -> List[str]:
    norm = normalize_vi(text)
    if not norm:
        return []
    return [w for w in norm.split(" ") if len(w) >= min_len]


def is_valid_isbn10(code: str) -> bool:
    clean = re.sub(r"[\s-]+", "", str(code or "")).upper()
    if not re.fullmatch(r"\d{9}[\dX]", clean):
        return False
    total = 0
    for i, ch in enumerate(clean):
        val = 10 if ch == "X" else int(ch)
        total += (10 - i) * val
    return total % 11 == 0


def is_valid_isbn13(code: str) -> bool:
    clean = re.sub(r"[\s-]+", "", str(code or ""))
    if not re.fullmatch(r"97[89]\d{10}", clean):
        return False
    total = 0
    for i, ch in enumerate(clean):
        weight = 1 if i % 2 == 0 else 3
        total += weight * int(ch)
    return total % 10 == 0


def normalize_valid_isbn(code: str) -> Optional[str]:
    clean = re.sub(r"[\s-]+", "", str(code or "")).upper()
    if is_valid_isbn13(clean) or is_valid_isbn10(clean):
        return clean
    return None


def extract_valid_isbns(text: str) -> List[str]:
    """
    Quét văn bản OCR để trích xuất tất cả mã ISBN-10 / ISBN-13 vượt qua kiểm tra checksum.
    Chuỗi số ngẫu nhiên hoặc số điện thoại/giá tiền không đạt checksum sẽ bị loại bỏ.
    """
    if not text:
        return []
    # Cho phép dấu gạch ngang hoặc khoảng trắng giữa các nhóm số ISBN
    candidates = re.findall(r"(?:97[89][\d\s-]{10,16}|\b\d[\d\s-]{8,13}[\dXx]\b)", str(text))
    valid: List[str] = []
    seen: Set[str] = set()
    for raw in candidates:
        norm = normalize_valid_isbn(raw)
        if norm and norm not in seen:
            seen.add(norm)
            valid.append(norm)
    return valid


def _best_window_fuzzy_ratio(ocr_tokens: List[str], target_tokens: List[str]) -> Tuple[float, int]:
    """
    Tìm cửa sổ từ liên tiếp trong văn bản OCR khớp gần nhất với chuỗi tiêu đề sách (target_tokens).
    Trả về (fuzzy_ratio [0,1], matched_window_word_count).
    """
    if not ocr_tokens or not target_tokens:
        return 0.0, 0
    target_str = " ".join(target_tokens)
    m = len(target_tokens)
    best_ratio = 0.0
    best_len = m

    min_w = max(1, m - 1)
    max_w = min(len(ocr_tokens), m + 2)
    if len(ocr_tokens) < min_w:
        ratio = SequenceMatcher(None, " ".join(ocr_tokens), target_str).ratio()
        return float(ratio), len(ocr_tokens)

    for w in range(min_w, max_w + 1):
        for start in range(0, len(ocr_tokens) - w + 1):
            window_tokens = ocr_tokens[start:start + w]
            window_str = " ".join(window_tokens)
            ratio = SequenceMatcher(None, window_str, target_str).ratio()
            if ratio > best_ratio:
                best_ratio = ratio
                best_len = w
    return float(best_ratio), best_len


def compute_title_similarity(ocr_text: str, ocr_lines: List[str], book_title: str) -> float:
    """
    Tính điểm khớp tên sách S_title in [0, 1] có hệ số phạt độ dài (Length Penalty)
    để tránh trường hợp một tên sách ngắn ("Nhà Giả") khớp nhầm với điểm tuyệt đối vào
    văn bản OCR của cuốn sách dài ("Nhà Giả Kim").
    """
    base_title = base_book_title(book_title) or book_title
    title_tokens = tokenize_vi(base_title, min_len=1)
    if not title_tokens:
        return 0.0

    ocr_tokens = tokenize_vi(ocr_text, min_len=1)
    if not ocr_tokens:
        return 0.0

    # Chuẩn bị danh sách dòng OCR đã chuẩn hóa để xác định độ dài dòng khớp tốt nhất
    line_token_lists = [tokenize_vi(line, min_len=1) for line in (ocr_lines or [ocr_text])]
    line_token_lists = [lt for lt in line_token_lists if lt]
    if not line_token_lists:
        line_token_lists = [ocr_tokens]

    title_set = set(title_tokens)
    best_line_score = 0.0

    for line_tokens in line_token_lists:
        line_set = set(line_tokens)
        overlap_count = len(title_set.intersection(line_set))
        recall = overlap_count / float(len(title_set))

        # Hệ số phạt độ dài: nếu dòng OCR có nhiều từ nội dung hơn tiêu đề ứng viên (ví dụ OCR đọc được
        # "nha gia kim" 3 từ, nhưng ứng viên chỉ là "nha gia" 2 từ), tỷ lệ 2/3 sẽ phạt ứng viên ngắn hơn.
        content_line_tokens = [w for w in line_tokens if w not in VIETNAMESE_STOP_WORDS] or line_tokens
        content_title_tokens = [w for w in title_tokens if w not in VIETNAMESE_STOP_WORDS] or title_tokens
        length_ratio = min(
            1.0,
            float(len(content_title_tokens)) / float(max(len(content_title_tokens), len(content_line_tokens))),
        )
        token_score = recall * (0.65 + 0.35 * length_ratio)

        fuzzy_ratio, _ = _best_window_fuzzy_ratio(line_tokens, title_tokens)
        fuzzy_score = (0.85 * fuzzy_ratio * (0.7 + 0.3 * length_ratio)) if fuzzy_ratio >= 0.55 else 0.0

        line_score = max(token_score, fuzzy_score)
        if line_score > best_line_score:
            best_line_score = line_score

    # Kết hợp thêm kiểm tra toàn văn bản (phòng trường hợp tiêu đề sách trên bìa bị ngắt xuống 2 dòng)
    all_set = set(ocr_tokens)
    global_recall = len(title_set.intersection(all_set)) / float(len(title_set))
    content_all = [w for w in ocr_tokens if w not in VIETNAMESE_STOP_WORDS] or ocr_tokens
    content_title_all = [w for w in title_tokens if w not in VIETNAMESE_STOP_WORDS] or title_tokens
    global_len_ratio = min(
        1.0,
        float(len(content_title_all)) / float(max(len(content_title_all), len(content_all))),
    )
    global_token_score = global_recall * (0.65 + 0.35 * global_len_ratio)
    global_fuzzy_ratio, _ = _best_window_fuzzy_ratio(ocr_tokens, title_tokens)
    global_fuzzy_score = (0.85 * global_fuzzy_ratio * (0.75 + 0.25 * global_len_ratio)) if global_fuzzy_ratio >= 0.55 else 0.0

    score = max(best_line_score, global_token_score, global_fuzzy_score)
    return round(float(min(1.0, max(0.0, score))), 6)


def compute_author_similarity(ocr_text: str, authors: str) -> float:
    """
    Tính điểm khớp tên tác giả S_author in [0, 1].
    Hỗ trợ sách có nhiều tác giả (ngăn cách bởi dấu phẩy).
    """
    if not authors or not ocr_text:
        return 0.0
    ocr_tokens = tokenize_vi(ocr_text, min_len=1)
    if not ocr_tokens:
        return 0.0
    ocr_set = set(ocr_tokens)

    author_parts = [p.strip() for p in re.split(r"[,;/]+", str(authors)) if p.strip()]
    best = 0.0
    for part in author_parts:
        a_tokens = tokenize_vi(part, min_len=2)
        if not a_tokens:
            continue
        overlap = len(set(a_tokens).intersection(ocr_set)) / float(len(set(a_tokens)))
        fuzzy, _ = _best_window_fuzzy_ratio(ocr_tokens, a_tokens)
        fuzzy_score = (0.85 * fuzzy) if fuzzy >= 0.6 else 0.0
        score = max(overlap, fuzzy_score)
        if score > best:
            best = score
    return round(float(min(1.0, max(0.0, best))), 6)


def score_candidate_ocr(
    ocr_text: str,
    ocr_lines: List[str],
    ocr_isbns: List[str],
    candidate: Dict[str, object],
) -> Dict[str, object]:
    """
    Tính điểm S_OCR chuẩn hóa trong [0, 1] cho một cuốn sách ứng viên:
    - Nếu khớp chính xác mã ISBN hợp lệ (đã qua checksum): S_OCR = 1.0, isbn_matched = True.
    - Ngược lại:
      + Nếu ứng viên có thông tin tác giả: S_OCR = 0.85 * S_title + 0.15 * S_author
      + Nếu ứng viên không có thông tin tác giả: S_OCR = S_title
    """
    cand_isbn = normalize_valid_isbn(str(candidate.get("isbn") or ""))
    isbn_matched = Boolean = bool(cand_isbn and cand_isbn in (ocr_isbns or []))
    title = str(candidate.get("title") or "")
    authors = str(candidate.get("authors") or "")

    title_score = compute_title_similarity(ocr_text, ocr_lines, title)
    author_score = compute_author_similarity(ocr_text, authors)

    if isbn_matched:
        ocr_score = 1.0
    elif authors.strip():
        weighted = 0.85 * title_score + 0.15 * author_score
        # Nếu chữ tên sách cách điệu mà OCR đọc rất rõ tên tác giả (author_score >= 0.75),
        # cho phép điểm OCR đạt mức tương ứng với độ khớp tác giả (hệ số 0.65)
        author_fallback = (0.65 * author_score) if author_score >= 0.75 else 0.0
        ocr_score = min(1.0, max(weighted, author_fallback))
    else:
        ocr_score = title_score

    return {
        "book_id": int(candidate["book_id"]),
        "title": title,
        "authors": authors,
        "isbn": cand_isbn,
        "isbn_matched": isbn_matched,
        "title_score": round(float(title_score), 6),
        "author_score": round(float(author_score), 6),
        "ocr_score": round(float(ocr_score), 6),
    }


def evaluate_ocr_reliability(
    ocr_text: str,
    mean_confidence: float,
    valid_word_count: int,
    alnum_ratio: float,
    ocr_isbns: List[str],
    max_candidate_ocr_score: float = 0.0,
    min_confidence: float = 40.0,
    min_words: int = 2,
    min_alnum_ratio: float = 0.55,
    min_match_score: float = 0.35,
) -> Dict[str, object]:
    """
    Kiểm tra đa điều kiện để xác định kết quả OCR có đáng tin cậy (OCR_Reliable) hay không:
    1. Nếu trích xuất được mã ISBN hợp lệ (đã qua checksum) và khớp: tin cậy ngay.
    2. Ngược lại phải thỏa mãn đồng thời:
       - Độ tin cậy trung bình của Tesseract >= min_confidence (mặc định 40/100).
       - Số từ hợp lệ >= min_words (mặc định 2 từ) và tỷ lệ chữ-số >= min_alnum_ratio (loại bỏ ký tự rác).
       - Điểm khớp văn bản cao nhất với ứng viên >= min_match_score (mặc định 0.35).
    """
    has_valid_isbn = len(ocr_isbns or []) > 0
    conf_ok = float(mean_confidence) >= min_confidence
    text_quality_ok = int(valid_word_count) >= min_words and float(alnum_ratio) >= min_alnum_ratio
    match_ok = float(max_candidate_ocr_score) >= min_match_score

    reliable = bool((has_valid_isbn and max_candidate_ocr_score >= 0.99) or (conf_ok and text_quality_ok and match_ok))
    reasons: List[str] = []
    if not conf_ok:
        reasons.append("low_ocr_confidence")
    if not text_quality_ok:
        reasons.append("insufficient_valid_text")
    if not match_ok:
        reasons.append("low_catalog_text_match")

    return {
        "reliable": reliable,
        "has_valid_isbn": has_valid_isbn,
        "confidence_ok": conf_ok,
        "text_quality_ok": text_quality_ok,
        "catalog_match_ok": match_ok,
        "max_candidate_ocr_score": round(float(max_candidate_ocr_score), 6),
        "reasons": [] if reliable else reasons,
    }
