export const userRoles = {
  admin: 'Quản trị viên',
  manager: 'Quản lý cửa hàng',
  warehouse_staff: 'Nhân viên kho',
  customer: 'Khách hàng',
}

export const internalRoles = {
  admin: 'Quản trị viên',
  manager: 'Quản lý cửa hàng',
  warehouse_staff: 'Nhân viên kho',
}

export const staffRoles = {
  manager: 'Quản lý cửa hàng',
  warehouse_staff: 'Nhân viên kho',
}

export const userRoleClass = {
  admin: 'bg-danger-subtle text-danger border border-danger-subtle',
  manager: 'bg-primary-subtle text-primary border border-primary-subtle',
  warehouse_staff: 'bg-success-subtle text-success border border-success-subtle',
  customer: 'bg-light text-secondary border',
}

export const userStatuses = {
  active: 'Đang hoạt động',
  locked: 'Đã khóa',
}

export const userStatusClass = {
  active: 'text-bg-success',
  locked: 'text-bg-danger',
}

export const auditActionLabels = {
  created_staff: 'Tạo tài khoản nhân sự',
  role_changed: 'Thay đổi vai trò',
  password_reset: 'Đặt lại mật khẩu',
  locked: 'Khóa tài khoản',
  unlocked: 'Mở khóa tài khoản',
}

export const ROLE_PERMISSIONS = {
  admin: [
    'dashboard.view',
    'users.view_customers',
    'users.manage',
    'system.config',
    'books.view',
    'books.manage',
    'reviews.manage',
    'support.chat',
    'orders.view',
    'orders.manage',
    'promotions.manage',
    'inventory.view',
    'suppliers.manage',
    'stock_receipts.create',
    'stock_receipts.cancel',
    'stock_receipts.approve',
  ],
  manager: [
    'dashboard.view',
    'users.view_customers',
    'books.view',
    'books.manage',
    'reviews.manage',
    'support.chat',
    'orders.view',
    'orders.manage',
    'promotions.manage',
    'inventory.view',
    'stock_receipts.cancel',
    'stock_receipts.approve',
  ],
  warehouse_staff: [
    'books.view',
    'orders.view',
    'inventory.view',
    'suppliers.manage',
    'stock_receipts.create',
    'stock_receipts.cancel',
  ],
  customer: [],
}

export const permissionLabels = {
  'dashboard.view': { label: 'Xem tổng quan', group: 'Hệ thống' },
  'users.view_customers': { label: 'Tra cứu tài khoản khách hàng', group: 'Người dùng' },
  'users.manage': { label: 'Quản lý nhân viên, phân quyền & khóa tài khoản', group: 'Người dùng' },
  'system.config': { label: 'Cấu hình giao diện, danh mục & tài liệu chatbot', group: 'Hệ thống' },
  'books.view': { label: 'Xem danh sách sách', group: 'Sản phẩm' },
  'books.manage': { label: 'Thêm, sửa, xóa sách, thể loại, tác giả, NXB', group: 'Sản phẩm' },
  'reviews.manage': { label: 'Quản lý đánh giá sản phẩm', group: 'Sản phẩm' },
  'support.chat': { label: 'Tư vấn & hỗ trợ khách hàng trực tuyến', group: 'Người dùng' },
  'orders.view': { label: 'Xem danh sách & chi tiết đơn hàng', group: 'Đơn hàng' },
  'orders.manage': { label: 'Xác nhận, xử lý & cập nhật trạng thái đơn hàng', group: 'Đơn hàng' },
  'promotions.manage': { label: 'Quản lý Flash Sale, mã giảm giá & hạng thành viên', group: 'Khuyến mãi' },
  'inventory.view': { label: 'Xem tồn kho & danh sách phiếu nhập kho', group: 'Kho hàng' },
  'suppliers.manage': { label: 'Quản lý nhà cung cấp', group: 'Kho hàng' },
  'stock_receipts.create': { label: 'Lập phiếu nhập kho', group: 'Kho hàng' },
  'stock_receipts.cancel': { label: 'Hủy phiếu nhập kho chờ duyệt', group: 'Kho hàng' },
  'stock_receipts.approve': { label: 'Duyệt & hoàn tất phiếu nhập kho', group: 'Kho hàng' },
}

export function getPermissionsForRole(role) {
  return ROLE_PERMISSIONS[role] || []
}

const dateFormatter = new Intl.DateTimeFormat('vi-VN', {
  dateStyle: 'short',
  timeStyle: 'short',
  timeZone: 'Asia/Ho_Chi_Minh',
})

export const formatUserDate = (value) => (value ? dateFormatter.format(new Date(value)) : '—')
