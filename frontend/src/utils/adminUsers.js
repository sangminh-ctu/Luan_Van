export const userRoles = { admin: 'Quản trị viên', customer: 'Khách hàng' }
export const userStatuses = { active: 'Đang hoạt động', locked: 'Đã khóa' }
export const userStatusClass = {
  active: 'text-bg-success',
  locked: 'text-bg-danger',
}

const dateFormatter = new Intl.DateTimeFormat('vi-VN', {
  dateStyle: 'short',
  timeStyle: 'short',
  timeZone: 'Asia/Ho_Chi_Minh',
})

export const formatUserDate = value => value ? dateFormatter.format(new Date(value)) : '—'
