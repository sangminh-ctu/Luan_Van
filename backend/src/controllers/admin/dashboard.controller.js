const { QueryTypes } = require('sequelize');
const { sequelize } = require('../../config/database');

const VALID_RANGES = ['7d', '30d', 'month', 'year'];
const TZ = 'Asia/Ho_Chi_Minh';

function calcGrowth(current, previous) {
    const cur = Number(current || 0);
    const prev = Number(previous || 0);
    if (prev === 0) {
        return cur === 0 ? 0 : 100;
    }
    return Math.round(((cur - prev) / prev) * 1000) / 10;
}

function getRangeSqlConfig(range) {
    switch (range) {
        case '30d':
            return {
                granularity: 'day',
                curStart: `date_trunc('day', CURRENT_TIMESTAMP AT TIME ZONE '${TZ}') - interval '29 days'`,
                curEnd: `date_trunc('day', CURRENT_TIMESTAMP AT TIME ZONE '${TZ}') + interval '1 day'`,
                prevStart: `date_trunc('day', CURRENT_TIMESTAMP AT TIME ZONE '${TZ}') - interval '59 days'`,
                prevEnd: `date_trunc('day', CURRENT_TIMESTAMP AT TIME ZONE '${TZ}') - interval '29 days'`,
                seriesStart: `date_trunc('day', CURRENT_TIMESTAMP AT TIME ZONE '${TZ}') - interval '29 days'`,
                seriesEnd: `date_trunc('day', CURRENT_TIMESTAMP AT TIME ZONE '${TZ}')`
            };
        case 'month':
            return {
                granularity: 'day',
                curStart: `date_trunc('month', CURRENT_TIMESTAMP AT TIME ZONE '${TZ}')`,
                curEnd: `date_trunc('day', CURRENT_TIMESTAMP AT TIME ZONE '${TZ}') + interval '1 day'`,
                prevStart: `date_trunc('month', CURRENT_TIMESTAMP AT TIME ZONE '${TZ}') - interval '1 month'`,
                prevEnd: `date_trunc('month', CURRENT_TIMESTAMP AT TIME ZONE '${TZ}')`,
                seriesStart: `date_trunc('month', CURRENT_TIMESTAMP AT TIME ZONE '${TZ}')`,
                seriesEnd: `date_trunc('day', CURRENT_TIMESTAMP AT TIME ZONE '${TZ}')`
            };
        case 'year':
            return {
                granularity: 'month',
                curStart: `date_trunc('year', CURRENT_TIMESTAMP AT TIME ZONE '${TZ}')`,
                curEnd: `date_trunc('year', CURRENT_TIMESTAMP AT TIME ZONE '${TZ}') + interval '1 year'`,
                prevStart: `date_trunc('year', CURRENT_TIMESTAMP AT TIME ZONE '${TZ}') - interval '1 year'`,
                prevEnd: `date_trunc('year', CURRENT_TIMESTAMP AT TIME ZONE '${TZ}')`,
                seriesStart: `date_trunc('year', CURRENT_TIMESTAMP AT TIME ZONE '${TZ}')`,
                seriesEnd: `date_trunc('year', CURRENT_TIMESTAMP AT TIME ZONE '${TZ}') + interval '11 months'`
            };
        case '7d':
        default:
            return {
                granularity: 'day',
                curStart: `date_trunc('day', CURRENT_TIMESTAMP AT TIME ZONE '${TZ}') - interval '6 days'`,
                curEnd: `date_trunc('day', CURRENT_TIMESTAMP AT TIME ZONE '${TZ}') + interval '1 day'`,
                prevStart: `date_trunc('day', CURRENT_TIMESTAMP AT TIME ZONE '${TZ}') - interval '13 days'`,
                prevEnd: `date_trunc('day', CURRENT_TIMESTAMP AT TIME ZONE '${TZ}') - interval '6 days'`,
                seriesStart: `date_trunc('day', CURRENT_TIMESTAMP AT TIME ZONE '${TZ}') - interval '6 days'`,
                seriesEnd: `date_trunc('day', CURRENT_TIMESTAMP AT TIME ZONE '${TZ}')`
            };
    }
}

exports.getOverview = async (req, res) => {
    const rawRange = typeof req.query.range === 'string' ? req.query.range.trim() : '7d';
    const range = VALID_RANGES.includes(rawRange) ? rawRange : '7d';
    const cfg = getRangeSqlConfig(range);

    const bucketStep = cfg.granularity === 'month' ? '1 month' : '1 day';
    const truncUnit = cfg.granularity === 'month' ? 'month' : 'day';
    const labelFormat = cfg.granularity === 'month' ? '"Th"MM' : 'DD/MM';
    const revDateExpr = `(COALESCE(delivered_at, order_date) AT TIME ZONE '${TZ}')`;
    const impDateExpr = `(COALESCE(approved_at, created_date) AT TIME ZONE '${TZ}')`;

    const [
        [orderKpi],
        [importKpi],
        [inventoryKpi],
        [userKpi],
        revenueSeries,
        statusRows,
        recentOrders,
        topBooks,
        lowStockBooks,
        recentImports
    ] = await Promise.all([
        sequelize.query(
            `SELECT
                COALESCE(SUM(CASE
                    WHEN ${revDateExpr} >= ${cfg.curStart}
                     AND ${revDateExpr} < ${cfg.curEnd}
                     AND order_status = 'delivered' AND payment_status = 'paid'
                    THEN total_amount ELSE 0 END), 0)::numeric AS cur_revenue,
                COALESCE(SUM(CASE
                    WHEN ${revDateExpr} >= ${cfg.prevStart}
                     AND ${revDateExpr} < ${cfg.prevEnd}
                     AND order_status = 'delivered' AND payment_status = 'paid'
                    THEN total_amount ELSE 0 END), 0)::numeric AS prev_revenue,
                COUNT(*) FILTER (
                    WHERE (order_date AT TIME ZONE '${TZ}') >= ${cfg.curStart}
                      AND (order_date AT TIME ZONE '${TZ}') < ${cfg.curEnd}
                )::int AS cur_orders,
                COUNT(*) FILTER (
                    WHERE (order_date AT TIME ZONE '${TZ}') >= ${cfg.prevStart}
                      AND (order_date AT TIME ZONE '${TZ}') < ${cfg.prevEnd}
                )::int AS prev_orders,
                COUNT(*) FILTER (WHERE order_status = 'processing')::int AS pending_orders
             FROM orders`,
            { type: QueryTypes.SELECT }
        ),
        sequelize.query(
            `SELECT
                COALESCE(SUM(CASE
                    WHEN ${impDateExpr} >= ${cfg.curStart}
                     AND ${impDateExpr} < ${cfg.curEnd}
                     AND type = 'import' AND status = 'completed'
                    THEN total_cost ELSE 0 END), 0)::numeric AS cur_import_cost,
                COALESCE(SUM(CASE
                    WHEN ${impDateExpr} >= ${cfg.prevStart}
                     AND ${impDateExpr} < ${cfg.prevEnd}
                     AND type = 'import' AND status = 'completed'
                    THEN total_cost ELSE 0 END), 0)::numeric AS prev_import_cost,
                COUNT(*) FILTER (
                    WHERE ${impDateExpr} >= ${cfg.curStart}
                      AND ${impDateExpr} < ${cfg.curEnd}
                      AND type = 'import' AND status = 'completed'
                )::int AS completed_imports_count
             FROM stock_receipt`,
            { type: QueryTypes.SELECT }
        ),
        sequelize.query(
            `SELECT
                (SELECT COUNT(*)::int
                 FROM book b
                 LEFT JOIN inventory i ON i.book_id = b.book_id
                 WHERE b.is_active = true AND COALESCE(i.stock_quantity, 0) > 0 AND COALESCE(i.stock_quantity, 0) <= 10) AS low_stock_count,
                (SELECT COUNT(*)::int
                 FROM book b
                 LEFT JOIN inventory i ON i.book_id = b.book_id
                 WHERE b.is_active = true AND COALESCE(i.stock_quantity, 0) = 0) AS out_of_stock_count,
                (SELECT COUNT(*)::int FROM stock_receipt WHERE status = 'pending') AS pending_receipts_count`,
            { type: QueryTypes.SELECT }
        ),
        sequelize.query(
            `SELECT
                COUNT(*) FILTER (
                    WHERE role = 'customer'
                      AND (created_at AT TIME ZONE '${TZ}') >= ${cfg.curStart}
                      AND (created_at AT TIME ZONE '${TZ}') < ${cfg.curEnd}
                )::int AS new_customers,
                COUNT(*) FILTER (WHERE role = 'customer')::int AS total_customers,
                COUNT(*) FILTER (WHERE role IN ('manager', 'warehouse_staff') AND status = 'active')::int AS active_staff
             FROM users`,
            { type: QueryTypes.SELECT }
        ),
        sequelize.query(
            `WITH buckets AS (
                SELECT generate_series(${cfg.seriesStart}, ${cfg.seriesEnd}, interval '${bucketStep}') AS bucket
             ),
             rev_agg AS (
                SELECT
                    date_trunc('${truncUnit}', ${revDateExpr}) AS bucket,
                    COALESCE(SUM(total_amount), 0)::numeric AS revenue
                FROM orders
                WHERE order_status = 'delivered'
                  AND payment_status = 'paid'
                  AND ${revDateExpr} >= ${cfg.curStart}
                  AND ${revDateExpr} < ${cfg.curEnd}
                GROUP BY 1
             ),
             imp_agg AS (
                SELECT
                    date_trunc('${truncUnit}', ${impDateExpr}) AS bucket,
                    COALESCE(SUM(total_cost), 0)::numeric AS import_cost
                FROM stock_receipt
                WHERE type = 'import'
                  AND status = 'completed'
                  AND ${impDateExpr} >= ${cfg.curStart}
                  AND ${impDateExpr} < ${cfg.curEnd}
                GROUP BY 1
             ),
             ord_agg AS (
                SELECT
                    date_trunc('${truncUnit}', order_date AT TIME ZONE '${TZ}') AS bucket,
                    COUNT(*)::int AS order_count
                FROM orders
                WHERE (order_date AT TIME ZONE '${TZ}') >= ${cfg.curStart}
                  AND (order_date AT TIME ZONE '${TZ}') < ${cfg.curEnd}
                GROUP BY 1
             )
             SELECT
                to_char(b.bucket, '${labelFormat}') AS label,
                to_char(b.bucket, 'YYYY-MM-DD') AS date_key,
                COALESCE(r.revenue, 0)::numeric AS revenue,
                COALESCE(im.import_cost, 0)::numeric AS import_cost,
                COALESCE(o.order_count, 0)::int AS order_count
             FROM buckets b
             LEFT JOIN rev_agg r ON r.bucket = b.bucket
             LEFT JOIN imp_agg im ON im.bucket = b.bucket
             LEFT JOIN ord_agg o ON o.bucket = b.bucket
             ORDER BY b.bucket ASC`,
            { type: QueryTypes.SELECT }
        ),
        sequelize.query(
            `SELECT order_status, COUNT(*)::int AS count
             FROM orders
             WHERE (order_date AT TIME ZONE '${TZ}') >= ${cfg.curStart}
               AND (order_date AT TIME ZONE '${TZ}') < ${cfg.curEnd}
             GROUP BY order_status`,
            { type: QueryTypes.SELECT }
        ),
        sequelize.query(
            `SELECT
                o.order_id,
                o.order_code,
                o.total_amount::numeric AS total_amount,
                o.order_status,
                o.payment_status,
                o.order_date,
                u.full_name AS customer_name
             FROM orders o
             LEFT JOIN users u ON u.user_id = o.user_id
             ORDER BY o.order_date DESC
             LIMIT 6`,
            { type: QueryTypes.SELECT }
        ),
        sequelize.query(
            `SELECT
                b.book_id,
                b.title,
                COALESCE(i.stock_quantity, 0)::int AS stock_quantity,
                SUM(oi.quantity)::int AS units_sold,
                SUM(oi.quantity * oi.unit_price_at_purchase)::numeric AS revenue
             FROM order_item oi
             INNER JOIN orders o ON o.order_id = oi.order_id
             INNER JOIN book b ON b.book_id = oi.book_id
             LEFT JOIN inventory i ON i.book_id = b.book_id
             WHERE o.order_status != 'cancelled'
               AND (o.order_date AT TIME ZONE '${TZ}') >= ${cfg.curStart}
               AND (o.order_date AT TIME ZONE '${TZ}') < ${cfg.curEnd}
             GROUP BY b.book_id, b.title, i.stock_quantity
             ORDER BY units_sold DESC, revenue DESC
             LIMIT 5`,
            { type: QueryTypes.SELECT }
        ),
        sequelize.query(
            `SELECT
                b.book_id,
                b.title,
                b.price::numeric AS price,
                COALESCE(i.stock_quantity, 0)::int AS stock_quantity
             FROM book b
             LEFT JOIN inventory i ON i.book_id = b.book_id
             WHERE b.is_active = true
               AND COALESCE(i.stock_quantity, 0) <= 10
             ORDER BY COALESCE(i.stock_quantity, 0) ASC, b.title ASC
             LIMIT 6`,
            { type: QueryTypes.SELECT }
        ),
        sequelize.query(
            `SELECT
                sr.receipt_id,
                sr.receipt_code,
                COALESCE(s.supplier_name, sr.supplier_name, 'Nhà cung cấp') AS supplier_name,
                sr.total_cost::numeric AS total_cost,
                COALESCE(sr.approved_at, sr.created_date) AS completed_at
             FROM stock_receipt sr
             LEFT JOIN supplier s ON s.supplier_id = sr.supplier_id
             WHERE sr.type = 'import'
               AND sr.status = 'completed'
             ORDER BY COALESCE(sr.approved_at, sr.created_date) DESC
             LIMIT 6`,
            { type: QueryTypes.SELECT }
        )
    ]);

    const statusBreakdown = {
        processing: 0,
        confirmed: 0,
        shipping: 0,
        delivered: 0,
        cancelled: 0
    };
    for (const row of statusRows) {
        if (Object.hasOwn(statusBreakdown, row.order_status)) {
            statusBreakdown[row.order_status] = Number(row.count || 0);
        }
    }

    const curRevenue = Number(orderKpi?.cur_revenue || 0);
    const curImportCost = Number(importKpi?.cur_import_cost || 0);

    return res.json({
        range,
        kpis: {
            revenue: curRevenue,
            previous_revenue: Number(orderKpi?.prev_revenue || 0),
            revenue_growth_percent: calcGrowth(curRevenue, orderKpi?.prev_revenue),
            import_cost: curImportCost,
            previous_import_cost: Number(importKpi?.prev_import_cost || 0),
            import_cost_growth_percent: calcGrowth(curImportCost, importKpi?.prev_import_cost),
            completed_imports_count: Number(importKpi?.completed_imports_count || 0),
            net_cashflow: curRevenue - curImportCost,
            orders_count: Number(orderKpi?.cur_orders || 0),
            previous_orders_count: Number(orderKpi?.prev_orders || 0),
            orders_growth_percent: calcGrowth(orderKpi?.cur_orders, orderKpi?.prev_orders),
            pending_orders_count: Number(orderKpi?.pending_orders || 0),
            low_stock_count: Number(inventoryKpi?.low_stock_count || 0),
            out_of_stock_count: Number(inventoryKpi?.out_of_stock_count || 0),
            pending_receipts_count: Number(inventoryKpi?.pending_receipts_count || 0),
            new_customers_count: Number(userKpi?.new_customers || 0),
            total_customers_count: Number(userKpi?.total_customers || 0),
            active_staff_count: req.user.role === 'admin' ? Number(userKpi?.active_staff || 0) : null
        },
        revenue_series: revenueSeries.map(row => ({
            label: row.label,
            date_key: row.date_key,
            revenue: Number(row.revenue || 0),
            import_cost: Number(row.import_cost || 0),
            order_count: Number(row.order_count || 0)
        })),
        order_status_breakdown: statusBreakdown,
        recent_orders: recentOrders.map(row => ({
            ...row,
            total_amount: Number(row.total_amount || 0)
        })),
        top_books: topBooks.map(row => ({
            ...row,
            units_sold: Number(row.units_sold || 0),
            revenue: Number(row.revenue || 0),
            stock_quantity: Number(row.stock_quantity || 0)
        })),
        low_stock_books: lowStockBooks.map(row => ({
            ...row,
            price: Number(row.price || 0),
            stock_quantity: Number(row.stock_quantity || 0)
        })),
        recent_imports: recentImports.map(row => ({
            ...row,
            total_cost: Number(row.total_cost || 0)
        }))
    });
};
