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
    'orders.view',
    'orders.manage',
    'promotions.manage',
    'inventory.view',
    'stock_receipts.cancel',
    'stock_receipts.approve',
  ],
  warehouse_staff: [
    'dashboard.view',
    'books.view',
    'orders.view',
    'inventory.view',
    'suppliers.manage',
    'stock_receipts.create',
    'stock_receipts.cancel',
  ],
  customer: [],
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
