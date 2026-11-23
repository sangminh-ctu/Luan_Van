const path = require('node:path');
require('dotenv').config({ path: path.join(__dirname, '../.env'), quiet: true });
const { sequelize } = require('../src/config/database');
const { Author, Book, BookAuthor, BookImage, Inventory } = require('../src/models/associations');

function computeIsbn13(prefix12) {
    const digits = String(prefix12).replace(/\D/g, '').slice(0, 12);
    let sum = 0;
    for (let i = 0; i < 12; i += 1) {
        sum += Number(digits[i]) * (i % 2 === 0 ? 1 : 3);
    }
    const check = (10 - (sum % 10)) % 10;
    return `${digits}${check}`;
}

const EVAL_CATALOG_BOOKS = [
    { title: 'Cho Tôi Xin Một Vé Đi Tuổi Thơ', author: 'Nguyễn Nhật Ánh', category_id: 1, price: 95000, isbn12: '978604114001', desc: 'Tác phẩm văn học thiếu nhi về ký ức tuổi thơ trong trẻo.' },
    { title: 'Cô Gái Đến Từ Hôm Qua', author: 'Nguyễn Nhật Ánh', category_id: 4, price: 110000, isbn12: '978604114002', desc: 'Câu chuyện học trò lãng mạn và đầy kỷ niệm.' },
    { title: 'Ngồi Khóc Trên Cây', author: 'Nguyễn Nhật Ánh', category_id: 4, price: 125000, isbn12: '978604114003', desc: 'Hành trình chữa lành tâm hồn giữa thiên nhiên rừng núi.' },
    { title: 'Bàn Có Năm Chỗ Ngồi', author: 'Nguyễn Nhật Ánh', category_id: 1, price: 85000, isbn12: '978604114004', desc: 'Tình bạn học đường gắn bó của năm người bạn nhỏ.' },
    { title: 'Đắc Nhân Tâm', author: 'Dale Carnegie', category_id: 3, price: 108000, isbn12: '978604114005', desc: 'Nghệ thuật ứng xử và thu phục lòng người kinh điển.' },
    { title: 'Quẳng Gánh Lo Đi Và Vui Sống', author: 'Dale Carnegie', category_id: 3, price: 115000, isbn12: '978604114006', desc: 'Phương pháp vượt qua nỗi lo âu trong cuộc sống hàng ngày.' },
    { title: 'Muôn Kiếp Nhân Sinh', author: 'Nguyên Phong', category_id: 3, price: 188000, isbn12: '978604114007', desc: 'Hành trình khám phá luật nhân quả qua nhiều kiếp sống.' },
    { title: 'Hành Trình Về Phương Đông', author: 'Nguyên Phong', category_id: 3, price: 135000, isbn12: '978604114008', desc: 'Cuộc đối thoại giữa khoa học phương Tây và minh triết phương Đông.' },
    { title: 'Dấu Chân Trên Cát', author: 'Nguyên Phong', category_id: 4, price: 165000, isbn12: '978604114009', desc: 'Bối cảnh Ai Cập cổ đại với những bài học nhân sinh sâu sắc.' },
    { title: 'Cánh Đồng Bất Tận', author: 'Nguyễn Ngọc Tư', category_id: 11, price: 89000, isbn12: '978604114010', desc: 'Tập truyện ngắn đặc sắc về con người miền Tây sông nước.' },
    { title: 'Khói Trời Lộng Lẫy', author: 'Nguyễn Ngọc Tư', category_id: 11, price: 98000, isbn12: '978604114011', desc: 'Những phận người bình dị nơi miệt vườn Nam Bộ.' },
    { title: 'Dế Mèn Phiêu Lưu Ký', author: 'Tô Hoài', category_id: 1, price: 75000, isbn12: '978604114012', desc: 'Cuộc phiêu lưu kỳ thú của chú Dế Mèn qua thế giới loài vật.' },
    { title: 'Số Đỏ', author: 'Vũ Trọng Phụng', category_id: 4, price: 92000, isbn12: '978604114013', desc: 'Tiểu thuyết trào phúng kinh điển của văn học hiện thực Việt Nam.' },
    { title: 'Tắt Đèn', author: 'Ngô Tất Tố', category_id: 4, price: 82000, isbn12: '978604114014', desc: 'Bức tranh hiện thực sâu sắc về nông thôn Việt Nam trước 1945.' },
    { title: 'Chí Phèo', author: 'Nam Cao', category_id: 11, price: 78000, isbn12: '978604114015', desc: 'Tuyển tập truyện ngắn hiện thực xuất sắc của nhà văn Nam Cao.' },
    { title: 'Tuổi Trẻ Đáng Giá Bao Nhiêu', author: 'Rosie Nguyễn', category_id: 3, price: 95000, isbn12: '978604114016', desc: 'Sách kỹ năng tự học, đọc sách và trải nghiệm cho người trẻ.' },
    { title: 'Tư Duy Nhanh Và Chậm', author: 'Daniel Kahneman', category_id: 2, price: 245000, isbn12: '978604114017', desc: 'Nghiên cứu kinh tế học hành vi và hai hệ thống tư duy của con người.' },
    { title: 'Cha Giàu Cha Nghèo', author: 'Robert Kiyosaki', category_id: 2, price: 140000, isbn12: '978604114018', desc: 'Bài học quản lý tài chính cá nhân và tư duy đầu tư.' },
    { title: 'Nhà Đầu Tư Thông Minh', author: 'Benjamin Graham', category_id: 2, price: 260000, isbn12: '978604114019', desc: 'Cẩm nang đầu tư giá trị trên thị trường chứng khoán.' },
    { title: 'Khởi Nghiệp Tinh Gọn', author: 'Eric Ries', category_id: 6, price: 175000, isbn12: '978604114020', desc: 'Phương pháp quản trị và phát triển sản phẩm khởi nghiệp hiện đại.' },
    { title: 'Từ Tốt Đến Vĩ Đại', author: 'Jim Collins', category_id: 6, price: 190000, isbn12: '978604114021', desc: 'Bí quyết giúp doanh nghiệp bứt phá và duy trì vị thế dẫn đầu.' },
    { title: 'Nguyên Lý Marketing', author: 'Philip Kotler', category_id: 7, price: 230000, isbn12: '978604114022', desc: 'Kiến thức nền tảng về chiến lược tiếp thị và nghiên cứu thị trường.' },
    { title: 'Lập Trình Python Cơ Bản', author: 'Minh Sang', category_id: 9, price: 168000, isbn12: '978604114023', desc: 'Giáo trình nhập môn lập trình Python dành cho người mới bắt đầu.' },
    { title: 'Cấu Trúc Dữ Liệu Và Giải Thuật', author: 'Minh Sang', category_id: 9, price: 195000, isbn12: '978604114024', desc: 'Các thuật toán cốt lõi trong khoa học máy tính và kỹ thuật phần mềm.' },
    { title: 'Trí Tuệ Nhân Tạo Hiện Đại', author: 'Minh Sang', category_id: 9, price: 220000, isbn12: '978604114025', desc: 'Tổng quan về học máy, thị giác máy tính và xử lý ngôn ngữ tự nhiên.' },
    { title: 'Hiểu Về Trái Tim', author: 'Minh Niệm', category_id: 13, price: 158000, isbn12: '978604114026', desc: 'Lắng nghe và thấu hiểu cảm xúc để chữa lành tâm lý.' },
];

async function ensureAuthor(name, transaction) {
    let author = await Author.findOne({ where: { author_name: name }, transaction });
    if (!author) {
        author = await Author.create({
            author_name: name,
            biography: `Tác giả ${name}`,
        }, { transaction });
    }
    return author;
}

async function seedEvalCatalog() {
    const transaction = await sequelize.transaction();
    try {
        // 1. Chuẩn hóa ISBN-13 hợp lệ (đạt checksum) và tác giả đúng cho 6 cuốn sách gốc
        const baseFixes = [
            { book_id: 1, isbn12: '978604107101', author: 'Nguyễn Nhật Ánh' },
            { book_id: 2, isbn12: '978604107102', author: 'Nguyễn Nhật Ánh' },
            { book_id: 4, isbn12: '978604107104', author: 'Paulo Coelho' },
            { book_id: 5, isbn12: '978604107105', author: 'Hector Malot' },
            { book_id: 6, isbn12: '978604107106', author: 'Tuế Kiến' },
            { book_id: 7, isbn12: '978604107107', author: 'Nguyên Phong' },
        ];
        for (const fix of baseFixes) {
            const book = await Book.findByPk(fix.book_id, { transaction });
            if (book) {
                const validIsbn = computeIsbn13(fix.isbn12);
                const author = await ensureAuthor(fix.author, transaction);
                await book.update({ isbn: validIsbn }, { transaction });
                await BookAuthor.destroy({ where: { book_id: book.book_id }, transaction });
                await BookAuthor.create({
                    book_id: book.book_id,
                    author_id: author.author_id,
                    role: 'author',
                }, { transaction });
            }
        }

        // 2. Nạp thêm 26 đầu sách để nâng tổng số lên 32 đầu sách thực nghiệm
        let createdCount = 0;
        for (const item of EVAL_CATALOG_BOOKS) {
            const validIsbn = computeIsbn13(item.isbn12);
            const author = await ensureAuthor(item.author, transaction);
            let book = await Book.findOne({ where: { title: item.title }, transaction });
            if (!book) {
                book = await Book.create({
                    title: item.title,
                    isbn: validIsbn,
                    cover_type: 'Bìa mềm',
                    price: item.price,
                    discount_percent: 10,
                    description: item.desc,
                    publication_year: 2024,
                    page_count: 280,
                    category_id: item.category_id,
                    is_active: true,
                }, { transaction });
                createdCount += 1;
            } else {
                await book.update({ isbn: validIsbn, is_active: true }, { transaction });
            }

            const hasAuthor = await BookAuthor.findOne({
                where: { book_id: book.book_id, author_id: author.author_id },
                transaction,
            });
            if (!hasAuthor) {
                await BookAuthor.create({
                    book_id: book.book_id,
                    author_id: author.author_id,
                    role: 'author',
                }, { transaction });
            }

            const inv = await Inventory.findOne({ where: { book_id: book.book_id }, transaction });
            if (!inv) {
                await Inventory.create({ book_id: book.book_id, stock_quantity: 25 }, { transaction });
            } else if (inv.stock_quantity <= 0) {
                await inv.update({ stock_quantity: 25 }, { transaction });
            }

            const primaryImg = await BookImage.findOne({
                where: { book_id: book.book_id, is_primary: true },
                transaction,
            });
            const expectedUrl = `/uploads/books/eval-cover-book-${book.book_id}.png`;
            if (!primaryImg) {
                await BookImage.create({
                    book_id: book.book_id,
                    image_url: expectedUrl,
                    is_primary: true,
                    embedding_status: 'pending',
                }, { transaction });
            }
        }

        // 3. Với 5 cuốn sách gốc (1, 2, 5, 6, 7) đang trỏ tới file ảnh cũ đã mất trên đĩa, cập nhật đường dẫn sang file bìa chuẩn
        for (const bid of [1, 2, 5, 6, 7]) {
            const pImg = await BookImage.findOne({
                where: { book_id: bid, is_primary: true },
                transaction,
            });
            if (pImg) {
                await pImg.update({
                    image_url: `/uploads/books/eval-cover-book-${bid}.png`,
                    embedding_status: 'pending',
                    embedding_vector: null,
                    image_hash: null,
                }, { transaction });
            }
        }

        await transaction.commit();

        const allActive = await Book.findAll({
            where: { is_active: true },
            include: [
                { model: Author, as: 'authors', attributes: ['author_name'], through: { attributes: [] } },
                { model: BookImage, as: 'images', where: { is_primary: true }, required: false },
            ],
            order: [['book_id', 'ASC']],
        });

        console.log(`Đã chuẩn bị danh mục thực nghiệm: ${allActive.length} đầu sách đang hoạt động (tạo mới ${createdCount} sách).`);
        return allActive.map(b => ({
            book_id: Number(b.book_id),
            title: b.title,
            isbn: b.isbn || '',
            category_id: Number(b.category_id),
            authors: (b.authors || []).map(a => a.author_name).join(', '),
            image_id: b.images?.[0]?.image_id || null,
            image_url: b.images?.[0]?.image_url || `/uploads/books/eval-cover-book-${b.book_id}.png`,
        }));
    } catch (error) {
        await transaction.rollback();
        throw error;
    }
}

if (require.main === module) {
    seedEvalCatalog()
        .then(list => {
            const fs = require('node:fs');
            const outPath = path.join(__dirname, '../../ai_service/dataset/catalog_books.json');
            fs.mkdirSync(path.dirname(outPath), { recursive: true });
            fs.writeFileSync(outPath, JSON.stringify(list, null, 2), 'utf8');
            console.log(`Đã xuất ${list.length} đầu sách ra ${outPath}`);
        })
        .catch(err => {
            console.error(err);
            process.exitCode = 1;
        })
        .finally(() => sequelize.close());
}

module.exports = { seedEvalCatalog, computeIsbn13 };
