const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { Op } = require('sequelize');
const { Author, Book, BookImage } = require('../models/associations');
const catalogService = require('./customer/catalog.service');

const DEFAULT_MODEL_VERSION = 'clip-vit-b-32-laion2b_s34b_b79k';
const BACKEND_ROOT = path.resolve(__dirname, '../..');

// Trạng thái đồng bộ giữa PostgreSQL và RAM của FastAPI:
// Nếu một lần gọi upsert/remove bị lỗi mạng hoặc FastAPI vừa restart (last_updated_at === null hoặc revision tụt),
// cờ ramDirty sẽ bật để tự động reload đầy đủ từ PostgreSQL trước lượt tìm kiếm kế tiếp.
let ramDirty = true;
let lastKnownFastApiUpdatedAt = null;

function aiBaseUrl() {
    return (process.env.AI_SERVICE_URL || 'http://127.0.0.1:8000').replace(/\/+$/, '');
}

function internalHeaders(extra = {}) {
    const headers = { ...extra };
    const token = (process.env.AI_INTERNAL_TOKEN || '').trim();
    if (token) headers['X-AI-Internal-Token'] = token;
    return headers;
}

function markRamIndexDirty() {
    ramDirty = true;
}

function isRamIndexDirty() {
    return ramDirty;
}

function resolveDiskPath(imageUrl) {
    if (!imageUrl || typeof imageUrl !== 'string') return null;
    const rel = imageUrl.replace(/^[/\\]+/, '');
    const full = path.resolve(BACKEND_ROOT, rel);
    if (!full.startsWith(BACKEND_ROOT)) return null;
    return full;
}

function computeFileSha256(filePath) {
    if (!filePath || !fs.existsSync(filePath)) return null;
    const buffer = fs.readFileSync(filePath);
    if (!buffer.length) return null;
    return {
        hash: crypto.createHash('sha256').update(buffer).digest('hex'),
        buffer,
    };
}

function mimeFromPath(filePath) {
    const ext = path.extname(filePath || '').toLowerCase();
    if (ext === '.png') return 'image/png';
    if (ext === '.webp') return 'image/webp';
    return 'image/jpeg';
}

function isValidUnitVector512(vec) {
    if (!Array.isArray(vec) || vec.length !== 512) return false;
    let sumSq = 0;
    for (let i = 0; i < 512; i += 1) {
        const val = Number(vec[i]);
        if (!Number.isFinite(val)) return false;
        sumSq += val * val;
    }
    const norm = Math.sqrt(sumSq);
    return Number.isFinite(norm) && Math.abs(norm - 1.0) <= 0.01;
}

async function fetchActiveModelVersion(timeoutMs = 5000) {
    try {
        const res = await fetch(`${aiBaseUrl()}/health`, {
            method: 'GET',
            signal: AbortSignal.timeout(timeoutMs),
        });
        if (!res.ok) return DEFAULT_MODEL_VERSION;
        const data = await res.json();
        return data?.encoder?.model_version || DEFAULT_MODEL_VERSION;
    } catch {
        return DEFAULT_MODEL_VERSION;
    }
}

async function requestEmbedBuffer(buffer, filename = 'cover.jpg', timeoutMs = 20000) {
    const form = new FormData();
    const blob = new Blob([buffer], { type: mimeFromPath(filename) });
    form.append('file', blob, path.basename(filename));
    const response = await fetch(`${aiBaseUrl()}/embed-image`, {
        method: 'POST',
        headers: internalHeaders(),
        body: form,
        signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) {
        const text = await response.text().catch(() => '');
        throw new Error(`AI Service embed failed (${response.status}): ${text}`);
    }
    return response.json();
}

async function notifyIndexUpsert(item, timeoutMs = 5000) {
    try {
        const response = await fetch(`${aiBaseUrl()}/index/upsert`, {
            method: 'POST',
            headers: internalHeaders({ 'Content-Type': 'application/json' }),
            body: JSON.stringify(item),
            signal: AbortSignal.timeout(timeoutMs),
        });
        if (!response.ok) {
            ramDirty = true;
            return false;
        }
        return true;
    } catch {
        ramDirty = true;
        return false;
    }
}

async function notifyIndexRemove({ imageIds = [], bookIds = [] }, timeoutMs = 5000) {
    if (!imageIds.length && !bookIds.length) return true;
    try {
        const response = await fetch(`${aiBaseUrl()}/index/remove`, {
            method: 'POST',
            headers: internalHeaders({ 'Content-Type': 'application/json' }),
            body: JSON.stringify({ image_ids: imageIds, book_ids: bookIds }),
            signal: AbortSignal.timeout(timeoutMs),
        });
        if (!response.ok) {
            ramDirty = true;
            return false;
        }
        return true;
    } catch {
        ramDirty = true;
        return false;
    }
}

/**
 * Nạp toàn bộ các vector hợp lệ (is_primary = true, embedding_status = 'ready', book.is_active = true, đúng model_version)
 * từ PostgreSQL sang ma trận NumPy trong RAM của FastAPI.
 */
async function syncInMemoryIndex({ targetModelVersion } = {}) {
    const activeVersion = targetModelVersion || await fetchActiveModelVersion();
    const rows = await BookImage.findAll({
        where: {
            is_primary: true,
            embedding_status: 'ready',
            model_version: activeVersion,
            embedding_vector: { [Op.ne]: null },
        },
        include: [{
            model: Book,
            as: 'book',
            where: { is_active: true },
            attributes: ['book_id', 'is_active'],
            required: true,
        }],
        order: [['image_id', 'ASC']],
    });

    const items = [];
    for (const row of rows) {
        try {
            const vec = JSON.parse(row.embedding_vector);
            if (isValidUnitVector512(vec)) {
                items.push({
                    image_id: row.image_id,
                    book_id: row.book_id,
                    image_url: row.image_url,
                    image_hash: row.image_hash || '',
                    model_version: row.model_version,
                    is_primary: true,
                    embedding: vec,
                });
            }
        } catch {
            // Bỏ qua vector JSON hỏng
        }
    }

    const response = await fetch(`${aiBaseUrl()}/index/reload`, {
        method: 'POST',
        headers: internalHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
            model_version: activeVersion,
            items,
        }),
        signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) {
        ramDirty = true;
        throw new Error(`Không thể nạp ma trận vector vào FastAPI (${response.status})`);
    }
    const body = await response.json();
    ramDirty = false;
    lastKnownFastApiUpdatedAt = body?.index?.last_updated_at || Date.now();
    return body;
}

/**
 * Đảm bảo kho vector trong RAM của FastAPI luôn đồng bộ với PostgreSQL:
 * - Tự động khôi phục khi FastAPI vừa restart (last_updated_at === null hoặc model_version chưa khớp).
 * - Tự động reload khi ramDirty === true (do một lần upsert/remove trước đó bị rớt mạng).
 */
async function ensureInMemoryIndexReady({ targetModelVersion } = {}) {
    try {
        const res = await fetch(`${aiBaseUrl()}/index/stats`, {
            method: 'GET',
            headers: internalHeaders(),
            signal: AbortSignal.timeout(5000),
        });
        if (!res.ok) {
            return await syncInMemoryIndex({ targetModelVersion });
        }
        const data = await res.json();
        const stats = data?.index || {};
        const fastApiRestarted = stats.last_updated_at === null
            || (lastKnownFastApiUpdatedAt !== null && stats.revision === 0);
        const versionMismatch = targetModelVersion && stats.model_version && stats.model_version !== targetModelVersion;

        if (ramDirty || fastApiRestarted || versionMismatch) {
            return await syncInMemoryIndex({ targetModelVersion: targetModelVersion || stats.model_version || undefined });
        }
        return data;
    } catch (error) {
        ramDirty = true;
        throw error;
    }
}

/**
 * Tìm kiếm sách theo ảnh qua CLIP trên FastAPI với đầy đủ 3 lớp bảo vệ:
 * 1. Tự động khôi phục / đồng bộ lại RAM index nếu FastAPI vừa restart hoặc có cờ ramDirty.
 * 2. Gọi /search-clip trên FastAPI.
 * 3. Đối chiếu lại danh sách ứng viên với PostgreSQL (chỉ giữ sách còn tồn tại, is_active = true,
 *    và bản ghi ảnh bìa vẫn còn là is_primary = true, embedding_status = 'ready').
 */
async function searchClipCandidates(imageBuffer, filename = 'query.jpg', { topK = 10, minScore = 0.0 } = {}) {
    await ensureInMemoryIndexReady();
    const form = new FormData();
    form.append('file', new Blob([imageBuffer], { type: mimeFromPath(filename) }), path.basename(filename));
    const url = `${aiBaseUrl()}/search-clip?top_k=${encodeURIComponent(topK)}&min_score=${encodeURIComponent(minScore)}`;
    const response = await fetch(url, {
        method: 'POST',
        headers: internalHeaders(),
        body: form,
        signal: AbortSignal.timeout(20000),
    });
    if (!response.ok) {
        const text = await response.text().catch(() => '');
        throw new Error(`AI Service search-clip failed (${response.status}): ${text}`);
    }
    const searchResult = await response.json();
    const rawMatches = Array.isArray(searchResult.matches) ? searchResult.matches : [];
    if (!rawMatches.length) {
        return { ...searchResult, matches: [] };
    }

    const candidateBookIds = rawMatches.map(m => Number(m.book_id)).filter(id => Number.isSafeInteger(id) && id > 0);
    const validRows = await BookImage.findAll({
        where: {
            book_id: { [Op.in]: candidateBookIds },
            is_primary: true,
            embedding_status: 'ready',
            model_version: searchResult.model_version || DEFAULT_MODEL_VERSION,
        },
        include: [{
            model: Book,
            as: 'book',
            where: { is_active: true },
            attributes: ['book_id', 'title', 'is_active'],
            required: true,
        }],
    });

    const validByBookId = new Map(validRows.map(r => [Number(r.book_id), r]));
    const verifiedMatches = [];
    for (const match of rawMatches) {
        const dbRow = validByBookId.get(Number(match.book_id));
        if (!dbRow) continue;
        if (Number(dbRow.image_id) !== Number(match.image_id)) continue;
        if (dbRow.image_hash && match.image_hash && dbRow.image_hash !== match.image_hash) continue;
        verifiedMatches.push(match);
    }

    if (verifiedMatches.length !== rawMatches.length) {
        ramDirty = true;
    }

    return {
        ...searchResult,
        matches: verifiedMatches,
    };
}

/**
 * Xử lý vòng đời embedding cho một bản ghi BookImage cụ thể:
 * - Chống Race Condition khi Admin thay ảnh liên tiếp: trước khi ghi kết quả embedding vào DB và RAM,
 *   luôn truy vấn lại bản ghi hiện hành trong DB để xác minh ảnh chưa bị xóa, vẫn là is_primary = true,
 *   và image_url + file hash trên đĩa vẫn trùng khớp với phiên bản lúc bắt đầu embed.
 */
async function syncSingleBookImage(imageRecord, {
    targetModelVersion,
    force = false,
    embedFn = requestEmbedBuffer,
    syncRam = true,
} = {}) {
    const imgId = typeof imageRecord === 'object' ? imageRecord.image_id : imageRecord;
    const img = await BookImage.findByPk(imgId);
    if (!img) {
        if (syncRam && Number.isSafeInteger(Number(imgId))) {
            await notifyIndexRemove({ imageIds: [Number(imgId)] });
        }
        return { status: 'not_found' };
    }

    const book = await Book.findByPk(img.book_id, { attributes: ['book_id', 'is_active'] });
    const bookActive = Boolean(book && book.is_active);

    if (!img.is_primary) {
        if (img.embedding_status !== 'skipped' || img.embedding_vector !== null) {
            await img.update({
                embedding_vector: null,
                embedding_status: 'skipped',
                updated_at: new Date(),
            });
        }
        if (syncRam) await notifyIndexRemove({ imageIds: [img.image_id] });
        return { image_id: img.image_id, book_id: img.book_id, status: 'skipped' };
    }

    const snapshotUrl = img.image_url;
    const diskPath = resolveDiskPath(snapshotUrl);
    const fileData = computeFileSha256(diskPath);
    if (!fileData) {
        await img.update({
            embedding_vector: null,
            embedding_status: 'failed',
            updated_at: new Date(),
        });
        if (syncRam) await notifyIndexRemove({ imageIds: [img.image_id] });
        return { image_id: img.image_id, book_id: img.book_id, status: 'failed', reason: 'missing_file' };
    }

    const desiredVersion = targetModelVersion || DEFAULT_MODEL_VERSION;
    let existingVectorValid = false;
    let parsedVec = null;
    if (img.embedding_vector) {
        try {
            parsedVec = JSON.parse(img.embedding_vector);
            existingVectorValid = isValidUnitVector512(parsedVec);
        } catch {
            existingVectorValid = false;
        }
    }

    const upToDate = !force
        && img.embedding_status === 'ready'
        && existingVectorValid
        && img.image_hash === fileData.hash
        && img.model_version === desiredVersion;

    if (upToDate) {
        if (syncRam) {
            if (bookActive) {
                await notifyIndexUpsert({
                    image_id: img.image_id,
                    book_id: img.book_id,
                    image_url: img.image_url,
                    image_hash: img.image_hash,
                    model_version: img.model_version,
                    is_primary: true,
                    embedding: parsedVec,
                });
            } else {
                await notifyIndexRemove({ imageIds: [img.image_id] });
            }
        }
        return { image_id: img.image_id, book_id: img.book_id, status: 'unchanged', image_hash: img.image_hash };
    }

    try {
        const result = await embedFn(fileData.buffer, diskPath);
        if (!isValidUnitVector512(result?.embedding)) {
            throw new Error('Invalid embedding vector returned from AI service');
        }
        const actualModelVersion = String(result.model_version || '').trim();
        if (!actualModelVersion) {
            throw new Error('Missing model_version from AI service response');
        }
        if (targetModelVersion && actualModelVersion !== targetModelVersion) {
            throw new Error(`Model version mismatch: expected ${targetModelVersion}, got ${actualModelVersion}`);
        }

        // Kiểm tra chống ghi đè (Optimistic Concurrency Check) sau khi await embedFn
        const freshImg = await BookImage.findByPk(img.image_id);
        if (!freshImg) {
            if (syncRam) await notifyIndexRemove({ imageIds: [img.image_id] });
            return { image_id: img.image_id, book_id: img.book_id, status: 'aborted_deleted' };
        }
        if (!freshImg.is_primary) {
            await freshImg.update({
                embedding_vector: null,
                embedding_status: 'skipped',
                updated_at: new Date(),
            });
            if (syncRam) await notifyIndexRemove({ imageIds: [img.image_id] });
            return { image_id: img.image_id, book_id: img.book_id, status: 'skipped' };
        }
        const currentDiskPath = resolveDiskPath(freshImg.image_url);
        const currentFileData = computeFileSha256(currentDiskPath);
        if (freshImg.image_url !== snapshotUrl || !currentFileData || currentFileData.hash !== fileData.hash) {
            return {
                image_id: img.image_id,
                book_id: img.book_id,
                status: 'superseded',
                reason: 'image_modified_during_embedding',
            };
        }

        await freshImg.update({
            image_hash: fileData.hash,
            embedding_vector: JSON.stringify(result.embedding),
            embedding_status: 'ready',
            model_version: actualModelVersion,
            updated_at: new Date(),
        });

        const freshBook = await Book.findByPk(freshImg.book_id, { attributes: ['book_id', 'is_active'] });
        if (syncRam) {
            if (freshBook && freshBook.is_active) {
                await notifyIndexUpsert({
                    image_id: freshImg.image_id,
                    book_id: freshImg.book_id,
                    image_url: freshImg.image_url,
                    image_hash: fileData.hash,
                    model_version: actualModelVersion,
                    is_primary: true,
                    embedding: result.embedding,
                });
            } else {
                await notifyIndexRemove({ imageIds: [freshImg.image_id] });
            }
        }
        return {
            image_id: freshImg.image_id,
            book_id: freshImg.book_id,
            status: 'ready',
            image_hash: fileData.hash,
            model_version: actualModelVersion,
        };
    } catch (error) {
        const freshImg = await BookImage.findByPk(img.image_id);
        if (freshImg && freshImg.image_url === snapshotUrl && freshImg.is_primary) {
            await freshImg.update({
                image_hash: fileData.hash,
                embedding_vector: null,
                embedding_status: 'failed',
                updated_at: new Date(),
            });
        }
        if (syncRam) await notifyIndexRemove({ imageIds: [img.image_id] });
        return {
            image_id: img.image_id,
            book_id: img.book_id,
            status: 'failed',
            reason: error.message,
        };
    }
}

/**
 * Đồng bộ vòng đời toàn bộ ảnh của một cuốn sách sau khi Admin thêm hoặc sửa sách.
 */
async function syncBookImagesForBook(bookId, options = {}) {
    const book = await Book.findByPk(bookId);
    if (!book || !book.is_active) {
        await notifyIndexRemove({ bookIds: [Number(bookId)] });
        return { book_id: Number(bookId), status: 'inactive_or_deleted' };
    }
    const images = await BookImage.findAll({
        where: { book_id: bookId },
        order: [['image_id', 'ASC']],
    });
    const results = [];
    for (const img of images) {
        results.push(await syncSingleBookImage(img, options));
    }
    return { book_id: Number(bookId), images: results };
}

/**
 * Quét và đồng bộ hàng loạt kho embedding ảnh bìa cho toàn bộ bảng book_image.
 */
async function indexAllBookImages({
    targetModelVersion,
    force = false,
    embedFn = requestEmbedBuffer,
    syncRam = true,
} = {}) {
    const effectiveTargetVersion = targetModelVersion !== undefined
        ? targetModelVersion
        : (embedFn === requestEmbedBuffer ? await fetchActiveModelVersion() : undefined);

    const images = await BookImage.findAll({
        order: [['book_id', 'ASC'], ['image_id', 'ASC']],
    });
    const summary = {
        total: images.length,
        ready: 0,
        unchanged: 0,
        skipped: 0,
        failed: 0,
        superseded: 0,
        details: [],
    };
    let observedModelVersion = effectiveTargetVersion || DEFAULT_MODEL_VERSION;

    for (const img of images) {
        const res = await syncSingleBookImage(img, {
            targetModelVersion: effectiveTargetVersion,
            force,
            embedFn,
            syncRam: false,
        });
        if (res.model_version) observedModelVersion = res.model_version;
        summary[res.status] = (summary[res.status] || 0) + 1;
        summary.details.push(res);
    }
    if (syncRam) {
        try {
            summary.ram_index = await syncInMemoryIndex({ targetModelVersion: observedModelVersion });
        } catch (error) {
            summary.ram_index_error = error.message;
        }
    }
    return summary;
}

/**
 * Lấy danh sách tóm tắt toàn bộ sách đang kinh doanh (is_active = true) gồm book_id, title, authors, isbn
 * để gửi sang FastAPI phục vụ nhánh so khớp OCR.
 */
async function loadActiveCatalogForOcr() {
    const rows = await Book.findAll({
        where: { is_active: true },
        attributes: ['book_id', 'title', 'isbn'],
        include: [{
            model: Author,
            as: 'authors',
            attributes: ['author_name'],
            through: { attributes: [] },
        }],
        order: [['book_id', 'ASC']],
    });
    return rows.map(row => ({
        book_id: Number(row.book_id),
        title: row.title || '',
        isbn: row.isbn || '',
        authors: Array.isArray(row.authors)
            ? row.authors.map(a => a.author_name).filter(Boolean).join(', ')
            : '',
    }));
}

/**
 * Tìm kiếm sách bằng hình ảnh bìa kết hợp thích nghi CLIP + OCR (hỗ trợ mode = 'clip' | 'ocr' | 'hybrid').
 * - Tự động đồng bộ kho vector trong RAM của FastAPI nếu cần (cho mode 'clip' và 'hybrid').
 * - Gọi POST /search trên FastAPI kèm danh sách sách đang hoạt động.
 * - Với các ứng viên vượt ngưỡng chấp nhận (accepted = true), truy vấn đầy đủ thông tin sản phẩm
 *   (giá thực tế sau giảm/Flash Sale, tồn kho, ảnh bìa, đánh giá, tags) qua catalogService.
 */
async function searchBooksByImage(imageBuffer, filename = 'query.jpg', {
    mode = 'hybrid',
    topK = 5,
    alpha,
    tauClip,
    tauOcr,
    tauHybrid,
    tauClipFallback,
} = {}) {
    const searchMode = String(mode || 'hybrid').trim().toLowerCase();
    if (!['clip', 'ocr', 'hybrid'].includes(searchMode)) {
        const err = new Error('Chế độ tìm kiếm không hợp lệ (chỉ hỗ trợ clip, ocr, hybrid).');
        err.status = 400;
        throw err;
    }

    if (searchMode === 'clip' || searchMode === 'hybrid') {
        await ensureInMemoryIndexReady();
    }

    const catalogList = (searchMode === 'ocr' || searchMode === 'hybrid')
        ? await loadActiveCatalogForOcr()
        : [];

    const params = new URLSearchParams();
    params.set('mode', searchMode);
    params.set('top_k', String(Math.max(1, Math.min(20, Number(topK) || 5))));
    if (alpha !== undefined && alpha !== null && alpha !== '') params.set('alpha', String(alpha));
    if (tauClip !== undefined && tauClip !== null && tauClip !== '') params.set('tau_clip', String(tauClip));
    if (tauOcr !== undefined && tauOcr !== null && tauOcr !== '') params.set('tau_ocr', String(tauOcr));
    if (tauHybrid !== undefined && tauHybrid !== null && tauHybrid !== '') params.set('tau_hybrid', String(tauHybrid));
    if (tauClipFallback !== undefined && tauClipFallback !== null && tauClipFallback !== '') {
        params.set('tau_clip_fallback', String(tauClipFallback));
    }

    const form = new FormData();
    form.append('file', new Blob([imageBuffer], { type: mimeFromPath(filename) }), path.basename(filename));
    form.append('catalog_json', JSON.stringify(catalogList));

    const response = await fetch(`${aiBaseUrl()}/search?${params.toString()}`, {
        method: 'POST',
        headers: internalHeaders(),
        body: form,
        signal: AbortSignal.timeout(25000),
    });

    if (!response.ok) {
        const errBody = await response.json().catch(() => ({}));
        const detail = errBody?.detail || `AI Service trả lỗi HTTP ${response.status}`;
        const err = new Error(detail);
        err.status = response.status === 400 || response.status === 413 ? response.status : 503;
        throw err;
    }

    const aiData = await response.json();
    const rawMatches = Array.isArray(aiData.matches) ? aiData.matches : [];
    const books = [];

    for (const match of rawMatches) {
        const bookId = Number(match.book_id);
        if (!Number.isSafeInteger(bookId) || bookId <= 0) continue;
        try {
            const detail = await catalogService.getBookById(bookId);
            if (!detail) continue;
            books.push({
                ...detail,
                similarity: {
                    final_score: match.final_score,
                    clip_score: match.clip_score,
                    ocr_score: match.ocr_score,
                    title_score: match.title_score,
                    author_score: match.author_score,
                    isbn_matched: Boolean(match.isbn_matched),
                    percent: Math.round(Math.min(1, Math.max(0, Number(match.final_score) || 0)) * 100),
                },
            });
        } catch (err) {
            // Sách đã bị ẩn hoặc không còn tồn tại trong catalog -> bỏ qua và đánh dấu cần đồng bộ lại RAM
            ramDirty = true;
        }
    }

    const accepted = books.length > 0;
    return {
        mode: aiData.mode || searchMode,
        fusion_rule: aiData.fusion_rule,
        accepted,
        rejection_reason: accepted ? null : (aiData.rejection_reason || 'below_threshold'),
        threshold_applied: aiData.threshold_applied,
        alpha: aiData.alpha,
        top_score: aiData.top_score,
        ocr: aiData.ocr || null,
        ocr_reliability: aiData.ocr_reliability || null,
        timings_ms: aiData.timings_ms || null,
        message: accepted
            ? `Tìm thấy ${books.length} cuốn sách tương đồng với ảnh bìa.`
            : 'Chưa nhận diện được cuốn sách phù hợp trong cửa hàng từ bức ảnh này.',
        books,
    };
}

module.exports = {
    DEFAULT_MODEL_VERSION,
    resolveDiskPath,
    computeFileSha256,
    isValidUnitVector512,
    fetchActiveModelVersion,
    requestEmbedBuffer,
    notifyIndexUpsert,
    notifyIndexRemove,
    markRamIndexDirty,
    isRamIndexDirty,
    syncInMemoryIndex,
    ensureInMemoryIndexReady,
    searchClipCandidates,
    loadActiveCatalogForOcr,
    searchBooksByImage,
    syncSingleBookImage,
    syncBookImagesForBook,
    indexAllBookImages,
};
