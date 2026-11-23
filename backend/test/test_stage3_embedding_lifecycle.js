const assert = require('node:assert/strict');
const { test } = require('node:test');
const path = require('node:path');
require('dotenv').config({ path: path.join(__dirname, '../.env'), quiet: true });
const { sequelize } = require('../src/config/database');
const { Book, BookImage } = require('../src/models/associations');
const imageSearchService = require('../src/services/image-search.service');

function fakeEmbedding(seed = 1) {
    const arr = Array.from({ length: 512 }, (_, idx) => Math.sin(seed * (idx + 1)));
    const norm = Math.hypot(...arr);
    return arr.map(v => Number((v / norm).toFixed(6)));
}

test('Giai đoạn 3: Quản lý vòng đời kho embedding ảnh bìa, khôi phục restart & chống ghi đè đồng thời', async t => {
    let embedCalls = 0;
    const mockEmbed = async (_buf, filePath) => {
        embedCalls += 1;
        return {
            embedding: fakeEmbedding(embedCalls),
            model_version: imageSearchService.DEFAULT_MODEL_VERSION,
            filePath,
        };
    };

    const existingCover = '/uploads/books/book-1794977374558-777428700.jpg';
    const altCover = '/uploads/books/book-1791818549691-219545475.jpg';

    let createdPrimary;
    let createdSecondary;
    t.after(async () => {
        if (createdPrimary) await BookImage.destroy({ where: { image_id: createdPrimary.image_id } });
        if (createdSecondary) await BookImage.destroy({ where: { image_id: createdSecondary.image_id } });
        await Book.update({ is_active: true }, { where: { book_id: 4 } });
        await sequelize.close();
    });

    await t.test('1. Thêm ảnh bìa chính (is_primary=true) -> Tạo embedding_vector, lưu image_hash & ready', async () => {
        createdPrimary = await BookImage.create({
            book_id: 4,
            image_url: existingCover,
            is_primary: true,
            embedding_status: 'pending',
        });
        const res = await imageSearchService.syncSingleBookImage(createdPrimary, {
            embedFn: mockEmbed,
            syncRam: false,
        });
        assert.equal(res.status, 'ready');
        assert.equal(embedCalls, 1);
        await createdPrimary.reload();
        assert.equal(createdPrimary.embedding_status, 'ready');
        assert.ok(createdPrimary.image_hash && createdPrimary.image_hash.length === 64);
        assert.equal(JSON.parse(createdPrimary.embedding_vector).length, 512);
    });

    await t.test('2. Đổi thứ tự ảnh / Đồng bộ lại khi ảnh bìa không đổi hash -> Giữ nguyên, không tạo lại vector', async () => {
        const beforeCalls = embedCalls;
        const res = await imageSearchService.syncSingleBookImage(createdPrimary, {
            embedFn: mockEmbed,
            syncRam: false,
        });
        assert.equal(res.status, 'unchanged');
        assert.equal(embedCalls, beforeCalls, 'Không gọi lại AI khi image_hash và model_version không đổi');
    });

    await t.test('3. Thay ảnh bìa sang file khác (khác image_hash) -> Vô hiệu hóa vector cũ và tạo vector mới', async () => {
        const oldHash = createdPrimary.image_hash;
        await createdPrimary.update({ image_url: altCover, embedding_status: 'stale' });
        const res = await imageSearchService.syncSingleBookImage(createdPrimary, {
            embedFn: mockEmbed,
            syncRam: false,
        });
        assert.equal(res.status, 'ready');
        assert.equal(embedCalls, 2);
        await createdPrimary.reload();
        assert.notEqual(createdPrimary.image_hash, oldHash);
    });

    await t.test('4. Thay model CLIP (model_version mới) -> Tạo lại embedding theo phiên bản model mới', async () => {
        const newModel = 'clip-vit-b-32-new-version';
        const res = await imageSearchService.syncSingleBookImage(createdPrimary, {
            targetModelVersion: newModel,
            embedFn: async () => ({ embedding: fakeEmbedding(99), model_version: newModel }),
            syncRam: false,
        });
        assert.equal(res.status, 'ready');
        await createdPrimary.reload();
        assert.equal(createdPrimary.model_version, newModel);
    });

    await t.test('5. Thêm / Thay ảnh nội dung sách (is_primary=false) -> Đặt skipped và không tạo embedding', async () => {
        const beforeCalls = embedCalls;
        createdSecondary = await BookImage.create({
            book_id: 4,
            image_url: existingCover,
            is_primary: false,
            embedding_status: 'pending',
        });
        const res = await imageSearchService.syncSingleBookImage(createdSecondary, {
            embedFn: mockEmbed,
            syncRam: false,
        });
        assert.equal(res.status, 'skipped');
        assert.equal(embedCalls, beforeCalls);
        await createdSecondary.reload();
        assert.equal(createdSecondary.embedding_status, 'skipped');
        assert.equal(createdSecondary.embedding_vector, null);
    });

    await t.test('6. Ảnh bìa bị thiếu file trên ổ đĩa -> Đánh dấu failed rõ ràng và xóa vector cũ', async () => {
        await createdPrimary.update({ image_url: '/uploads/books/missing-file-404.jpg' });
        const res = await imageSearchService.syncSingleBookImage(createdPrimary, {
            embedFn: mockEmbed,
            syncRam: false,
        });
        assert.equal(res.status, 'failed');
        assert.equal(res.reason, 'missing_file');
        await createdPrimary.reload();
        assert.equal(createdPrimary.embedding_status, 'failed');
        assert.equal(createdPrimary.embedding_vector, null);
    });

    await t.test('7. Chống Race Condition: Admin thay ảnh mới trong lúc tác vụ embed cũ đang chạy -> Tác vụ cũ không được ghi đè ảnh mới', async () => {
        await createdPrimary.update({
            image_url: existingCover,
            embedding_status: 'pending',
            embedding_vector: null,
        });
        const newerVec = fakeEmbedding(777);
        const staleVec = fakeEmbedding(111);

        // Giả lập tác vụ cũ đang chạy embedFn thì Admin đổi sang altCover và hoàn tất trước
        const slowStaleEmbed = async () => {
            const newFileData = imageSearchService.computeFileSha256(imageSearchService.resolveDiskPath(altCover));
            await createdPrimary.update({
                image_url: altCover,
                image_hash: newFileData.hash,
                embedding_vector: JSON.stringify(newerVec),
                embedding_status: 'ready',
                model_version: imageSearchService.DEFAULT_MODEL_VERSION,
            });
            return {
                embedding: staleVec,
                model_version: imageSearchService.DEFAULT_MODEL_VERSION,
            };
        };

        const staleResult = await imageSearchService.syncSingleBookImage(createdPrimary, {
            embedFn: slowStaleEmbed,
            syncRam: false,
        });
        assert.equal(staleResult.status, 'superseded');
        await createdPrimary.reload();
        assert.equal(createdPrimary.image_url, altCover);
        assert.deepEqual(JSON.parse(createdPrimary.embedding_vector), newerVec, 'Vector mới được bảo toàn, không bị ghi đè bởi tác vụ cũ');
    });

    await t.test('8. Phục hồi khi FastAPI mất kết nối lúc upsert/remove hoặc vừa restart, và lọc bỏ sách ẩn/xóa', async t => {
        let reloadCalled = 0;
        let fastApiBootState = { last_updated_at: null, revision: 0, total_vectors: 0 };

        t.mock.method(global, 'fetch', async (url) => {
            const urlStr = String(url);
            if (urlStr.endsWith('/index/upsert')) {
                // Giả lập lỗi mạng khi gọi upsert
                throw new Error('ECONNREFUSED');
            }
            if (urlStr.endsWith('/index/stats')) {
                return new Response(JSON.stringify({ status: 'ok', index: fastApiBootState }), { status: 200 });
            }
            if (urlStr.endsWith('/health')) {
                return new Response(JSON.stringify({
                    status: 'ok',
                    encoder: { model_version: imageSearchService.DEFAULT_MODEL_VERSION },
                }), { status: 200 });
            }
            if (urlStr.endsWith('/index/reload')) {
                reloadCalled += 1;
                fastApiBootState = { last_updated_at: Date.now(), revision: reloadCalled, total_vectors: 1 };
                return new Response(JSON.stringify({
                    status: 'ok',
                    loaded: 1,
                    index: fastApiBootState,
                }), { status: 200 });
            }
            if (urlStr.includes('/search-clip')) {
                return new Response(JSON.stringify({
                    model_version: imageSearchService.DEFAULT_MODEL_VERSION,
                    matches: [
                        {
                            book_id: 4,
                            image_id: createdPrimary.image_id,
                            image_hash: createdPrimary.image_hash,
                            clip_score: 0.99,
                        },
                        {
                            book_id: 999999, // Sách đã bị xóa khỏi DB
                            image_id: 888888,
                            image_hash: 'deleted_hash',
                            clip_score: 0.95,
                        },
                    ],
                }), { status: 200 });
            }
            return new Response('{}', { status: 200 });
        });

        // 8.1. Khi notifyIndexUpsert thất bại -> cờ ramDirty phải bật
        const ok = await imageSearchService.notifyIndexUpsert({ image_id: createdPrimary.image_id, book_id: 4, embedding: fakeEmbedding(1) });
        assert.equal(ok, false);
        assert.equal(imageSearchService.isRamIndexDirty(), true);

        // 8.2. Khi gọi searchClipCandidates -> tự động phát hiện ramDirty / FastAPI mới restart và gọi /index/reload
        const activeSearch = await imageSearchService.searchClipCandidates(Buffer.from('fake'), 'q.jpg');
        assert.equal(reloadCalled, 1);
        assert.deepEqual(activeSearch.matches.map(m => m.book_id), [4], 'Loại bỏ sách không tồn tại (999999)');

        // 8.3. Nếu sách book_id = 4 bị Admin ẩn (is_active = false) nhưng RAM vẫn còn cache cũ -> searchClipCandidates phải lọc bỏ
        await Book.update({ is_active: false }, { where: { book_id: 4 } });
        const hiddenSearch = await imageSearchService.searchClipCandidates(Buffer.from('fake'), 'q.jpg');
        assert.deepEqual(hiddenSearch.matches, [], 'Sách đã ẩn tuyệt đối không xuất hiện trong kết quả tìm kiếm');
        await Book.update({ is_active: true }, { where: { book_id: 4 } });
    });
});
