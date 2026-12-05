const ROLES = Object.freeze({
    ADMIN: 'admin',
    MANAGER: 'manager',
    WAREHOUSE_STAFF: 'warehouse_staff',
    CUSTOMER: 'customer'
});

const STAFF_ROLES = Object.freeze([
    ROLES.MANAGER,
    ROLES.WAREHOUSE_STAFF
]);

const INTERNAL_ROLES = Object.freeze([
    ROLES.ADMIN,
    ...STAFF_ROLES
]);

const ALL_ROLES = Object.freeze([
    ROLES.CUSTOMER,
    ...INTERNAL_ROLES
]);

const ROLE_PERMISSIONS = Object.freeze({
    [ROLES.ADMIN]: Object.freeze([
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
        'stock_receipts.approve'
    ]),
    [ROLES.MANAGER]: Object.freeze([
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
        'stock_receipts.approve'
    ]),
    [ROLES.WAREHOUSE_STAFF]: Object.freeze([
        'books.view',
        'orders.view',
        'inventory.view',
        'suppliers.manage',
        'stock_receipts.create',
        'stock_receipts.cancel'
    ]),
    [ROLES.CUSTOMER]: Object.freeze([])
});

function isStaffRole(role) {
    return STAFF_ROLES.includes(role);
}

function isInternalRole(role) {
    return INTERNAL_ROLES.includes(role);
}

function getPermissionsForRole(role) {
    return ROLE_PERMISSIONS[role] ? [...ROLE_PERMISSIONS[role]] : [];
}

function hasPermission(role, permission) {
    const perms = ROLE_PERMISSIONS[role];
    return Array.isArray(perms) && perms.includes(permission);
}

function hasAnyPermission(role, permissions = []) {
    return permissions.some(p => hasPermission(role, p));
}

module.exports = {
    ROLES,
    STAFF_ROLES,
    INTERNAL_ROLES,
    ALL_ROLES,
    ROLE_PERMISSIONS,
    isStaffRole,
    isInternalRole,
    getPermissionsForRole,
    hasPermission,
    hasAnyPermission
};
