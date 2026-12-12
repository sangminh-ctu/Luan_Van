const bookService = require('../../services/admin/book.service');

const MAX_BOOK_IMAGES = 10;

const isBlank = (v) => v === undefined || v === null || String(v).trim() === '';

function validateBookPayload(body, { isUpdate = false } = {}) {
    const errors = [];
    const {
        title, isbn, cover_type, publication_year, page_count,
        weight, length, width, height, description,
        price, discount_percent, category_id, publisher_id, supplier_id,
        authors, images
    } = body || {};

    const checkRequired = (fieldVal) => !isUpdate || fieldVal !== undefined;

    if (checkRequired(title)) {
        if (isBlank(title)) {
            errors.push('Tên sách không được để trống.');
        } else if (String(title).trim().length > 255) {
            errors.push('Tên sách không được vượt quá 255 ký tự.');
        }
    }

    if (checkRequired(isbn)) {
        if (isBlank(isbn)) {
            errors.push('Mã sản phẩm không được để trống.');
        } else {
            const cleanIsbn = String(isbn).replace(/[-\s]/g, '');
            if (!/^\d{1,13}$/.test(cleanIsbn)) {
                errors.push('Mã sản phẩm không hợp lệ (chỉ gồm chữ số, tối đa 13 chữ số).');
            }
        }
    }

    if (checkRequired(cover_type)) {
        if (isBlank(cover_type)) {
            errors.push('Loại bìa không được để trống.');
        } else if (String(cover_type).trim().length > 50) {
            errors.push('Loại bìa không được vượt quá 50 ký tự.');
        }
    }

    if (checkRequired(publication_year)) {
        const maxYear = new Date().getFullYear() + 1;
        if (isBlank(publication_year)) {
            errors.push('Năm xuất bản không được để trống.');
        } else {
            const year = Number(publication_year);
            if (!Number.isInteger(year) || year < 1900 || year > maxYear) {
                errors.push(`Năm xuất bản phải là số nguyên từ 1900 đến ${maxYear}.`);
            }
        }
    }

    if (checkRequired(page_count)) {
        if (isBlank(page_count)) {
            errors.push('Số trang không được để trống.');
        } else {
            const pages = Number(page_count);
            if (!Number.isInteger(pages) || pages <= 0) {
                errors.push('Số trang phải là số nguyên lớn hơn 0.');
            }
        }
    }

    const positiveDimensions = [
        { val: weight, label: 'Trọng lượng', unit: 'gram' },
        { val: length, label: 'Chiều dài', unit: 'cm' },
        { val: width, label: 'Chiều rộng', unit: 'cm' },
        { val: height, label: 'Độ dày / cao', unit: 'cm' }
    ];
    for (const dim of positiveDimensions) {
        if (checkRequired(dim.val)) {
            if (isBlank(dim.val)) {
                errors.push(`${dim.label} không được để trống.`);
            } else {
                const num = Number(dim.val);
                if (Number.isNaN(num) || num <= 0) {
                    errors.push(`${dim.label} phải lớn hơn 0 ${dim.unit}.`);
                }
            }
        }
    }

    if (checkRequired(description)) {
        if (isBlank(description)) {
            errors.push('Mô tả nội dung sách không được để trống.');
        }
    }

    if (checkRequired(price)) {
        if (isBlank(price)) {
            errors.push('Giá niêm yết không được để trống.');
        } else {
            const p = Number(price);
            if (Number.isNaN(p) || p <= 0) {
                errors.push('Giá niêm yết phải lớn hơn 0 đ.');
            }
        }
    }

    if (checkRequired(discount_percent)) {
        if (isBlank(discount_percent)) {
            errors.push('Phần trăm giảm giá không được để trống (nhập 0 nếu không giảm).');
        } else {
            const dp = Number(discount_percent);
            if (Number.isNaN(dp) || dp < 0 || dp > 100) {
                errors.push('Phần trăm giảm giá phải nằm trong khoảng từ 0% đến 100%.');
            }
        }
    }

    if (checkRequired(category_id)) {
        if (isBlank(category_id)) {
            errors.push('Vui lòng chọn thể loại sách.');
        }
    }

    if (checkRequired(publisher_id)) {
        if (isBlank(publisher_id)) {
            errors.push('Vui lòng chọn nhà xuất bản.');
        }
    }

    if (checkRequired(supplier_id)) {
        if (isBlank(supplier_id)) {
            errors.push('Vui lòng chọn nhà cung cấp.');
        }
    }

    if (checkRequired(authors)) {
        if (!Array.isArray(authors) || authors.length === 0) {
            errors.push('Sách phải có ít nhất 1 tác giả/dịch giả.');
        } else if (authors.some((a) => !a || !a.author_id)) {
            errors.push('Danh sách tác giả có dòng chưa chọn tác giả hợp lệ.');
        }
    }

    if (checkRequired(images)) {
        if (!Array.isArray(images) || images.length === 0) {
            errors.push('Vui lòng tải lên ít nhất 1 hình ảnh bìa sách.');
        } else if (images.length > MAX_BOOK_IMAGES) {
            errors.push(`Chỉ được phép tải lên tối đa ${MAX_BOOK_IMAGES} hình ảnh cho mỗi cuốn sách (đang có ${images.length} ảnh).`);
        }
    }

    return errors;
}

// Lấy danh sách sách
exports.getAllBooks = async (req, res) => {
    try {
        const result = await bookService.getAllBooks(req.query);
        res.json(result);
    } catch (error) {
        res.status(500).json({ message: 'Lỗi tải danh sách sách', error: error.message });
    }
};

// Lấy chi tiết sách
exports.getBookById = async (req, res) => {
    try {
        const book = await bookService.getBookById(req.params.id);
        if (!book) return res.status(404).json({ message: 'Không tìm thấy sách' });
        res.json(book);
    } catch (error) {
        res.status(500).json({ message: 'Lỗi tải thông tin sách', error: error.message });
    }
};

// Tạo sách mới
exports.createBook = async (req, res) => {
    try {
        const validationErrors = validateBookPayload(req.body, { isUpdate: false });
        if (validationErrors.length > 0) {
            return res.status(400).json({
                message: validationErrors.length === 1
                    ? validationErrors[0]
                    : `Dữ liệu sách chưa hợp lệ (${validationErrors.length} lỗi):`,
                errors: validationErrors
            });
        }

        const newBook = await bookService.createBook(req.body);
        res.status(201).json(newBook);
    } catch (error) {
        if (error.status === 400) return res.status(400).json({ message: error.message });
        // Bắt lỗi trùng lặp ISBN hoặc lỗi khóa ngoại
        if (error.name === 'SequelizeUniqueConstraintError') {
            return res.status(409).json({ message: 'Mã sản phẩm đã tồn tại trong hệ thống' });
        }
        if (error.name === 'SequelizeForeignKeyConstraintError') {
            return res.status(400).json({ message: 'Thể loại, Nhà xuất bản hoặc Nhà cung cấp không tồn tại' });
        }
        res.status(500).json({ message: 'Lỗi tạo sách: ' + error.message });
    }
};

// Cập nhật sách
exports.updateBook = async (req, res) => {
    try {
        const validationErrors = validateBookPayload(req.body, { isUpdate: true });
        if (validationErrors.length > 0) {
            return res.status(400).json({
                message: validationErrors.length === 1
                    ? validationErrors[0]
                    : `Dữ liệu cập nhật sách chưa hợp lệ (${validationErrors.length} lỗi):`,
                errors: validationErrors
            });
        }

        const updatedBook = await bookService.updateBook(req.params.id, req.body);
        res.json(updatedBook);
    } catch (error) {
        if (error.status === 404) return res.status(404).json({ message: error.message });
        if (error.status === 400) return res.status(400).json({ message: error.message });
        if (error.name === 'SequelizeUniqueConstraintError') {
            return res.status(409).json({ message: 'Mã sản phẩm đã tồn tại trong hệ thống' });
        }
        if (error.name === 'SequelizeForeignKeyConstraintError') {
            return res.status(400).json({ message: 'Thể loại, Nhà xuất bản hoặc Nhà cung cấp không tồn tại' });
        }
        if (error.message?.includes('book_discount_percent_check') || error.parent?.message?.includes('book_discount_percent_check')) {
            return res.status(400).json({ message: 'Phần trăm giảm giá không hợp lệ (phải từ 0% đến 100%)' });
        }
        res.status(500).json({ message: 'Lỗi cập nhật sách: ' + error.message });
    }
};

// Ẩn / Hiện sách (Soft Toggle)
exports.toggleActive = async (req, res) => {
    try {
        const { is_active } = req.body;
        const book = await bookService.toggleActiveBook(req.params.id, is_active);
        res.json({ message: `Đã ${book.is_active ? 'kích hoạt hiển thị' : 'ẩn'} sách thành công`, book });
    } catch (error) {
        if (error.status === 404) return res.status(404).json({ message: error.message });
        if (error.status === 400) return res.status(400).json({ message: error.message });
        res.status(500).json({ message: 'Lỗi đổi trạng thái sách: ' + error.message });
    }
};

// Xóa sách vĩnh viễn (Chỉ xóa khi không dính giao dịch)
exports.deleteBook = async (req, res) => {
    try {
        const result = await bookService.deleteBook(req.params.id);
        res.json(result);
    } catch (error) {
        if (error.status === 404) return res.status(404).json({ message: error.message });
        if (error.status === 400) return res.status(400).json({ message: error.message });
        // 23503: foreign_key_violation (NO ACTION) | 23001: restrict_violation (ON DELETE RESTRICT)
        const pgCode = error.parent?.code || error.original?.code;
        if (error.name === 'SequelizeForeignKeyConstraintError' || pgCode === '23503' || pgCode === '23001') {
            return res.status(409).json({ 
                message: 'Không thể xóa vĩnh viễn: Sách này đã phát sinh giao dịch (đơn hàng hoặc phiếu nhập xuất). Vui lòng dùng tính năng Ẩn sách.' 
            });
        }
        res.status(500).json({ message: 'Lỗi xóa sách: ' + error.message });
    }
};

// Upload ảnh bìa sách
exports.uploadImage = async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({ message: 'Vui lòng chọn file ảnh để tải lên' });
        }
        // Trả về đường dẫn ảnh tĩnh
        const imageUrl = `/uploads/books/${req.file.filename}`;
        res.status(201).json({
            message: 'Tải ảnh thành công',
            image_url: imageUrl,
            filename: req.file.filename
        });
    } catch (error) {
        res.status(500).json({ message: 'Lỗi tải ảnh: ' + error.message });
    }
};
