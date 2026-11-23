<template>
  <div class="d-flex flex-column flex-shrink-0 p-3 bg-white border-end shadow-sm h-100" style="width: 280px; overflow-y: auto;">
    
    <!-- Logo -->
    <router-link to="/admin" class="d-flex align-items-center mb-3 mb-md-0 me-md-auto link-dark text-decoration-none px-2">
      <i class="bi bi-book-half fs-4 text-primary me-2"></i>
      <span class="fs-5 fw-bold text-primary">BookStore</span>
    </router-link>
    <hr>
    
    <!-- Menu -->
    <ul class="nav nav-pills flex-column mb-auto">
      
      <!-- Tổng quan -->
      <li class="nav-item mb-1">
        <router-link to="/admin" class="nav-link text-dark custom-nav-link" exact-active-class="active shadow-sm text-white">
          <i class="bi bi-speedometer2 me-2"></i> Tổng quan
        </router-link>
      </li>
      
      <!-- Quản lý sách -->
      <li class="nav-item mb-1">
        <a class="nav-link text-dark d-flex justify-content-between align-items-center custom-nav-link" href="#" @click.prevent="openMenu.books = !openMenu.books">
          <span><i class="bi bi-journal-text me-2"></i> Quản lý sách</span>
          <i class="bi" :class="openMenu.books ? 'bi-chevron-down' : 'bi-chevron-right'" style="font-size: 12px;"></i>
        </a>
        <ul class="nav flex-column ms-3 mt-1" v-show="openMenu.books">
          <li class="nav-item"><router-link to="/admin/books" class="nav-link text-muted py-2 small" active-class="text-primary fw-bold bg-light"><i class="bi bi-dash me-1"></i> Danh sách sách</router-link></li>
          <li class="nav-item"><router-link to="/admin/books/reviews" class="nav-link text-muted py-2 small" active-class="text-primary fw-bold bg-light"><i class="bi bi-dash me-1"></i> Đánh giá sách</router-link></li>
          <li class="nav-item"><router-link to="/admin/categories" class="nav-link text-muted py-2 small" active-class="text-primary fw-bold bg-light"><i class="bi bi-dash me-1"></i> Thể loại</router-link></li>
          <li class="nav-item"><router-link to="/admin/authors" class="nav-link text-muted py-2 small" active-class="text-primary fw-bold bg-light"><i class="bi bi-dash me-1"></i> Tác giả</router-link></li>
          <li class="nav-item"><router-link to="/admin/publishers" class="nav-link text-muted py-2 small" active-class="text-primary fw-bold bg-light"><i class="bi bi-dash me-1"></i> Nhà xuất bản</router-link></li>
        </ul>
      </li>

      <!-- Quản lý kho -->
      <li class="nav-item mb-1">
        <a class="nav-link text-dark d-flex justify-content-between align-items-center custom-nav-link" href="#" @click.prevent="openMenu.inventory = !openMenu.inventory">
          <span><i class="bi bi-box-seam me-2"></i> Quản lý kho</span>
          <i class="bi" :class="openMenu.inventory ? 'bi-chevron-down' : 'bi-chevron-right'" style="font-size: 12px;"></i>
        </a>
        <ul class="nav flex-column ms-3 mt-1" v-show="openMenu.inventory">
          <li class="nav-item"><router-link to="/admin/inventory" class="nav-link text-muted py-2 small" active-class="text-primary fw-bold bg-light"><i class="bi bi-dash me-1"></i> Tồn kho</router-link></li>
          <li class="nav-item"><router-link to="/admin/stock-receipts" class="nav-link text-muted py-2 small" active-class="text-primary fw-bold bg-light"><i class="bi bi-dash me-1"></i> Phiếu nhập kho</router-link></li>
          <li class="nav-item"><router-link to="/admin/suppliers" class="nav-link text-muted py-2 small" active-class="text-primary fw-bold bg-light"><i class="bi bi-dash me-1"></i> Nhà cung cấp</router-link></li>
        </ul>
      </li>

      <!-- Quản lý đơn hàng -->
      <li class="nav-item mb-1">
        <a class="nav-link text-dark d-flex justify-content-between align-items-center custom-nav-link" href="#" @click.prevent="openMenu.orders = !openMenu.orders">
          <span><i class="bi bi-cart3 me-2"></i> Quản lý đơn hàng</span>
          <i class="bi" :class="openMenu.orders ? 'bi-chevron-down' : 'bi-chevron-right'" style="font-size: 12px;"></i>
        </a>
        <ul class="nav flex-column ms-3 mt-1" v-show="openMenu.orders">
          <li class="nav-item"><router-link to="/admin/orders" class="nav-link text-muted py-2 small" active-class="text-primary fw-bold bg-light"><i class="bi bi-dash me-1"></i> Đơn hàng</router-link></li>
          <li class="nav-item"><router-link to="/admin/shipments" class="nav-link text-muted py-2 small" active-class="text-primary fw-bold bg-light"><i class="bi bi-dash me-1"></i> Vận chuyển</router-link></li>
        </ul>
      </li>

      <!-- Người dùng -->
      <li class="nav-item mb-1">
        <router-link to="/admin/users" class="nav-link text-dark custom-nav-link" active-class="active shadow-sm text-white">
          <i class="bi bi-people me-2"></i> Người dùng
        </router-link>
      </li>
      
      <!-- Khuyến mãi -->
      <li class="nav-item mb-1">
        <a href="#" class="nav-link text-dark d-flex justify-content-between align-items-center custom-nav-link" @click.prevent="openMenu.promotions = !openMenu.promotions">
          <span><i class="bi bi-ticket-perforated me-2"></i> Khuyến mãi</span>
          <i class="bi" :class="openMenu.promotions ? 'bi-chevron-down' : 'bi-chevron-right'"></i>
        </a>
        <ul v-show="openMenu.promotions" class="nav flex-column ms-3 mt-1">
          <li><router-link to="/admin/membership-tiers" class="nav-link text-muted py-2 small" active-class="text-primary fw-bold bg-light"><i class="bi bi-award me-1"></i>Hạng thành viên</router-link></li>
          <li><router-link to="/admin/vouchers" class="nav-link text-muted py-2 small" active-class="text-primary fw-bold bg-light"><i class="bi bi-dash me-1"></i>Mã giảm giá</router-link></li>
          <li><router-link to="/admin/flash-sales" class="nav-link text-muted py-2 small" active-class="text-primary fw-bold bg-light"><i class="bi bi-lightning-charge me-1"></i>Flash Sale</router-link></li>
        </ul>
      </li>
      <li class="nav-item mb-1">
        <button type="button" class="nav-link text-dark d-flex justify-content-between align-items-center custom-nav-link w-100 border-0 bg-transparent" :aria-expanded="openMenu.settings" aria-controls="admin-settings-menu" @click="openMenu.settings = !openMenu.settings">
          <span><i class="bi bi-gear me-2"></i> Quản lý cấu hình</span>
          <i class="bi" :class="openMenu.settings ? 'bi-chevron-down' : 'bi-chevron-right'" style="font-size: 12px;"></i>
        </button>
        <ul id="admin-settings-menu" class="nav flex-column ms-3 mt-1" v-show="openMenu.settings">
          <li class="nav-item"><router-link to="/admin/site-config" class="nav-link text-muted py-2 small" active-class="text-primary fw-bold bg-light">Sách theo tháng<i class="bi bi-dash me-1"></i></router-link></li>
          <li class="nav-item"><router-link to="/admin/category-config" class="nav-link text-muted py-2 small" active-class="text-primary fw-bold bg-light"><i class="bi bi-grid me-1"></i>Danh mục trang chủ</router-link></li>
          <li class="nav-item"><router-link to="/admin/chat-knowledge" class="nav-link text-muted py-2 small" active-class="text-primary fw-bold bg-light">Tài liệu chatbot</router-link></li>
        </ul>
      </li>
    </ul>
    
    <hr>
    
    <!-- User Profile & Logout -->
    <div class="dropdown">
      <a href="#" class="d-flex align-items-center link-dark text-decoration-none dropdown-toggle px-2" id="dropdownAdmin" data-bs-toggle="dropdown" aria-expanded="false">
        <img src="https://ui-avatars.com/api/?name=Admin&background=0D8ABC&color=fff" alt="" width="35" height="35" class="rounded-circle me-2 shadow-sm">
        <div class="d-flex flex-column">
          <strong class="text-truncate" style="max-width: 140px; font-size: 14px;">{{ authStore.user?.full_name || 'Quản trị viên' }}</strong>
          <small class="text-muted" style="font-size: 11px;">Admin System</small>
        </div>
      </a>
      <ul class="dropdown-menu text-small shadow border-0" aria-labelledby="dropdownAdmin">
        <li><a class="dropdown-item" href="#"><i class="bi bi-gear me-2 text-muted"></i> Cài đặt</a></li>
        <li><a class="dropdown-item" href="#"><i class="bi bi-person me-2 text-muted"></i> Hồ sơ</a></li>
        <li><hr class="dropdown-divider"></li>
        <li><a class="dropdown-item text-danger fw-bold" href="#" @click.prevent="authStore.logout"><i class="bi bi-box-arrow-right me-2"></i> Đăng xuất</a></li>
      </ul>
    </div>
  </div>
</template>

<script setup>
import { reactive, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useAuthStore } from '@/stores/authStore'

const authStore = useAuthStore()
const route = useRoute()

// Quản lý trạng thái mở/đóng của các menu con
const openMenu = reactive({
  promotions: false,
  books: false,
  inventory: false,
  orders: false,
  settings: false
})

// Tự động mở menu con nếu đang truy cập vào trang thuộc nhóm đó
watch(() => route.path, (newPath) => {
  if (newPath.startsWith('/admin/membership-tiers') || newPath.startsWith('/admin/flash-sales') || newPath.startsWith('/admin/vouchers')) openMenu.promotions = true
  if (newPath.startsWith('/admin/books') || ['/admin/categories', '/admin/authors', '/admin/publishers'].includes(newPath)) openMenu.books = true
  if (['/admin/inventory', '/admin/suppliers'].includes(newPath) || newPath.startsWith('/admin/stock-receipts')) openMenu.inventory = true
  if (newPath.startsWith('/admin/orders') || newPath.startsWith('/admin/shipments')) openMenu.orders = true
  if (newPath.startsWith('/admin/site-config') || newPath.startsWith('/admin/category-config') || newPath.startsWith('/admin/chat-knowledge')) openMenu.settings = true
}, { immediate: true })
</script>

<style scoped>
.custom-nav-link {
  border-radius: 8px;
  transition: all 0.2s ease-in-out;
}
.custom-nav-link:hover:not(.active) {
  background-color: #f0f4f8;
  color: #0d6efd !important;
  transform: translateX(3px);
}
.nav-link.active {
  background-color: #0d6efd !important;
}
/* Tuỳ chỉnh thanh cuộn cho sidebar */
::-webkit-scrollbar {
  width: 5px;
}
::-webkit-scrollbar-thumb {
  background: #cbd5e1; 
  border-radius: 10px;
}
::-webkit-scrollbar-thumb:hover {
  background: #94a3b8; 
}
</style>
