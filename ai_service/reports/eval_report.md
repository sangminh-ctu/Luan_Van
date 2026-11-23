# Báo cáo Thực nghiệm Nhận diện Bìa Sách MiSa (TN1, TN2, TN3)

- **Quy mô danh mục**: 32 đầu sách
- **Tập Validation (chọn tham số)**: 86 ảnh (80 trong kho, 6 ngoài kho)
- **Tập Test độc lập (báo cáo kết quả)**: 54 ảnh (48 trong kho, 6 ngoài kho)
- **Tham số tối ưu cố định từ Validation**: `alpha = 0.4`, `tau_clip = 0.6`, `tau_ocr = 0.55`, `tau_hybrid = 0.5`, `tau_clip_fallback = 0.6`
- **Mức RAM tiến trình sau đánh giá**: `611.02 MB`

## 1. Bảng So sánh Tổng thể 3 Phương pháp trên Tập Test

| Thí nghiệm | Phương pháp | Top-1 (%) | Top-5 (%) | FAR (%) | FRR (%) | Mean (ms) | p95 (ms) |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **TN1** | CLIP pretrained (ViT-B/32) | 95.83 | 97.92 | 16.67 | 2.08 | 321.91 | 738.58 |
| **TN2** | Tesseract OCR (vie+eng) | 89.58 | 89.58 | 0.0 | 10.42 | 1594.13 | 3353.6 |
| **TN3** | CLIP + OCR (Adaptive Fusion) | 100.0 | 100.0 | 0.0 | 0.0 | 1916.04 | 3572.98 |

## 2. Độ chính xác Top-1 (%) theo Từng Điều kiện Ảnh trên Tập Test

| Thí nghiệm | Điều kiện ảnh | Số mẫu | Top-1 (%) | Top-5 (%) | FRR (%) |
| :--- | :--- | :---: | :---: | :---: | :---: |
| **TN1** | `blurred` | 12 | 100.0 | 100.0 | 0.0 |
| **TN1** | `clean` | 12 | 100.0 | 100.0 | 0.0 |
| **TN1** | `low_light` | 12 | 100.0 | 100.0 | 0.0 |
| **TN1** | `rotated` | 12 | 83.33 | 91.67 | 8.33 |
| **TN2** | `blurred` | 12 | 58.33 | 58.33 | 41.67 |
| **TN2** | `clean` | 12 | 100.0 | 100.0 | 0.0 |
| **TN2** | `low_light` | 12 | 100.0 | 100.0 | 0.0 |
| **TN2** | `rotated` | 12 | 100.0 | 100.0 | 0.0 |
| **TN3** | `blurred` | 12 | 100.0 | 100.0 | 0.0 |
| **TN3** | `clean` | 12 | 100.0 | 100.0 | 0.0 |
| **TN3** | `low_light` | 12 | 100.0 | 100.0 | 0.0 |
| **TN3** | `rotated` | 12 | 100.0 | 100.0 | 0.0 |

## 3. Phân tích Các Trường hợp Nhận diện Sai trên Tập Test (Error Analysis)

### TN1 (3 lỗi)
- `sim_5_rotated` (`rotated`, `false_rejection`): Mong đợi **Không Gia Đình** (`5`) $\rightarrow$ Dự đoán **Cấu Trúc Dữ Liệu Và Giải Thuật** (`31`), `score=0.59` (`clip=0.59`, `ocr=0.0785`, `ocr_reliable=True`)
- `sim_26_rotated` (`rotated`, `misclassification`): Mong đợi **Nhà Đầu Tư Thông Minh** (`26`) $\rightarrow$ Dự đoán **Cấu Trúc Dữ Liệu Và Giải Thuật** (`31`), `score=0.6977` (`clip=0.6977`, `ocr=0.0785`, `ocr_reliable=True`)
- `neg_book_1008` (`out_of_catalog_book`, `false_acceptance`): Mong đợi **Lược Sử Loài Người** (`None`) $\rightarrow$ Dự đoán **Mắt Biếc** (`2`), `score=0.6578` (`clip=0.6578`, `ocr=0.0`, `ocr_reliable=True`)

### TN2 (5 lỗi)
- `sim_5_blurred` (`blurred`, `false_rejection`): Mong đợi **Không Gia Đình** (`5`) $\rightarrow$ Dự đoán **Không Gia Đình** (`5`), `score=0.0` (`clip=0.913`, `ocr=0.0`, `ocr_reliable=False`)
- `sim_16_blurred` (`blurred`, `false_rejection`): Mong đợi **Dấu Chân Trên Cát** (`16`) $\rightarrow$ Dự đoán **Dấu Chân Trên Cát** (`16`), `score=0.5065` (`clip=0.8376`, `ocr=0.5065`, `ocr_reliable=True`)
- `sim_20_blurred` (`blurred`, `false_rejection`): Mong đợi **Số Đỏ** (`20`) $\rightarrow$ Dự đoán **Số Đỏ** (`20`), `score=0.0` (`clip=0.8952`, `ocr=0.0`, `ocr_reliable=False`)
- `sim_25_blurred` (`blurred`, `false_rejection`): Mong đợi **Cha Giàu Cha Nghèo** (`25`) $\rightarrow$ Dự đoán **Cha Giàu Cha Nghèo** (`25`), `score=0.0` (`clip=0.8766`, `ocr=0.0`, `ocr_reliable=False`)
- `sim_30_blurred` (`blurred`, `false_rejection`): Mong đợi **Lập Trình Python Cơ Bản** (`30`) $\rightarrow$ Dự đoán **Lập Trình Python Cơ Bản** (`30`), `score=0.0` (`clip=0.844`, `ocr=0.0`, `ocr_reliable=False`)

### TN3 (0 lỗi)
- Không có lỗi nào trên tập Test.
