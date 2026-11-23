ALTER TABLE category
    ADD COLUMN IF NOT EXISTS image_url VARCHAR(500),
    ADD COLUMN IF NOT EXISTS show_on_home BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS home_sort_order INTEGER NOT NULL DEFAULT 0;

WITH ranked_roots AS (
    SELECT category_id, ROW_NUMBER() OVER (ORDER BY category_name ASC, category_id ASC) AS rn
    FROM category
    WHERE parent_category_id IS NULL
)
UPDATE category c
SET show_on_home = TRUE,
    home_sort_order = r.rn
FROM ranked_roots r
WHERE c.category_id = r.category_id
  AND NOT EXISTS (
      SELECT 1 FROM category WHERE show_on_home = TRUE
  );
