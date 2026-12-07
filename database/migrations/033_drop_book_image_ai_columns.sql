-- Bỏ các cột phục vụ AI nhận diện ảnh khỏi bảng book_image
ALTER TABLE public.book_image
    DROP CONSTRAINT IF EXISTS book_image_embedding_status_check,
    DROP COLUMN IF EXISTS embedding_vector,
    DROP COLUMN IF EXISTS model_version,
    DROP COLUMN IF EXISTS image_hash,
    DROP COLUMN IF EXISTS embedding_status;
