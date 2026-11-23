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
        { path: 'orders', name: 'customer-orders', component: OrderTrackingView, meta: { requiresAuth: true } },
        { path: 'orders/:orderId', name: 'customer-order-detail', component: OrderTrackingView, meta: { requiresAuth: true } },
        { path: 'account', name: 'customer-account', component: () => import('@/views/customer/AccountView.vue'), meta: { requiresAuth: true } },
        { path: 'account/notifications', name: 'customer-notifications', component: () => import('@/views/customer/AccountView.vue'), meta: { requiresAuth: true } }
      ]
    },

    // --- CÁC TRANG CỦA ADMIN ---
    {
      path: '/admin',
      component: AdminLayout,
      meta: { requiresAuth: true, requiresAdmin: true },
      children: [
        { path: '', name: 'admin-dashboard', component: DashboardView },
        { path: 'site-config', name: 'admin-site-config', component: () => import('@/views/admin/SiteConfigView.vue') },
        { path: 'category-config', name: 'admin-category-config', component: () => import('@/views/admin/CategoryHomeConfigView.vue') },
        { path: 'chat-knowledge', name: 'admin-chat-knowledge', component: () => import('@/views/admin/ChatKnowledgeView.vue') },
        { path: 'books', name: 'admin-books', component: BookListView },
        { path: 'books/reviews', name: 'admin-book-reviews', component: () => import('@/views/admin/BookReviewsView.vue') },
        { path: 'books/create', name: 'admin-books-create', component: BookFormView },
        { path: 'books/:id/edit', name: 'admin-books-edit', component: BookFormView },
        { path: 'categories', name: 'admin-categories', component: CategoryView },
        { path: 'authors', name: 'admin-authors', component: AuthorView },
        { path: 'publishers', name: 'admin-publishers', component: PublisherView },
        { path: 'inventory', name: 'admin-inventory', component: InventoryView },
        { path: 'suppliers', name: 'admin-suppliers', component: SupplierView },
        { path: 'stock-receipts', name: 'admin-stock-receipts', component: StockReceiptListView },
        { path: 'stock-receipts/create', name: 'admin-stock-receipts-create', component: StockReceiptFormView },
        { path: 'orders', name: 'admin-orders', component: OrderListView },
        { path: 'orders/:id', name: 'admin-order-detail', component: OrderDetailView },
        { path: 'shipments', name: 'admin-shipments', component: OrderListView },
        {
          path: 'users',
          component: () => import('@/views/admin/UserView.vue'),
          children: [
            { path: '', name: 'admin-users', component: () => import('@/views/admin/UserListView.vue') },
            { path: ':id', name: 'admin-user-detail', component: () => import('@/views/admin/UserDetailView.vue') },
          ],
        },
        { path: 'flash-sales', name: 'admin-flash-sales', component: AdminFlashSaleView },
        { path: 'vouchers', name: 'admin-vouchers', component: () => import('@/views/admin/VoucherView.vue') },
        { path: 'membership-tiers', name: 'admin-membership-tiers', component: () => import('@/views/admin/MembershipView.vue') },
      ]
    }
  ]
})

// Navigation Guard
router.beforeEach((to, from, next) => {
  const authStore = useAuthStore()

  // Kiểm tra route cần đăng nhập
  if (to.meta.requiresAuth && !authStore.isLoggedIn) {
    if (to.meta.requiresAdmin) {
      return next({ name: 'admin-login' })
    }
    return next({ name: 'login', query: { redirect: to.fullPath } })
  }

  // Kiểm tra route cần quyền admin
  if (to.meta.requiresAdmin && !authStore.isAdmin) {
    return next({ name: 'admin-login' })
  }

  // Nếu đã đăng nhập mà cố vào lại trang login/register thì chặn
  if (authStore.isLoggedIn && (to.name === 'login' || to.name === 'register' || to.name === 'admin-login')) {
    if (authStore.isAdmin) {
      return next({ name: 'admin-dashboard' })
    }
    return next({ name: 'home' })
  }

  next()
})

export default router
