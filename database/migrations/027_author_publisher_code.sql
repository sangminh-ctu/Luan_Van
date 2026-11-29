-- 027_author_publisher_code.sql
-- Bổ sung mã chữ (author_code, publisher_code), chuẩn hóa ràng buộc UNIQUE và ON DELETE RESTRICT

BEGIN;

-- 1. Thêm cột author_code và publisher_code
ALTER TABLE author ADD COLUMN IF NOT EXISTS author_code VARCHAR(20);
ALTER TABLE publisher ADD COLUMN IF NOT EXISTS publisher_code VARCHAR(20);

-- 2. Tự động gán mã mặc định cho dữ liệu hiện có chưa có mã
WITH numbered_authors AS (
    SELECT author_id, 'TG' || LPAD(ROW_NUMBER() OVER (ORDER BY author_id)::text, 2, '0') AS gen_code
    FROM author
    WHERE author_code IS NULL OR btrim(author_code) = ''
)
UPDATE author a
SET author_code = na.gen_code
FROM numbered_authors na
WHERE a.author_id = na.author_id;

WITH numbered_publishers AS (
    SELECT publisher_id, 'NXB' || LPAD(ROW_NUMBER() OVER (ORDER BY publisher_id)::text, 2, '0') AS gen_code
    FROM publisher
    WHERE publisher_code IS NULL OR btrim(publisher_code) = ''
)
UPDATE publisher p
SET publisher_code = np.gen_code
FROM numbered_publishers np
WHERE p.publisher_id = np.publisher_id;

-- 3. Tạo Unique Index cho mã chữ và tên chuẩn hóa
CREATE UNIQUE INDEX IF NOT EXISTS uq_author_code ON author (upper(author_code));
CREATE UNIQUE INDEX IF NOT EXISTS uq_publisher_code ON publisher (upper(publisher_code));

CREATE UNIQUE INDEX IF NOT EXISTS uq_author_name_norm
    ON author (lower(btrim(regexp_replace(author_name, '\s+', ' ', 'g'))));

CREATE UNIQUE INDEX IF NOT EXISTS uq_publisher_name_norm
    ON publisher (lower(btrim(regexp_replace(publisher_name, '\s+', ' ', 'g'))));

-- 4. Chuẩn hóa khóa ngoại sang ON DELETE RESTRICT để chặn xóa khi đang có sách liên kết
ALTER TABLE book DROP CONSTRAINT IF EXISTS book_publisher_id_fkey;
ALTER TABLE book
    ADD CONSTRAINT book_publisher_id_fkey
    FOREIGN KEY (publisher_id) REFERENCES publisher(publisher_id)
    ON UPDATE CASCADE ON DELETE RESTRICT;

ALTER TABLE book_author DROP CONSTRAINT IF EXISTS book_author_author_id_fkey;
ALTER TABLE book_author
    ADD CONSTRAINT book_author_author_id_fkey
    FOREIGN KEY (author_id) REFERENCES author(author_id)
    ON UPDATE CASCADE ON DELETE RESTRICT;

COMMIT;
