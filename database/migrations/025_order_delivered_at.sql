-- Migration 025: Thêm mốc thời gian giao hàng thành công (delivered_at) để ghi nhận doanh thu thực thu theo ngày giao

ALTER TABLE public.orders
    ADD COLUMN IF NOT EXISTS delivered_at TIMESTAMPTZ;

-- Backfill cho các đơn đã giao thành công trước đó
UPDATE public.orders
SET delivered_at = order_date
WHERE order_status = 'delivered'
  AND delivered_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_orders_delivered_at
    ON public.orders (delivered_at)
    WHERE order_status = 'delivered' AND payment_status = 'paid';
