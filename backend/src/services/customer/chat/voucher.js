const { normalize, readAmount } = require('./fallback-parser');
const { formatPrice } = require('./answer');
const { respond, carriedContext } = require('./context');

const MAX_VOUCHERS = 6;

const VOUCHER_TERM = /\b(voucher|ma giam gia|ma khuyen mai|ma uu dai|coupon)\b/;
const VOUCHER_POLICY_SIGNALS = /\b(chinh sach|quy dinh|dieu kien|hoan voucher|hoan ma|huy don|dung chung|nhieu voucher|nhieu ma|cung luc|nhieu lan|cach nhap|cach dung|cach su dung|cach ap dung|tai sao|vi sao|khong ap dung duoc|bi loi|loi ma|tinh nhu the nao|tinh the nao)\b/;
const VOUCHER_LOOKUP_SIGNALS = /\b(nao|hien tai|hien co|hom nay|dang co|dang dung|dang su dung|su dung duoc|dung duoc|ap dung duoc|xem|danh sach|liet ke|goi y|tim|cho minh|cho toi|cho em|san|co khong|khong|don)\b/;

function isVoucherLookupQuestion(text) {
    const q = normalize(text);
    if (!VOUCHER_TERM.test(q)) return false;
    if (VOUCHER_POLICY_SIGNALS.test(q)) return false;
    if (VOUCHER_LOOKUP_SIGNALS.test(q)) return true;
    // Câu ngắn kiểu "voucher", "mã giảm giá", "voucher của tôi"
    return q.split(' ').length <= 5;
}

function extractOrderAmount(message) {
    const text = String(message || '').toLowerCase().normalize('NFD')
        .replace(/\p{M}/gu, '').replace(/đ/g, 'd').replace(/\s+/g, ' ');
    const match = text.match(/\b(?:don(?: hang)?|gio(?: hang)?|mua|tong(?: tien)?|hoa don)\s*(?:hang\s+)?(?:tam|khoang|tu|tri gia|gia)?\s*([0-9][0-9.,\s]*(?:k|nghin|ngan|trieu|dong|d)?|[a-z]+(?:\s+[a-z]+){0,5}\s+(?:nghin|ngan|trieu))/);
    if (!match) return undefined;
    const value = readAmount(match[1].trim());
    return Number.isSafeInteger(value) && value > 0 ? value : undefined;
}

function formatDateVi(iso) {
    if (!iso || typeof iso !== 'string') return '';
    const match = iso.match(/^(\d{4})-(\d{2})-(\d{2})/);
    return match ? `${match[3]}/${match[2]}/${match[1]}` : '';
}

function toVoucherCard(voucher) {
    return {
        id: voucher.voucher_id ?? voucher.id ?? voucher.code,
        code: voucher.code,
        discountType: voucher.discount_type,
        discountValue: Number(voucher.discount_value || 0),
        maxDiscountAmount: voucher.max_discount_amount === null || voucher.max_discount_amount === undefined
            ? null
            : Number(voucher.max_discount_amount),
        minOrderValue: Number(voucher.min_order_value || 0),
        endDate: voucher.end_date || null,
        userRemainingUses: typeof voucher.user_remaining_uses === 'number' ? voucher.user_remaining_uses : null,
        minTierName: voucher.min_tier_name || null,
    };
}

function describeVoucherLine(card) {
    const discountText = card.discountType === 'percent'
        ? `giảm **${card.discountValue}%**${card.maxDiscountAmount ? ` (tối đa ${formatPrice(card.maxDiscountAmount)})` : ''}`
        : `giảm **${formatPrice(card.discountValue)}**`;
    const parts = [`**${card.code}**: ${discountText}`];
    if (card.minOrderValue > 0) parts.push(`đơn từ ${formatPrice(card.minOrderValue)}`);
    const endText = formatDateVi(card.endDate);
    if (endText) parts.push(`HSD ${endText}`);
    if (typeof card.userRemainingUses === 'number') parts.push(`còn ${card.userRemainingUses} lượt`);
    return `- ${parts.join(' · ')}`;
}

async function defaultLoadVouchers(userId) {
    const voucherService = require('../../voucher.service');
    return userId ? voucherService.customerOffers(userId) : voucherService.publicOffers();
}

async function answerVoucherLookup({ message, userId = null, previous = {}, loadVouchers = defaultLoadVouchers }) {
    const orderAmount = extractOrderAmount(message);
    const data = await loadVouchers(userId);
    const rawList = Array.isArray(data?.vouchers) ? data.vouchers : [];
    const tierName = data?.membership?.current_tier?.tier_name || null;

    // Phương án 1: chỉ giữ các voucher người dùng hiện tại thực sự dùng được (ẩn mã hạng cao hơn)
    const eligibleAll = rawList.filter(v => {
        if (v.eligible === false || v.access_status === 'tier_locked') return false;
        if (!userId && v.min_tier_id !== null && v.min_tier_id !== undefined) return false;
        return true;
    });

    const matched = orderAmount !== undefined
        ? eligibleAll.filter(v => Number(v.min_order_value || 0) <= orderAmount)
        : eligibleAll;

    const cards = matched.slice(0, MAX_VOUCHERS).map(toVoucherCard);
    const baseSuggestions = [
        { label: 'Sách đang giảm giá', message: 'Có cuốn nào đang giảm giá không?' },
        { label: 'Chính sách voucher', message: 'Chính sách voucher như thế nào?' },
    ];

    if (!cards.length) {
        if (orderAmount !== undefined && eligibleAll.length > 0) {
            const minRequired = Math.min(...eligibleAll.map(v => Number(v.min_order_value || 0)));
            const reply = `Hiện chưa có mã giảm giá nào áp dụng cho đơn **${formatPrice(orderAmount)}**. `
                + `Tuy nhiên bạn đang có **${eligibleAll.length} mã** áp dụng cho đơn từ **${formatPrice(minRequired)}** trở lên.`;
            const result = respond(reply, 'template', 'voucher_lookup', [], carriedContext(previous));
            return {
                ...result,
                vouchers: [],
                suggestions: [
                    { label: 'Xem tất cả voucher', message: 'Có voucher nào đang sử dụng được không?' },
                    ...baseSuggestions.slice(0, 1),
                ],
            };
        }

        const reply = userId
            ? 'Hiện tài khoản của bạn chưa có mã giảm giá nào đang khả dụng. Bạn có thể tham khảo các đầu sách đang giảm giá trực tiếp tại nhà sách nhé!'
            : 'Hiện chưa có mã giảm giá công khai nào đang áp dụng. Bạn hãy đăng nhập để kiểm tra ưu đãi riêng theo hạng thành viên hoặc xem các đầu sách đang giảm giá nhé!';
        const result = respond(reply, 'template', 'voucher_lookup', [], carriedContext(previous));
        return { ...result, vouchers: [], suggestions: baseSuggestions };
    }

    const orderText = orderAmount !== undefined ? ` cho đơn **${formatPrice(orderAmount)}**` : '';
    const tierText = userId && tierName ? ` (hạng **${tierName}**)` : '';
    const header = userId
        ? `Hiện tài khoản của bạn${tierText} có **${matched.length} mã giảm giá** đang dùng được${orderText}:`
        : `Hiện nhà sách có **${matched.length} mã giảm giá công khai** đang áp dụng${orderText}:`;

    const lines = [header, '', ...cards.map(describeVoucherLine)];
    if (matched.length > cards.length) {
        lines.push('', `*(Đang hiển thị ${cards.length}/${matched.length} mã sắp hết hạn sớm nhất.)*`);
    }
    if (!userId) {
        lines.push('', 'Bạn có thể đăng nhập để xem thêm mã ưu đãi theo hạng thành viên nhé!');
    }

    const result = respond(lines.join('\n'), 'template', 'voucher_lookup', [], carriedContext(previous));
    return {
        ...result,
        vouchers: cards,
        suggestions: baseSuggestions,
    };
}

module.exports = {
    isVoucherLookupQuestion,
    extractOrderAmount,
    answerVoucherLookup,
    defaultLoadVouchers,
};
