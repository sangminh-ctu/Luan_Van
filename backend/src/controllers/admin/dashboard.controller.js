const { QueryTypes } = require('sequelize');
const { sequelize } = require('../../config/database');

const VALID_RANGES = ['7d', '30d', 'month', 'year'];
const TZ = 'Asia/Ho_Chi_Minh';
const DAY_MS = 24 * 60 * 60 * 1000;
const MIN_YEAR = 2000;

function calcGrowth(current, previous) {
    const cur = Number(current || 0);
    const prev = Number(previous || 0);
    if (prev === 0) {
        return null;
    }
    return Math.round(((cur - prev) / prev) * 1000) / 10;
}

function resolveGranularity(resolved) {
    if (resolved.range === 'year' || resolved.spanDays > 92) {
        return 'month';
    }
    if (resolved.spanDays > 31) {
        return 'week';
    }
    return 'day';
}

function getTodayInVietnam() {
    const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: TZ,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
    }).formatToParts(new Date());
    const map = Object.fromEntries(parts.map(p => [p.type, Number(p.value)]));
    return {
        year: map.year,
        month: map.month,
        day: map.day,
        utcMs: Date.UTC(map.year, map.month - 1, map.day)
    };
}

function formatUtcDate(utcMs) {
    const d = new Date(utcMs);
    const y = d.getUTCFullYear();
    const m = String(d.getUTCMonth() + 1).padStart(2, '0');
    const day = String(d.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
}

function parseIsoDate(raw) {
    if (typeof raw !== 'string') return null;
    const trimmed = raw.trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return null;
    const [y, m, d] = trimmed.split('-').map(Number);
    const utcMs = Date.UTC(y, m - 1, d);
    const check = new Date(utcMs);
    if (
        check.getUTCFullYear() !== y ||
        check.getUTCMonth() !== m - 1 ||
        check.getUTCDate() !== d
    ) {
        return null;
    }
    return { year: y, month: m, day: d, utcMs, iso: trimmed };
}

function createBadRequestError(message) {
    const err = new Error(message);
    err.status = 400;
    err.logToConsole = false;
    return err;
}

function resolveRange({ range, year, from, to } = {}) {
    const today = getTodayInVietnam();
    const currentYear = today.year;

    const rawFrom = typeof from === 'string' ? from.trim() : '';
    const rawTo = typeof to === 'string' ? to.trim() : '';
    const rawYear = year !== undefined && year !== null ? String(year).trim() : '';
    const rawRange = typeof range === 'string' ? range.trim() : '';

    // 1. Validate khoảng ngày tùy chọn (from - to)
    if (rawFrom || rawTo) {
        if (!rawFrom || !rawTo) {
            throw createBadRequestError('Vui lòng nhập đầy đủ cả ngày bắt đầu (from) và ngày kết thúc (to).');
        }
        const parsedFrom = parseIsoDate(rawFrom);
        const parsedTo = parseIsoDate(rawTo);
        if (!parsedFrom || !parsedTo) {
            throw createBadRequestError('Ngày bắt đầu hoặc ngày kết thúc không hợp lệ (định dạng YYYY-MM-DD).');
        }
        if (parsedFrom.utcMs > parsedTo.utcMs) {
            throw createBadRequestError('Ngày bắt đầu không được lớn hơn ngày kết thúc.');
        }
        const maxAllowedUtc = Date.UTC(parsedFrom.year + 5, parsedFrom.month - 1, parsedFrom.day);
        if (parsedTo.utcMs > maxAllowedUtc) {
            throw createBadRequestError('Khoảng thời gian lọc tối đa là 5 năm.');
        }

        const startUtc = parsedFrom.utcMs;
        const endUtc = parsedTo.utcMs + DAY_MS;
        const spanDays = Math.round((endUtc - startUtc) / DAY_MS);
        const prevEndUtc = startUtc;
        const prevStartUtc = startUtc - spanDays * DAY_MS;

        return {
            mode: 'custom',
            range: 'custom',
            year: null,
            fromDate: parsedFrom.iso,
            toDate: parsedTo.iso,
            start: `${formatUtcDate(startUtc)} 00:00:00`,
            end: `${formatUtcDate(endUtc)} 00:00:00`,
            prevStart: `${formatUtcDate(prevStartUtc)} 00:00:00`,
            prevEnd: `${formatUtcDate(prevEndUtc)} 00:00:00`,
            spanDays
        };
    }

    // 2. Validate tham số year (nếu có)
    let parsedYear = null;
    if (rawYear !== '') {
        if (!/^\d+$/.test(rawYear)) {
            throw createBadRequestError(`Năm không hợp lệ. Vui lòng chọn số nguyên từ ${MIN_YEAR} đến ${currentYear}.`);
        }
        parsedYear = Number(rawYear);
        if (!Number.isInteger(parsedYear) || parsedYear < MIN_YEAR || parsedYear > currentYear) {
            throw createBadRequestError(`Năm phải là số nguyên trong khoảng từ ${MIN_YEAR} đến ${currentYear}.`);
        }
    }

    // 3. Validate tham số range
    const effectiveRange = rawRange || (parsedYear !== null ? 'year' : '7d');
    if (!VALID_RANGES.includes(effectiveRange)) {
        throw createBadRequestError('Tham số range không hợp lệ. Chỉ chấp nhận: 7d, 30d, month, year.');
    }

    let startUtc;
    let endUtc;
    let prevStartUtc;
    let prevEndUtc;
    let resultYear = null;

    switch (effectiveRange) {
        case 'year': {
            const targetYear = parsedYear ?? currentYear;
            resultYear = targetYear;
            startUtc = Date.UTC(targetYear, 0, 1);
            endUtc = Date.UTC(targetYear + 1, 0, 1);
            prevStartUtc = Date.UTC(targetYear - 1, 0, 1);
            prevEndUtc = startUtc;
            break;
        }
        case 'month': {
            startUtc = Date.UTC(today.year, today.month - 1, 1);
            endUtc = today.utcMs + DAY_MS;
            const spanDays = Math.round((endUtc - startUtc) / DAY_MS);
            prevEndUtc = startUtc;
            prevStartUtc = startUtc - spanDays * DAY_MS;
            break;
        }
        case '30d': {
            startUtc = today.utcMs - 29 * DAY_MS;
            endUtc = today.utcMs + DAY_MS;
            prevEndUtc = startUtc;
            prevStartUtc = startUtc - 30 * DAY_MS;
            break;
        }
        case '7d':
        default: {
            startUtc = today.utcMs - 6 * DAY_MS;
            endUtc = today.utcMs + DAY_MS;
            prevEndUtc = startUtc;
            prevStartUtc = startUtc - 7 * DAY_MS;
            break;
        }
    }

    const spanDays = Math.round((endUtc - startUtc) / DAY_MS);

    return {
        mode: effectiveRange,
        range: effectiveRange,
        year: resultYear,
        fromDate: formatUtcDate(startUtc),
        toDate: formatUtcDate(endUtc - DAY_MS),
        start: `${formatUtcDate(startUtc)} 00:00:00`,
        end: `${formatUtcDate(endUtc)} 00:00:00`,
        prevStart: `${formatUtcDate(prevStartUtc)} 00:00:00`,
        prevEnd: `${formatUtcDate(prevEndUtc)} 00:00:00`,
        spanDays
    };
}

exports.resolveRange = resolveRange;
exports.resolveGranularity = resolveGranularity;
exports.calcGrowth = calcGrowth;

exports.getAvailableYears = async (req, res, next) => {
    try {
        const currentYear = getTodayInVietnam().year;
        const rows = await sequelize.query(
            `SELECT DISTINCT year::int AS year
             FROM (
                SELECT EXTRACT(YEAR FROM (order_date AT TIME ZONE '${TZ}')) AS year FROM orders
                UNION
                SELECT EXTRACT(YEAR FROM (delivered_at AT TIME ZONE '${TZ}')) AS year FROM orders WHERE delivered_at IS NOT NULL
                UNION
                SELECT EXTRACT(YEAR FROM (COALESCE(approved_at, created_date) AT TIME ZONE '${TZ}')) AS year
                FROM stock_receipt
                WHERE type = 'import' AND status = 'completed'
             ) y
             WHERE year IS NOT NULL
             ORDER BY year DESC`,
            { type: QueryTypes.SELECT }
        );

        const years = rows
            .map(r => Number(r.year))
            .filter(y => Number.isInteger(y) && y >= MIN_YEAR && y <= currentYear);

        if (years.length === 0) {
            return res.json({ years: [currentYear] });
        }

        return res.json({ years });
    } catch (error) {
        return next(error);
    }
};

exports.getOverview = async (req, res, next) => {
    try {
        const resolved = resolveRange({
            range: req.query.range,
            year: req.query.year,
            from: req.query.from,
            to: req.query.to
        });

        const granularity = resolveGranularity(resolved);
        const bucketStep =
            granularity === 'month' ? '1 month' : granularity === 'week' ? '1 week' : '1 day';
        const truncUnit = granularity;
        const labelFormat = granularity === 'month' ? 'MM/YYYY' : 'DD/MM';
        const seriesStartExpr = `date_trunc('${truncUnit}', CAST(:start AS timestamp))`;
        const seriesEndExpr = `date_trunc('${truncUnit}', CAST(:end AS timestamp) - interval '1 day')`;

        const revDateExpr = `(COALESCE(delivered_at, order_date) AT TIME ZONE '${TZ}')`;
        const impDateExpr = `(COALESCE(approved_at, created_date) AT TIME ZONE '${TZ}')`;
        const replacements = {
            start: resolved.start,
            end: resolved.end,
            prevStart: resolved.prevStart,
            prevEnd: resolved.prevEnd
        };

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
                        WHEN ${revDateExpr} >= CAST(:start AS timestamp)
                         AND ${revDateExpr} < CAST(:end AS timestamp)
                         AND order_status = 'delivered' AND payment_status = 'paid'
                        THEN total_amount ELSE 0 END), 0)::numeric AS cur_revenue,
                    COALESCE(SUM(CASE
                        WHEN ${revDateExpr} >= CAST(:prevStart AS timestamp)
                         AND ${revDateExpr} < CAST(:prevEnd AS timestamp)
                         AND order_status = 'delivered' AND payment_status = 'paid'
                        THEN total_amount ELSE 0 END), 0)::numeric AS prev_revenue,
                    COUNT(*) FILTER (
                        WHERE (order_date AT TIME ZONE '${TZ}') >= CAST(:start AS timestamp)
                          AND (order_date AT TIME ZONE '${TZ}') < CAST(:end AS timestamp)
                    )::int AS cur_orders,
                    COUNT(*) FILTER (
                        WHERE (order_date AT TIME ZONE '${TZ}') >= CAST(:prevStart AS timestamp)
                          AND (order_date AT TIME ZONE '${TZ}') < CAST(:prevEnd AS timestamp)
                    )::int AS prev_orders,
                    COUNT(*) FILTER (WHERE order_status = 'processing')::int AS pending_orders
                 FROM orders`,
                { replacements, type: QueryTypes.SELECT }
            ),
            sequelize.query(
                `SELECT
                    COALESCE(SUM(CASE
                        WHEN ${impDateExpr} >= CAST(:start AS timestamp)
                         AND ${impDateExpr} < CAST(:end AS timestamp)
                         AND type = 'import' AND status = 'completed'
                        THEN total_cost ELSE 0 END), 0)::numeric AS cur_import_cost,
                    COALESCE(SUM(CASE
                        WHEN ${impDateExpr} >= CAST(:prevStart AS timestamp)
                         AND ${impDateExpr} < CAST(:prevEnd AS timestamp)
                         AND type = 'import' AND status = 'completed'
                        THEN total_cost ELSE 0 END), 0)::numeric AS prev_import_cost,
                    COUNT(*) FILTER (
                        WHERE ${impDateExpr} >= CAST(:start AS timestamp)
                          AND ${impDateExpr} < CAST(:end AS timestamp)
                          AND type = 'import' AND status = 'completed'
                    )::int AS completed_imports_count
                 FROM stock_receipt`,
                { replacements, type: QueryTypes.SELECT }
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
                          AND (created_at AT TIME ZONE '${TZ}') >= CAST(:start AS timestamp)
                          AND (created_at AT TIME ZONE '${TZ}') < CAST(:end AS timestamp)
                    )::int AS new_customers,
                    COUNT(*) FILTER (WHERE role = 'customer')::int AS total_customers,
                    COUNT(*) FILTER (WHERE role IN ('manager', 'warehouse_staff') AND status = 'active')::int AS active_staff
                 FROM users`,
                { replacements, type: QueryTypes.SELECT }
            ),
            sequelize.query(
                `WITH buckets AS (
                    SELECT generate_series(${seriesStartExpr}, ${seriesEndExpr}, interval '${bucketStep}') AS bucket
                 ),
                 rev_agg AS (
                    SELECT
                        date_trunc('${truncUnit}', ${revDateExpr}) AS bucket,
                        COALESCE(SUM(total_amount), 0)::numeric AS revenue
                    FROM orders
                    WHERE order_status = 'delivered'
                      AND payment_status = 'paid'
                      AND ${revDateExpr} >= CAST(:start AS timestamp)
                      AND ${revDateExpr} < CAST(:end AS timestamp)
                    GROUP BY 1
                 ),
                 imp_agg AS (
                    SELECT
                        date_trunc('${truncUnit}', ${impDateExpr}) AS bucket,
                        COALESCE(SUM(total_cost), 0)::numeric AS import_cost
                    FROM stock_receipt
                    WHERE type = 'import'
                      AND status = 'completed'
                      AND ${impDateExpr} >= CAST(:start AS timestamp)
                      AND ${impDateExpr} < CAST(:end AS timestamp)
                    GROUP BY 1
                 ),
                 ord_agg AS (
                    SELECT
                        date_trunc('${truncUnit}', order_date AT TIME ZONE '${TZ}') AS bucket,
                        COUNT(*)::int AS order_count
                    FROM orders
                    WHERE (order_date AT TIME ZONE '${TZ}') >= CAST(:start AS timestamp)
                      AND (order_date AT TIME ZONE '${TZ}') < CAST(:end AS timestamp)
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
                { replacements, type: QueryTypes.SELECT }
            ),
            sequelize.query(
                `SELECT order_status, COUNT(*)::int AS count
                 FROM orders
                 WHERE (order_date AT TIME ZONE '${TZ}') >= CAST(:start AS timestamp)
                   AND (order_date AT TIME ZONE '${TZ}') < CAST(:end AS timestamp)
                 GROUP BY order_status`,
                { replacements, type: QueryTypes.SELECT }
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
                   AND (o.order_date AT TIME ZONE '${TZ}') >= CAST(:start AS timestamp)
                   AND (o.order_date AT TIME ZONE '${TZ}') < CAST(:end AS timestamp)
                 GROUP BY b.book_id, b.title, i.stock_quantity
                 ORDER BY units_sold DESC, revenue DESC
                 LIMIT 5`,
                { replacements, type: QueryTypes.SELECT }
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
                   AND ${impDateExpr} >= CAST(:start AS timestamp)
                   AND ${impDateExpr} < CAST(:end AS timestamp)
                 ORDER BY COALESCE(sr.approved_at, sr.created_date) DESC
                 LIMIT 6`,
                { replacements, type: QueryTypes.SELECT }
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
            range: resolved.range,
            granularity,
            period: {
                from: resolved.fromDate,
                to: resolved.toDate,
                year: resolved.year
            },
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
    } catch (error) {
        return next(error);
    }
};
