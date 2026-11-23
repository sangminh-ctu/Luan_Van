const assert = require('node:assert/strict');
const { once } = require('node:events');
const path = require('node:path');
const { test } = require('node:test');
require('dotenv').config({ path: path.join(__dirname, '../.env'), quiet: true });
const { sequelize } = require('../src/config/database');
const app = require('../src/app');

test('Giai đoạn 5: API POST /api/books/search-by-image kết hợp Hybrid CLIP + OCR và lấy dữ liệu sản phẩm thật', async t => {
    let server;
    t.after(async () => {
        if (server?.listening) await new Promise(resolve => server.close(resolve));
        await sequelize.close();
    });

    server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const baseUrl = `http://127.0.0.1:${server.address().port}/api`;

    await t.test('1. Từ chối request thiếu file ảnh (400)', async () => {
        const res = await fetch(`${baseUrl}/books/search-by-image`, { method: 'POST' });
        assert.equal(res.status, 400);
    });

    await t.test('2. Từ chối chế độ mode không hợp lệ (400)', async () => {
        const form = new FormData();
        form.append('file', new Blob([Buffer.from('fake-img')], { type: 'image/jpeg' }), 'cover.jpg');
        const res = await fetch(`${baseUrl}/books/search-by-image?mode=invalid_mode`, {
            method: 'POST',
            body: form,
        });
        assert.equal(res.status, 400);
    });

    await t.test('3. Chế độ hybrid trả về đầy đủ thông tin sách, giá sau giảm thực tế và điểm thành phần CLIP/OCR', async t => {
        let capturedUrl = '';
        let capturedCatalog = [];
        t.mock.method(global, 'fetch', async (url, options) => {
            const urlStr = String(url);
            // Cho phép request từ test client vào Express server nội bộ đi qua fetch gốc
            if (urlStr.startsWith(baseUrl)) {
                return t.mock.timers ? undefined : fetch.mock.restore();
            }
            if (urlStr.endsWith('/index/stats')) {
                return new Response(JSON.stringify({
                    status: 'ok',
                    index: { last_updated_at: Date.now(), revision: 1, model_version: 'clip-vit-b-32-laion2b_s34b_b79k' },
                }), { status: 200 });
            }
            if (urlStr.endsWith('/health')) {
                return new Response(JSON.stringify({
                    status: 'ok',
                    encoder: { model_version: 'clip-vit-b-32-laion2b_s34b_b79k' },
                }), { status: 200 });
            }
            if (urlStr.endsWith('/index/reload')) {
                return new Response(JSON.stringify({
                    status: 'ok',
                    loaded: 1,
                    index: { last_updated_at: Date.now(), revision: 1 },
                }), { status: 200 });
            }
            if (urlStr.includes('/search?')) {
                capturedUrl = urlStr;
                const rawCatalog = options?.body?.get?.('catalog_json');
                if (rawCatalog) capturedCatalog = JSON.parse(rawCatalog);
                return new Response(JSON.stringify({
                    mode: 'hybrid',
                    fusion_rule: 'hybrid_weighted',
                    accepted: true,
                    rejection_reason: null,
                    threshold_applied: 0.5,
                    alpha: 0.65,
                    top_score: 0.8925,
                    ocr: { text: 'Nhà Giả Kim Paulo Coelho', mean_confidence: 84.5, isbns: [] },
                    ocr_reliability: { reliable: true },
                    timings_ms: { clip_encode_ms: 210, ocr_ms: 480, total_ms: 695 },
                    matches: [
                        {
                            book_id: 4,
                            clip_score: 0.92,
                            ocr_score: 0.8414,
                            title_score: 0.85,
                            author_score: 0.79,
                            isbn_matched: false,
                            final_score: 0.8925,
                        },
                    ],
                }), { status: 200 });
            }
            return new Response('{}', { status: 200 });
        });

        const imageSearchService = require('../src/services/image-search.service');
        const result = await imageSearchService.searchBooksByImage(
            Buffer.from('fake-jpeg-bytes'),
            'nha_gia_kim.jpg',
            { mode: 'hybrid', topK: 5, alpha: 0.65 },
        );

        assert.match(capturedUrl, /mode=hybrid/);
        assert.ok(capturedCatalog.some(item => item.book_id === 4 && /Nhà Giả Kim/i.test(item.title)));
        assert.equal(result.accepted, true);
        assert.equal(result.fusion_rule, 'hybrid_weighted');
        assert.equal(result.books.length, 1);
        assert.equal(result.books[0].book_id, 4);
        assert.ok(Number(result.books[0].final_price) > 0, 'Có giá bán thực tế từ catalogService');
        assert.equal(result.books[0].similarity.percent, 89);
        assert.equal(result.books[0].similarity.clip_score, 0.92);
        assert.equal(result.books[0].similarity.ocr_score, 0.8414);
    });

    await t.test('4. Khi ảnh dưới ngưỡng chấp nhận (accepted = false) -> Trả danh sách rỗng và lý do từ chối rõ ràng', async t => {
        t.mock.method(global, 'fetch', async (url) => {
            const urlStr = String(url);
            if (urlStr.endsWith('/index/stats') || urlStr.endsWith('/index/reload') || urlStr.endsWith('/health')) {
                return new Response(JSON.stringify({
                    status: 'ok',
                    index: { last_updated_at: Date.now(), revision: 1, model_version: 'clip-vit-b-32-laion2b_s34b_b79k' },
                    encoder: { model_version: 'clip-vit-b-32-laion2b_s34b_b79k' },
                }), { status: 200 });
            }
            return new Response(JSON.stringify({
                mode: 'hybrid',
                fusion_rule: 'clip_fallback_unreliable_ocr',
                accepted: false,
                rejection_reason: 'below_threshold',
                threshold_applied: 0.55,
                alpha: 0.65,
                top_score: 0.28,
                matches: [],
            }), { status: 200 });
        });

        const imageSearchService = require('../src/services/image-search.service');
        const result = await imageSearchService.searchBooksByImage(Buffer.from('cat-photo'), 'cat.jpg');
        assert.equal(result.accepted, false);
        assert.equal(result.rejection_reason, 'below_threshold');
        assert.deepEqual(result.books, []);
        assert.match(result.message, /Chưa nhận diện được/);
    });
});
