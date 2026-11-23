const catalogService = require('../../services/customer/catalog.service');
const imageSearchService = require('../../services/image-search.service');

exports.getBooks = async (req, res, next) => {
    try {
        const result = await catalogService.getBooks(req.query);
        res.status(200).json(result);
    } catch (error) {
        next(error);
    }
};

exports.getFilterOptions = async (req, res, next) => {
    try {
        const filters = await catalogService.getFilterOptions();
        res.status(200).json(filters);
    } catch (error) {
        next(error);
    }
};

exports.getBookById = async (req, res, next) => {
    try {
        const bookId = parseInt(req.params.id, 10);
        if (isNaN(bookId)) {
            return res.status(400).json({ message: 'ID sách không hợp lệ' });
        }
        const book = await catalogService.getBookById(bookId);
        res.status(200).json(book);
    } catch (error) {
        next(error);
    }
};

exports.getRelatedBooks = async (req, res, next) => {
    try {
        const bookId = parseInt(req.params.id, 10);
        const categoryId = parseInt(req.query.category_id, 10);
        const limit = parseInt(req.query.limit, 10) || 10;
        if (isNaN(bookId) || isNaN(categoryId)) {
            return res.status(400).json({ message: 'Tham số không hợp lệ' });
        }
        const related = await catalogService.getRelatedBooks(bookId, categoryId, limit);
        res.status(200).json(related);
    } catch (error) {
        next(error);
    }
};

exports.searchByImage = async (req, res, next) => {
    try {
        if (!req.file || !req.file.buffer || !req.file.buffer.length) {
            return res.status(400).json({ message: 'Vui lòng chọn một file ảnh bìa sách để tìm kiếm.' });
        }
        const mode = req.query.mode || req.body?.mode || 'hybrid';
        const topK = req.query.top_k || req.body?.top_k || 5;
        const result = await imageSearchService.searchBooksByImage(
            req.file.buffer,
            req.file.originalname || 'cover.jpg',
            {
                mode,
                topK,
                alpha: req.query.alpha ?? req.body?.alpha,
                tauClip: req.query.tau_clip ?? req.body?.tau_clip,
                tauOcr: req.query.tau_ocr ?? req.body?.tau_ocr,
                tauHybrid: req.query.tau_hybrid ?? req.body?.tau_hybrid,
                tauClipFallback: req.query.tau_clip_fallback ?? req.body?.tau_clip_fallback,
            },
        );
        return res.status(200).json(result);
    } catch (error) {
        if (error.status) {
            return res.status(error.status).json({ message: error.message });
        }
        return next(error);
    }
};
