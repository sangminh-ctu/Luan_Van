const blank = (value) => value === '' || value === null || value === undefined
const amount = (value) =>
  !blank(value) && /^\d+(\.\d{1,2})?$/.test(String(value)) && Number(value) <= 9999999999.99
const money = (value) => Number(value).toLocaleString('vi-VN') + 'đ'
const canonicalDate = (value) => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(value))
    return null
  const canonical = value.length === 16 ? value + ':00' : value
  const date = new Date(canonical + 'Z')
  return Number.isFinite(date.getTime()) &&
    date.toISOString().slice(0, 19) === canonical &&
    Number(value.slice(0, 4)) >= 2000
    ? canonical
    : null
}

export function validateVoucherForm(form, context, now) {
  const errors = {}
  if (
    !/^\d+$/.test(String(form.per_user_limit)) ||
    Number(form.per_user_limit) < 1 ||
    Number(form.per_user_limit) > 2147483647
  )
    errors.per_user_limit = 'Vui lòng nhập số lượt nguyên từ 1 trở lên.'
  else if (context.historyLocked && Number(form.per_user_limit) < context.originalPerUserLimit)
    errors.per_user_limit = `Mã đã có lịch sử sử dụng. Lượt mỗi tài khoản phải từ ${context.originalPerUserLimit} trở lên.`
  const code = String(form.code ?? '').trim()
  if (!code) errors.code = 'Vui lòng nhập mã giảm giá.'
  else if (!/^[A-Za-z0-9_-]{1,50}$/.test(code))
    errors.code = 'Mã tối đa 50 ký tự, chỉ gồm chữ không dấu, số, dấu - hoặc _.'
  if (!['percent', 'fixed_amount'].includes(form.discount_type))
    errors.discount_type = 'Vui lòng chọn loại giảm giá.'
  if (blank(form.min_order_value) || !/^\d+(\.\d{1,2})?$/.test(String(form.min_order_value)))
    errors.min_order_value = 'Vui lòng nhập đơn tối thiểu hợp lệ (từ 0đ trở lên).'
  else if (Number(form.min_order_value) > 9999999999.99)
    errors.min_order_value = 'Đơn tối thiểu vượt quá giới hạn cho phép.'
  if (blank(form.discount_value) || !/^\d+(\.\d{1,2})?$/.test(String(form.discount_value)) || Number(form.discount_value) <= 0)
    errors.discount_value = 'Vui lòng nhập giá trị giảm lớn hơn 0.'
  else if (Number(form.discount_value) > 9999999999.99)
    errors.discount_value = 'Giá trị giảm vượt quá giới hạn cho phép.'
  else if (form.discount_type === 'percent' && Number(form.discount_value) > 100)
    errors.discount_value = 'Phần trăm giảm phải nằm trong khoảng 1% – 100%.'
  else if (
    form.discount_type === 'fixed_amount' &&
    !errors.min_order_value &&
    Number(form.discount_value) > Number(form.min_order_value)
  )
    errors.discount_value = `Số tiền giảm không được vượt đơn tối thiểu (${money(form.min_order_value)}).`
  if (form.discount_type === 'percent' && !blank(form.max_discount_amount)) {
    if (!/^\d+(\.\d{1,2})?$/.test(String(form.max_discount_amount)) || Number(form.max_discount_amount) <= 0)
      errors.max_discount_amount = 'Vui lòng nhập mức giảm tối đa lớn hơn 0, hoặc để trống.'
    else if (Number(form.max_discount_amount) > 9999999999.99)
      errors.max_discount_amount = 'Mức giảm tối đa vượt quá giới hạn cho phép.'
    else if (
      !errors.min_order_value &&
      Number(form.max_discount_amount) > Number(form.min_order_value)
    )
      errors.max_discount_amount = `Giảm tối đa không được vượt đơn tối thiểu (${money(form.min_order_value)}).`
  }
  if (!blank(form.usage_limit)) {
    if (
      !/^\d+$/.test(String(form.usage_limit)) ||
      Number(form.usage_limit) < 1 ||
      Number(form.usage_limit) > 2147483647
    )
      errors.usage_limit = 'Vui lòng nhập số lượt nguyên từ 1 trở lên, hoặc để trống.'
    else if (Number(form.usage_limit) < context.minimumLimit)
      errors.usage_limit = `Giới hạn phải từ ${context.minimumLimit} lượt trở lên vì mã đã có lượt dùng.`
  }
  const start = form.start_now ? now : canonicalDate(form.start_date)
  const end = canonicalDate(form.end_date)
  if (!start) errors.start_date = 'Vui lòng chọn thời gian bắt đầu hợp lệ.'
  else if (!form.start_now && start !== context.originalStart && start < now)
    errors.start_date =
      'Thời gian bắt đầu phải từ hiện tại trở đi (hoặc chọn "Áp dụng ngay khi lưu").'
  if (!end) errors.end_date = 'Vui lòng chọn thời gian kết thúc hợp lệ.'
  else if (end !== context.originalEnd && end <= now)
    errors.end_date = 'Thời gian kết thúc phải lớn hơn hiện tại.'
  else if (start && end <= start)
    errors.end_date = 'Thời gian kết thúc phải sau thời gian bắt đầu.'
  else if (context.historyLocked && end < context.originalEnd)
    errors.end_date = 'Mã đã có lịch sử sử dụng. Chỉ được giữ nguyên hoặc gia hạn ngày kết thúc.'
  if (!['active', 'disabled', 'expired'].includes(form.status))
    errors.status = 'Vui lòng chọn trạng thái hợp lệ.'
  return errors
}
