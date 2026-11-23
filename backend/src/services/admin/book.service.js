const { Op } = require('sequelize');
const { sequelize } = require('../../config/database');
const { 
    Book, 
    Category, 
    Author, 
    Publisher, 
    Supplier,
    BookAuthor, 
    BookImage, 
    Inventory,
    Tag
} = require('../../models/associations');
const tagService = require('./tag.service');
const imageSearchService = require('../image-search.service');

// Tag gắn với sách (bỏ cột của bảng nối)
const TAG_INCLUDE = {
    model: Tag,
    as: 'tags',
    attributes: ['tag_id', 'tag_name', 'color', 'display_order', 'is_active'],
    through: { attributes: [] }
};

class BookService {
    /**
     * Kiểm tra nhà cung cấp tồn tại và đang hợp tác (dùng khi gán mới / đổi NCC)
     */
    async assertActiveSupplier(supplierId, transaction) {
        const supplier = await Supplier.findByPk(supplierId, { transaction });
        if (!supplier) {
            const err = new Error('Nhà cung cấp không tồn tại');
            err.status = 400;
            throw err;
        }
        if (!supplier.is_active) {
            const err = new Error(`Nhà cung cấp "${supplier.supplier_name}" đã ngừng hợp tác, vui lòng chọn nhà cung cấp khác`);
            err.status = 400;
            throw err;
        }
    }
    /**
     * Lấy danh sách sách có phân trang, tìm kiếm và lọc
     */
    async getAllBooks(query) {
        const page = parseInt(query.page, 10) || 1;
        const limit = parseInt(query.limit, 10) || 10;
        const offset = (page - 1) * limit;

        const where = {};
        
        // Lọc theo trạng thái ẩn/hiển thị (Nếu không chọn hoặc rỗng thì xem tất cả)
        if (query.is_active !== undefined && query.is_active !== '' && query.is_active !== null) {
            where.is_active = query.is_active === 'true' || query.is_active === true;
        }

        // Tìm kiếm theo từ khóa (tiêu đề sách hoặc ISBN)
        if (query.search) {
            where[Op.or] = [
                { title: { [Op.iLike]: `%${query.search.trim()}%` } },
                { isbn: { [Op.iLike]: `%${query.search.trim()}%` } }
            ];
        }

        // Lọc theo Thể loại: Nếu là thể loại cha, cần lấy tất cả thể loại con
        if (query.category_id) {
            const targetCatId = parseInt(query.category_id, 10);
            const childCategories = await Category.findAll({
                where: { parent_category_id: targetCatId },
                attributes: ['category_id']
            });
            const catIds = [targetCatId, ...childCategories.map(c => c.category_id)];
            where.category_id = { [Op.in]: catIds };
        }

        // Lọc theo Nhà xuất bản
        if (query.publisher_id) {
            where.publisher_id = parseInt(query.publisher_id, 10);
        }

        // Nếu lọc theo tác giả, lấy danh sách book_id trước để tránh đếm sai
        if (query.author_id) {
            const bookAuthors = await BookAuthor.findAll({
                where: { author_id: parseInt(query.author_id, 10) },
                attributes: ['book_id']
            });
            const bookIdsWithAuthor = bookAuthors.map(ba => ba.book_id);
            where.book_id = { [Op.in]: bookIdsWithAuthor };
        }

        // Truy vấn phân trang an toàn với distinct: true để đếm đúng
        const { rows, count } = await Book.findAndCountAll({
            where,
            include: [
                { model: Category, as: 'category', attributes: ['category_id', 'category_name'] },
                { model: Publisher, as: 'publisher', attributes: ['publisher_id', 'publisher_name'] },
                { 
                    model: BookAuthor, 
                    as: 'book_authors',
                    include: [{ model: Author, as: 'author', attributes: ['author_id', 'author_name'] }]
                },
                { model: BookImage, as: 'images' },
                { model: Inventory, as: 'inventory', attributes: ['stock_quantity', 'last_updated'] },
                TAG_INCLUDE
            ],
            distinct: true,
            limit,
            offset,
            order: [['created_at', 'DESC']]
        });

        return {
            books: rows,
            pagination: {
                total: count,
                page,
                limit,
                totalPages: Math.ceil(count / limit)
            }
        };
    }

    /**
     * Lấy chi tiết một cuốn sách theo ID
     */
    async getBookById(bookId) {
        const book = await Book.findByPk(bookId, {
            include: [
                { model: Category, as: 'category' },
                { model: Publisher, as: 'publisher' },
                { model: Supplier, as: 'supplier', attributes: ['supplier_id', 'supplier_name', 'is_active'] },
                { 
                    model: BookAuthor, 
                    as: 'book_authors',
                    include: [{ model: Author, as: 'author' }]
                },
                { model: BookImage, as: 'images' },
                { model: Inventory, as: 'inventory' },
                TAG_INCLUDE
            ]
        });
        return book;
    }

    /**
     * Tạo sách mới kèm Tác giả, Hình ảnh và Khởi tạo Tồn kho = 0 
     */
    async createBook(data) {
        const transaction = await sequelize.transaction();
        try {
            const {
                title, isbn, cover_type, price, discount_percent,
                description, publication_year, page_count, weight,
                length, width, height,
                category_id, publisher_id, supplier_id, authors, images, tag_ids
            } = data;

            if (supplier_id) {
                await this.assertActiveSupplier(parseInt(supplier_id, 10), transaction);
            }

            // 1. Tạo bản ghi Sách
            const newBook = await Book.create({
                title: title.trim(),
                isbn: isbn ? isbn.trim() : null,
                cover_type,
                price: parseFloat(price),
                discount_percent: discount_percent !== undefined ? parseFloat(discount_percent) : 0,
                description,
                publication_year: publication_year ? parseInt(publication_year, 10) : null,
                page_count: page_count ? parseInt(page_count, 10) : null,
                weight: weight !== undefined && weight !== null && weight !== '' ? parseFloat(weight) : null,
                length: length !== undefined && length !== null && length !== '' ? parseFloat(length) : null,
                width: width !== undefined && width !== null && width !== '' ? parseFloat(width) : null,
                height: height !== undefined && height !== null && height !== '' ? parseFloat(height) : null,
                category_id: parseInt(category_id, 10),
                publisher_id: publisher_id ? parseInt(publisher_id, 10) : null,
                supplier_id: supplier_id ? parseInt(supplier_id, 10) : null,
                is_active: true
            }, { transaction });

            const bookId = newBook.book_id;

            // 2. Thêm Tác giả (Lọc trùng lặp cặp author_id + role)
            if (authors && Array.isArray(authors) && authors.length > 0) {
                const uniqueAuthorsMap = new Map();
                for (const item of authors) {
                    const key = `${item.author_id}-${item.role || 'author'}`;
                    if (!uniqueAuthorsMap.has(key)) {
                        uniqueAuthorsMap.set(key, {
                            book_id: bookId,
                            author_id: parseInt(item.author_id, 10),
                            role: item.role === 'translator' ? 'translator' : 'author'
                        });
                    }
                }
                const authorRecords = Array.from(uniqueAuthorsMap.values());
                await BookAuthor.bulkCreate(authorRecords, { transaction });
            }

            // 3. Thêm Hình ảnh sách (Đảm bảo đúng 1 ảnh chính)
            if (images && Array.isArray(images) && images.length > 0) {
                let hasPrimary = false;
                const imageRecords = images.map((img, index) => {
                    const isPrimary = (img.is_primary === true || img.is_primary === 'true') && !hasPrimary;
                    if (isPrimary) hasPrimary = true;
                    const finalPrimary = isPrimary || (index === 0 && !hasPrimary);
                    if (finalPrimary) hasPrimary = true;

                    return {
                        book_id: bookId,
                        image_url: img.image_url,
                        is_primary: finalPrimary,
                        embedding_status: finalPrimary ? 'pending' : 'skipped',
                    };
                });
                await BookImage.bulkCreate(imageRecords, { transaction });
            }

            // 4. Khởi tạo Tồn kho ban đầu = 0
            await Inventory.create({
                book_id: bookId,
                stock_quantity: 0
            }, { transaction });

            // 5. Gắn tag sách
            await tagService.setBookTags(bookId, tag_ids, transaction);

            await transaction.commit();

            // 6. Đồng bộ vector ảnh bìa chính (chạy ngầm không chặn phản hồi nếu AI service đang tắt)
            imageSearchService.syncBookImagesForBook(bookId).catch(err => {
                console.warn(`[image-search] sync after createBook(${bookId}) skipped: ${err.message}`);
            });

            // Trả về cuốn sách vừa tạo kèm đầy đủ quan hệ
            return await this.getBookById(bookId);
        } catch (error) {
            await transaction.rollback();
            throw error;
        }
    }

    /**
     * Cập nhật sách: Bảo toàn embedding_vector của ảnh cũ (So khớp image_id)
     */
    async updateBook(bookId, data) {
        const transaction = await sequelize.transaction();
        try {
            const book = await Book.findByPk(bookId, { transaction });
            if (!book) {
                const err = new Error('Không tìm thấy sách cần cập nhật');
                err.status = 404;
                throw err;
            }

            const {
                title, isbn, cover_type, price, discount_percent,
                description, publication_year, page_count, weight,
                length, width, height,
                category_id, publisher_id, supplier_id, is_active, authors, images, tag_ids
            } = data;

            // Chỉ kiểm tra khi gán mới / đổi NCC; giữ nguyên NCC cũ (kể cả đã ngừng hợp tác) vẫn cho lưu
            if (supplier_id && parseInt(supplier_id, 10) !== book.supplier_id) {
                await this.assertActiveSupplier(parseInt(supplier_id, 10), transaction);
            }

            // 1. Cập nhật thông tin cơ bản
            await book.update({
                title: title !== undefined ? title.trim() : book.title,
                isbn: isbn !== undefined ? (isbn ? isbn.trim() : null) : book.isbn,
                cover_type: cover_type !== undefined ? cover_type : book.cover_type,
                price: price !== undefined ? parseFloat(price) : book.price,
                discount_percent: discount_percent !== undefined ? parseFloat(discount_percent) : book.discount_percent,
                description: description !== undefined ? description : book.description,
                publication_year: publication_year !== undefined ? (publication_year ? parseInt(publication_year, 10) : null) : book.publication_year,
                page_count: page_count !== undefined ? (page_count ? parseInt(page_count, 10) : null) : book.page_count,
                weight: weight !== undefined ? (weight !== null && weight !== '' ? parseFloat(weight) : null) : book.weight,
                length: length !== undefined ? (length !== null && length !== '' ? parseFloat(length) : null) : book.length,
                width: width !== undefined ? (width !== null && width !== '' ? parseFloat(width) : null) : book.width,
                height: height !== undefined ? (height !== null && height !== '' ? parseFloat(height) : null) : book.height,
                category_id: category_id !== undefined ? parseInt(category_id, 10) : book.category_id,
                publisher_id: publisher_id !== undefined ? (publisher_id ? parseInt(publisher_id, 10) : null) : book.publisher_id,
                supplier_id: supplier_id !== undefined ? (supplier_id ? parseInt(supplier_id, 10) : null) : book.supplier_id,
                is_active: is_active !== undefined ? is_active : book.is_active
            }, { transaction });

            // 2. Cập nhật Tác giả (Xóa cũ và chèn lại với danh sách mới đã lọc trùng)
            if (authors && Array.isArray(authors)) {
                await BookAuthor.destroy({ where: { book_id: bookId }, transaction });

                const uniqueAuthorsMap = new Map();
                for (const item of authors) {
                    const key = `${item.author_id}-${item.role || 'author'}`;
                    if (!uniqueAuthorsMap.has(key)) {
                        uniqueAuthorsMap.set(key, {
                            book_id: bookId,
                            author_id: parseInt(item.author_id, 10),
                            role: item.role === 'translator' ? 'translator' : 'author'
                        });
                    }
                }
                const authorRecords = Array.from(uniqueAuthorsMap.values());
                if (authorRecords.length > 0) {
                    await BookAuthor.bulkCreate(authorRecords, { transaction });
                }
            }

            // 3. Cập nhật Hình ảnh SO KHỚP THEO image_id (Bảo toàn embedding_vector & kiểm soát vòng đời)
            let deletedImageIds = [];
            if (images && Array.isArray(images)) {
                const currentImages = await BookImage.findAll({ where: { book_id: bookId }, transaction });
                const currentById = new Map(currentImages.map(img => [Number(img.image_id), img]));
                const currentImgIds = currentImages.map(img => Number(img.image_id));
                const incomingImgIds = images.filter(img => img.image_id).map(img => Number(img.image_id));

                // Xóa những ảnh không còn trong danh sách gửi lên
                deletedImageIds = currentImgIds.filter(id => !incomingImgIds.includes(id));
                if (deletedImageIds.length > 0) {
                    await BookImage.destroy({ where: { image_id: { [Op.in]: deletedImageIds } }, transaction });
                }

                // Đảm bảo chỉ có đúng 1 ảnh có is_primary = true
                let hasPrimary = false;
                const normalizedImages = images.map((img, index) => {
                    const wantsPrimary = (img.is_primary === true || img.is_primary === 'true') && !hasPrimary;
                    if (wantsPrimary) hasPrimary = true;
                    return { ...img, _finalPrimary: wantsPrimary, _index: index };
                });
                if (!hasPrimary && normalizedImages.length > 0) {
                    normalizedImages[0]._finalPrimary = true;
                }

                // Cập nhật hoặc chèn mới
                for (const img of normalizedImages) {
                    const isPrimary = img._finalPrimary;
                    if (img.image_id && currentById.has(Number(img.image_id))) {
                        const existing = currentById.get(Number(img.image_id));
                        const urlChanged = Boolean(img.image_url && img.image_url !== existing.image_url);
                        const targetUrl = img.image_url || existing.image_url;
                        const fileMeta = isPrimary
                            ? imageSearchService.computeFileSha256(imageSearchService.resolveDiskPath(targetUrl))
                            : null;
                        const hashChanged = Boolean(
                            isPrimary
                            && existing.image_hash
                            && (!fileMeta || fileMeta.hash !== existing.image_hash)
                        );
                        const updateFields = {
                            is_primary: isPrimary,
                            updated_at: new Date(),
                        };
                        if (urlChanged || hashChanged) {
                            // Thay ảnh bìa (đổi URL hoặc ghi đè nội dung file trên đĩa) -> vô hiệu hóa vector cũ ('stale')
                            updateFields.image_url = targetUrl;
                            updateFields.embedding_vector = null;
                            updateFields.image_hash = null;
                            updateFields.embedding_status = isPrimary ? 'stale' : 'skipped';
                        } else if (!isPrimary) {
                            // Chuyển từ ảnh bìa sang ảnh phụ (trang ruột) -> bỏ qua embedding
                            updateFields.embedding_vector = null;
                            updateFields.embedding_status = 'skipped';
                        } else if (existing.embedding_status === 'skipped' || !existing.embedding_vector) {
                            // Chuyển từ ảnh phụ lên làm ảnh bìa chính -> đánh dấu cần tạo vector
                            updateFields.embedding_status = 'pending';
                        }
                        await BookImage.update(updateFields, { where: { image_id: existing.image_id }, transaction });
                    } else {
                        // Ảnh mới hoàn toàn: chèn mới
                        await BookImage.create({
                            book_id: bookId,
                            image_url: img.image_url,
                            is_primary: isPrimary,
                            embedding_status: isPrimary ? 'pending' : 'skipped',
                        }, { transaction });
                    }
                }
            }

            // 4. Cập nhật tag (chỉ khi client gửi tag_ids)
            await tagService.setBookTags(bookId, tag_ids, transaction);

            await transaction.commit();

            // 5. Đồng bộ RAM index và tạo vector cho ảnh bìa mới/thay đổi
            if (deletedImageIds.length > 0) {
                imageSearchService.notifyIndexRemove({ imageIds: deletedImageIds }).catch(() => {});
            }
            imageSearchService.syncBookImagesForBook(bookId).catch(err => {
                console.warn(`[image-search] sync after updateBook(${bookId}) skipped: ${err.message}`);
            });

            return await this.getBookById(bookId);
        } catch (error) {
            await transaction.rollback();
            throw error;
        }
    }

    /**
     * Chuyển trạng thái Ẩn / Hiển thị sách (Khuyên dùng thay cho xóa cứng)
     */
    async toggleActiveBook(bookId, isActive) {
        const book = await Book.findByPk(bookId);
        if (!book) {
            const err = new Error('Không tìm thấy sách');
            err.status = 404;
            throw err;
        }
        await book.update({ is_active: isActive });
        if (book.is_active) {
            imageSearchService.syncBookImagesForBook(bookId).catch(() => {});
        } else {
            imageSearchService.notifyIndexRemove({ bookIds: [Number(bookId)] }).catch(() => {});
        }
        return book;
    }

    /**
     * Xóa cứng sách: Chỉ cho phép khi sách chưa phát sinh bất kỳ giao dịch nào
     */
    async deleteBook(bookId) {
        const book = await Book.findByPk(bookId);
        if (!book) {
            const err = new Error('Không tìm thấy sách để xóa');
            err.status = 404;
            throw err;
        }

        // Xóa sách (Database ON DELETE CASCADE sẽ dọn dẹp book_author, book_image, inventory)
        // Nếu sách đã có trong đơn hàng hoặc phiếu nhập xuất, PostgreSQL sẽ chặn với lỗi khóa ngoại
        await book.destroy();
        imageSearchService.notifyIndexRemove({ bookIds: [Number(bookId)] }).catch(() => {});
        return { message: 'Đã xóa sách vĩnh viễn thành công' };
    }
}

module.exports = new BookService();
