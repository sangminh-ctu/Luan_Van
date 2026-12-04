-- Migration 028: Remove unused legacy tables and columns
-- - Drop search_log (unused, 0 rows, no runtime references)
-- - Drop review_notification (superseded by customer_notification in migration 019)
-- - Drop users.reward_points_balance (no reward points feature implemented; always 0)
-- - Drop orders.points_discount (hardcoded to 0 in order.service.js)
-- - Drop shipment.estimated_delivery (always NULL, no UI input/display)

BEGIN;

DROP TABLE IF EXISTS public.search_log CASCADE;
DROP TABLE IF EXISTS public.review_notification CASCADE;

ALTER TABLE public.users DROP COLUMN IF EXISTS reward_points_balance;
ALTER TABLE public.orders DROP COLUMN IF EXISTS points_discount;
ALTER TABLE public.shipment DROP COLUMN IF EXISTS estimated_delivery;

COMMIT;
