import { createRouter, createWebHistory } from 'vue-router'
import { useAuthStore } from '@/stores/authStore'

// Layouts
import CustomerLayout from '@/layouts/CustomerLayout.vue'
import AdminLayout from '@/layouts/AdminLayout.vue'

// Views
import AdminFlashSaleView from '@/views/admin/FlashSaleView.vue'
import FlashSaleView from '@/views/customer/FlashSaleView.vue'
import HomeView from '@/views/customer/HomeView.vue'
import CustomerBookListView from '@/views/customer/BookListView.vue'
import BookDetailView from '@/views/customer/BookDetailView.vue'
import CartView from '@/views/customer/CartView.vue'
import CheckoutView from '@/views/customer/CheckoutView.vue'
import OrderTrackingView from '@/views/customer/OrderTrackingView.vue'
import DashboardView from '@/views/admin/DashboardView.vue'
import BookListView from '@/views/admin/BookListView.vue'
import BookFormView from '@/views/admin/BookFormView.vue'
import CategoryView from '@/views/admin/CategoryView.vue'
import AuthorView from '@/views/admin/AuthorView.vue'
import PublisherView from '@/views/admin/PublisherView.vue'
import SupplierView from '@/views/admin/SupplierView.vue'
import InventoryView from '@/views/admin/InventoryView.vue'
import StockReceiptListView from '@/views/admin/StockReceiptListView.vue'
import StockReceiptFormView from '@/views/admin/StockReceiptFormView.vue'
import OrderListView from '@/views/admin/OrderListView.vue'
import OrderDetailView from '@/views/admin/OrderDetailView.vue'
import AuthView from '@/views/auth/AuthView.vue'
import AdminLoginView from '@/views/auth/AdminLoginView.vue'

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    // --- CÁC TRANG AUTH KHÔNG CÓ LAYOUT ---
    { path: '/login', name: 'login', component: AuthView },
    { path: '/register', name: 'register', component: AuthView },
    { path: '/admin/login', name: 'admin-login', component: AdminLoginView },

    // --- CÁC TRANG CỦA KHÁCH HÀNG ---
    {
      path: '/',
      component: CustomerLayout,
      children: [
        { path: '', name: 'home', component: HomeView },
        { path: 'flash-sale', name: 'flash-sale', component: FlashSaleView },
        { path: 'books', name: 'customer-books', component: CustomerBookListView },
        { path: 'search-by-image', name: 'search-by-image', component: () => import('@/views/customer/SearchByImageView.vue') },
        { path: 'books/:id', name: 'book-detail', component: BookDetailView },
        { path: 'cart', name: 'cart', component: CartView, meta: { requiresAuth: true } },
        { path: 'checkout', name: 'checkout', component: CheckoutView, meta: { requiresAuth: true } },
        { path: 'payment/vnpay-return', name: 'vnpay-return', component: () => import('@/views/customer/PaymentResultView.vue'), meta: { requiresAuth: true } },
        { path: 'order-success', name: 'order-success', component: () => import('@/views/customer/OrderSuccessView.vue'), meta: { requiresAuth: true } },
        { path: 'orders', name: 'customer-orders', component: OrderTrackingView, meta: { requiresAuth: true } },
        { path: 'orders/:orderId', name: 'customer-order-detail', component: OrderTrackingView, meta: { requiresAuth: true } },
        { path: 'account', name: 'customer-account', component: () => import('@/views/customer/AccountView.vue'), meta: { requiresAuth: true } },
        { path: 'account/notifications', name: 'customer-notifications', component: () => import('@/views/customer/AccountView.vue'), meta: { requiresAuth: true } }
      ]
    },

    // --- CÁC TRANG QUẢN TRỊ NỘI BỘ (RBAC) ---
    {
      path: '/admin',
      component: AdminLayout,
      meta: { requiresAuth: true, requiresInternal: true },
      children: [
        { path: '', name: 'admin-dashboard', component: DashboardView, meta: { permission: 'dashboard.view' } },
        { path: 'support-chat', name: 'admin-support-chat', component: () => import('@/views/admin/SupportChatView.vue'), meta: { permission: 'support.chat' } },
        { path: 'profile', name: 'admin-profile', component: () => import('@/views/admin/AdminProfileView.vue') },
        { path: 'site-config', name: 'admin-site-config', component: () => import('@/views/admin/SiteConfigView.vue'), meta: { permission: 'system.config' } },
        { path: 'category-config', name: 'admin-category-config', component: () => import('@/views/admin/CategoryHomeConfigView.vue'), meta: { permission: 'system.config' } },
        { path: 'chat-knowledge', name: 'admin-chat-knowledge', component: () => import('@/views/admin/ChatKnowledgeView.vue'), meta: { permission: 'system.config' } },
        { path: 'books', name: 'admin-books', component: BookListView, meta: { permission: 'books.view' } },
        { path: 'books/reviews', name: 'admin-book-reviews', component: () => import('@/views/admin/BookReviewsView.vue'), meta: { permission: 'reviews.manage' } },
        { path: 'books/create', name: 'admin-books-create', component: BookFormView, meta: { permission: 'books.manage' } },
        { path: 'books/:id/edit', name: 'admin-books-edit', component: BookFormView, meta: { permission: 'books.manage' } },
        { path: 'categories', name: 'admin-categories', component: CategoryView, meta: { permission: 'books.manage' } },
        { path: 'authors', name: 'admin-authors', component: AuthorView, meta: { permission: 'books.manage' } },
        { path: 'publishers', name: 'admin-publishers', component: PublisherView, meta: { permission: 'books.manage' } },
        { path: 'inventory', name: 'admin-inventory', component: InventoryView, meta: { permission: 'inventory.view' } },
        { path: 'suppliers', name: 'admin-suppliers', component: SupplierView, meta: { permission: 'suppliers.manage' } },
        { path: 'stock-receipts', name: 'admin-stock-receipts', component: StockReceiptListView, meta: { permission: 'inventory.view' } },
        { path: 'stock-receipts/create', name: 'admin-stock-receipts-create', component: StockReceiptFormView, meta: { permission: 'stock_receipts.create' } },
        { path: 'orders', name: 'admin-orders', component: OrderListView, meta: { permission: 'orders.view' } },
        { path: 'orders/:id', name: 'admin-order-detail', component: OrderDetailView, meta: { permission: 'orders.view' } },
        { path: 'shipments', name: 'admin-shipments', component: OrderListView, meta: { permission: 'orders.view' } },
        {
          path: 'users',
          component: () => import('@/views/admin/UserView.vue'),
          meta: { permission: ['users.view_customers', 'users.manage'] },
          children: [
            { path: '', name: 'admin-users', redirect: { name: 'admin-customers' } },
            { path: 'customers', name: 'admin-customers', component: () => import('@/views/admin/CustomerAccountListView.vue') },
            { path: 'customers/:id', name: 'admin-customer-detail', component: () => import('@/views/admin/CustomerAccountDetailView.vue') },
            { path: 'staff', name: 'admin-staff', component: () => import('@/views/admin/StaffAccountListView.vue'), meta: { permission: 'users.manage' } },
            { path: 'staff/:id', name: 'admin-staff-detail', component: () => import('@/views/admin/StaffAccountDetailView.vue'), meta: { permission: 'users.manage' } },
            { path: ':id', name: 'admin-user-detail', redirect: to => ({ name: 'admin-customer-detail', params: { id: to.params.id }, query: to.query }) },
          ],
        },
        { path: 'flash-sales', name: 'admin-flash-sales', component: AdminFlashSaleView, meta: { permission: 'promotions.manage' } },
        { path: 'vouchers', name: 'admin-vouchers', component: () => import('@/views/admin/VoucherView.vue'), meta: { permission: 'promotions.manage' } },
        { path: 'membership-tiers', name: 'admin-membership-tiers', component: () => import('@/views/admin/MembershipView.vue'), meta: { permission: 'promotions.manage' } },
      ]
    }
  ]
})

function getDefaultAdminRoute(authStore) {
  if (authStore.hasPermission('dashboard.view')) {
    return { name: 'admin-dashboard' }
  }
  if (authStore.hasPermission('inventory.view')) {
    return { name: 'admin-inventory' }
  }
  return { name: 'admin-profile' }
}

// Navigation Guard
router.beforeEach((to, from, next) => {
  const authStore = useAuthStore()

  // Kiểm tra route cần đăng nhập
  if (to.meta.requiresAuth && !authStore.isLoggedIn) {
    if (to.meta.requiresInternal) {
      return next({ name: 'admin-login' })
    }
    return next({ name: 'login', query: { redirect: to.fullPath } })
  }

  // Kiểm tra route cần tài khoản nội bộ
  if (to.meta.requiresInternal && !authStore.isInternal) {
    return next({ name: 'admin-login' })
  }

  // Kiểm tra quyền chi tiết trên từng route con
  const requiredPerm = to.matched.map(r => r.meta?.permission).filter(Boolean).pop()
  if (requiredPerm) {
    const allowed = Array.isArray(requiredPerm)
      ? authStore.hasAnyPermission(...requiredPerm)
      : authStore.hasPermission(requiredPerm)
    if (!allowed) {
      const fallback = getDefaultAdminRoute(authStore)
      if (to.name === fallback.name) {
        return next()
      }
      return next(fallback)
    }
  }

  // Nếu đã đăng nhập mà cố vào lại trang login/register thì chặn
  if (authStore.isLoggedIn && (to.name === 'login' || to.name === 'register' || to.name === 'admin-login')) {
    if (authStore.isInternal) {
      return next(getDefaultAdminRoute(authStore))
    }
    return next({ name: 'home' })
  }

  next()
})

export default router
