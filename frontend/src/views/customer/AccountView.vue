<template>
  <div class="bg-body-tertiary py-4 min-vh-100">
    <!-- Toast thông báo -->
    <div
      v-if="toast.show"
      class="position-fixed top-0 end-0 p-3"
      style="z-index: 1080; margin-top: 70px"
    >
      <div
        class="toast show align-items-center border-0 shadow"
        :class="toast.type === 'error' ? 'text-bg-danger' : 'text-bg-success'"
        role="alert"
      >
        <div class="d-flex">
          <div class="toast-body d-flex align-items-center gap-2 fw-medium">
            <i
              class="bi fs-5"
              :class="
                toast.type === 'error' ? 'bi-exclamation-octagon-fill' : 'bi-check-circle-fill'
              "
            ></i>
            <span>{{ toast.message }}</span>
          </div>
          <button
            type="button"
            class="btn-close btn-close-white me-2 m-auto"
            @click="toast.show = false"
          ></button>
        </div>
      </div>
    </div>

    <div class="container">
      <div class="row g-3">
        <!-- CỘT TRÁI: SIDEBAR TÀI KHOẢN -->
        <div class="col-lg-3">
          <div class="card border-0 shadow-sm rounded-3 py-4">
            <!-- Thông tin hạng thành viên -->
            <div class="text-center px-3 pb-3 border-bottom">
              <div
                class="tier-emblem rounded-circle border border-4 border-white shadow-sm d-inline-flex align-items-center justify-content-center mb-2"
                :class="`tier-emblem--${currentTierTheme.key}`"
              >
                <i class="bi fs-1 text-white" :class="currentTierTheme.icon" aria-hidden="true"></i>
              </div>
              <div
                class="fw-bold text-dark fs-6 lh-sm text-truncate px-1 mb-2"
                :title="profile.full_name"
              >
                {{ profile.full_name || 'Khách hàng' }}
              </div>
              <div class="mb-2">
                <span
                  class="tier-pill badge rounded-pill px-3 py-2 fw-semibold d-inline-flex align-items-center gap-1 shadow-sm"
                  :class="`tier-pill--${currentTierTheme.key}`"
                >
                  <i class="bi" :class="currentTierTheme.icon" aria-hidden="true"></i>
                  <span>{{ memberTier.name }}</span>
                </span>
              </div>
              <div class="text-secondary small">
                Chi tiêu xét hạng:
                <strong class="text-dark">{{ membership ? formatCurrency(membership.eligible_spend) : '—' }}</strong>
              </div>
              <div v-if="memberTier.nextNeeded > 0" class="text-muted mt-1" style="font-size: 12px">
                Mua thêm <strong>{{ formatCurrency(memberTier.nextNeeded) }}</strong> để lên hạng
                <strong>{{ memberTier.nextName }}</strong>
              </div>
            </div>

            <div v-if="membership" class="px-3 pt-2 pb-3">
              <div
                class="progress rounded-pill"
                role="progressbar"
                :aria-valuenow="membership.progress_percent"
                aria-valuemin="0"
                aria-valuemax="100"
                aria-label="Tiến độ lên hạng"
                style="height: 7px"
              >
                <div
                  class="progress-bar rounded-pill"
                  :class="`tier-progress--${currentTierTheme.key}`"
                  :style="{ width: membership.progress_percent + '%' }"
                ></div>
              </div>
              <div v-if="!membership.next_tier" class="small text-success fw-semibold mt-2 text-center">
                <i class="bi bi-stars me-1"></i>Bạn đã đạt hạng cao nhất!
              </div>
            </div>
            <!-- Menu điều hướng -->
            <ul class="nav flex-column pt-2">
              <!-- Nhóm Thông tin tài khoản -->
              <li class="nav-item">
                <button
                  type="button"
                  class="nav-link w-100 text-start d-flex align-items-center justify-content-between px-3 py-2 border-0 bg-transparent fw-semibold"
                  :class="isAccountGroupActive ? 'text-danger account-active-bar' : 'text-dark'"
                  @click="accountGroupOpen = !accountGroupOpen"
                >
                  <span class="d-flex align-items-center gap-2">
                    <i class="bi bi-person fs-5"></i>
                    <span>Thông tin tài khoản</span>
                  </span>
                  <i
                    class="bi small"
                    :class="accountGroupOpen ? 'bi-chevron-down' : 'bi-chevron-right'"
                  ></i>
                </button>

                <ul v-show="accountGroupOpen" class="nav flex-column ps-4 pe-2 pb-1">
                  <li class="nav-item">
                    <button
                      type="button"
                      class="nav-link w-100 text-start py-2 border-0 bg-transparent small"
                      :class="
                        activeTab === 'profile' ? 'text-danger fw-semibold' : 'text-secondary'
                      "
                      @click="switchTab('profile')"
                    >
                      Hồ sơ cá nhân
                    </button>
                  </li>
                  <li class="nav-item">
                    <button
                      type="button"
                      class="nav-link w-100 text-start py-2 border-0 bg-transparent small"
                      :class="
                        activeTab === 'addresses' ? 'text-danger fw-semibold' : 'text-secondary'
                      "
                      @click="switchTab('addresses')"
                    >
                      Sổ địa chỉ
                    </button>
                  </li>
                  <li v-if="!isGoogleAccount" class="nav-item">
                    <button
                      type="button"
                      class="nav-link w-100 text-start py-2 border-0 bg-transparent small"
                      :class="
                        activeTab === 'password' ? 'text-danger fw-semibold' : 'text-secondary'
                      "
                      @click="switchTab('password')"
                    >
                      Đổi mật khẩu
                    </button>
                  </li>
                  <li class="nav-item">
                    <button
                      type="button"
                      class="nav-link w-100 text-start py-2 border-0 bg-transparent small"
                      :class="
                        activeTab === 'benefits' ? 'text-danger fw-semibold' : 'text-secondary'
                      "
                      @click="switchTab('benefits')"
                    >
                      Ưu đãi thành viên
                    </button>
                  </li>
                </ul>
              </li>

              <!-- Đơn hàng của tôi -->
              <li class="nav-item">
                <router-link
                  to="/orders"
                  class="nav-link d-flex align-items-center gap-2 px-3 py-2 text-dark fw-normal"
                >
                  <i class="bi bi-receipt fs-5 text-secondary"></i>
                  <span>Đơn hàng của tôi</span>
                </router-link>
              </li>

              <!-- Ví voucher -->
              <li class="nav-item">
                <button
                  type="button"
                  class="nav-link w-100 text-start d-flex align-items-center justify-content-between px-3 py-2 border-0 bg-transparent"
                  :class="
                    activeTab === 'vouchers'
                      ? 'text-danger fw-semibold account-active-bar'
                      : 'text-dark'
                  "
                  @click="switchTab('vouchers')"
                >
                  <span class="d-flex align-items-center gap-2">
                    <i class="bi bi-ticket-perforated fs-5 text-secondary"></i>
                    <span>Ví voucher</span>
                  </span>
                  <span v-if="availableVoucherCount > 0" class="badge rounded-pill bg-danger">
                    {{ availableVoucherCount }}
                  </span>
                </button>
              </li>
              <li class="nav-item">
                <router-link :to="{ name: 'customer-notifications' }"
                  class="nav-link d-flex align-items-center gap-2 px-3 py-2"
                  :class="activeTab === 'notifications' ? 'text-primary-emphasis bg-primary-subtle fw-semibold' : 'text-dark'">
                  <i class="bi bi-bell fs-5 text-secondary" aria-hidden="true"></i>
                  <span>Thông báo</span>
                  <span v-if="notificationStore.unread" class="badge rounded-pill bg-primary">{{ notificationStore.unread }}</span>
                </router-link>
              </li>
            </ul>
          </div>
        </div>

        <!-- CỘT PHẢI: NỘI DUNG CHÍNH -->
        <div class="col-lg-9">
          <div v-if="accountError && activeTab !== 'notifications'" class="alert alert-danger" role="alert">
            {{ accountError }}
            <button class="btn btn-sm btn-outline-danger" @click="fetchAccountData">Thử lại</button>
          </div>
          <!-- Thanh nhắc cập nhật thông tin nếu thiếu SĐT hoặc họ tên -->
          <div
            v-if="needsProfileUpdate && activeTab !== 'notifications'"
            class="alert bg-white border-0 shadow-sm rounded-3 py-2 px-3 mb-3 d-flex align-items-center gap-2 small"
            role="alert"
          >
            <i class="bi bi-exclamation-triangle-fill text-danger"></i>
            <span class="text-secondary">Bạn vui lòng cập nhật đầy đủ thông tin tài khoản:</span>
            <button
              type="button"
              class="btn btn-link p-0 text-danger fw-semibold text-decoration-none small"
              @click="switchTab('profile')"
            >
              Cập nhật thông tin ngay
            </button>
          </div>

          <!-- Khối Banner Thành Viên & Thống kê Ưu đãi / Thành tích -->
          <div v-if="activeTab !== 'notifications'" class="card border-0 shadow-sm rounded-3 overflow-hidden mb-3">
            <!-- Banner Huy hiệu Hạng thành viên & Nút Thành viên -->
            <div
              class="member-banner position-relative py-4 px-3 text-center"
              :class="`member-banner--${currentTierTheme.key}`"
            >
              <button
                type="button"
                class="btn btn-sm bg-white shadow-sm rounded-pill px-3 py-1 fw-semibold position-absolute top-0 end-0 m-3 text-secondary"
                @click="switchTab('benefits')"
              >
                Hạng thành viên <i class="bi bi-chevron-right small"></i>
              </button>

              <!-- Biểu tượng Huy hiệu theo hạng Bạc / Vàng / Kim Cương -->
              <div class="d-inline-flex flex-column align-items-center">
                <div
                  class="tier-emblem tier-emblem--lg rounded-circle border border-4 border-white shadow d-flex align-items-center justify-content-center mb-2"
                  :class="`tier-emblem--${currentTierTheme.key}`"
                >
                  <i class="bi fs-1 text-white" :class="currentTierTheme.icon" aria-hidden="true"></i>
                </div>
                <div class="fw-bold text-dark fs-5 mb-1">
                  {{ profile.full_name || 'Khách hàng' }}
                </div>
                <span
                  class="tier-pill badge rounded-pill px-3 py-2 fw-semibold d-inline-flex align-items-center gap-1 shadow-sm"
                  :class="`tier-pill--${currentTierTheme.key}`"
                >
                  <i class="bi" :class="currentTierTheme.icon" aria-hidden="true"></i>
                  <span>{{ memberTier.name }}</span>
                </span>
              </div>
            </div>

            <!-- 2 khung: Ưu đãi của bạn & Thành tích năm -->
            <div class="card-body p-3 p-md-4 bg-white">
              <div class="row g-3">
                <!-- Ưu đãi của bạn -->
                <div class="col-md-6">
                  <div class="border rounded-3 p-3 h-100">
                    <h6 class="fw-semibold text-dark mb-3">Ưu đãi của bạn</h6>
                    <div class="row g-2">
                      <div class="col-6">
                        <div class="bg-body-tertiary rounded-3 p-3 h-100">
                          <div class="text-secondary small mb-1">Chi tiêu tích lũy xét hạng</div>
                          <div class="fw-bold text-danger fs-5">
                            {{ membership ? formatCurrency(membership.eligible_spend) : '—' }}
                          </div>
                        </div>
                      </div>
                      <div class="col-6">
                        <div class="bg-body-tertiary rounded-3 p-3 h-100">
                          <div class="text-secondary small mb-1">Voucher khả dụng</div>
                          <div class="fw-bold text-danger fs-5">{{ availableVoucherCount }} mã</div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                <!-- Thành tích năm -->
                <div class="col-md-6">
                  <div class="border rounded-3 p-3 h-100">
                    <h6 class="fw-semibold text-dark mb-3">Thành tích năm {{ stats.year }}</h6>
                    <div class="row g-2">
                      <div class="col-6">
                        <div class="bg-body-tertiary rounded-3 p-3 h-100">
                          <div class="text-secondary small mb-1">Đơn hoàn tất</div>
                          <div class="fw-bold text-danger fs-5">
                            {{ stats.order_count }} đơn hàng
                          </div>
                        </div>
                      </div>
                      <div class="col-6">
                        <div class="bg-body-tertiary rounded-3 p-3 h-100">
                          <div class="text-secondary small mb-1">Tiền hàng hoàn tất</div>
                          <div class="fw-bold text-danger fs-5">
                            {{ formatCurrency(stats.total_spent) }}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div class="mt-3 small text-secondary">
                Khám phá hạng thành viên.
                <a
                  href="#"
                  class="text-primary text-decoration-underline"
                  @click.prevent="switchTab('benefits')"
                >
                  Xem chi tiết
                </a>
              </div>
            </div>
          </div>

          <!-- TAB 1: HỒ SƠ CÁ NHÂN -->
          <NotificationsPanel v-if="activeTab === 'notifications'" />
          <div v-else-if="activeTab === 'profile'" class="card border-0 shadow-sm rounded-3 p-4">
            <h5 class="fw-bold text-dark mb-4">Hồ sơ cá nhân</h5>

            <form @submit.prevent="saveProfile">
              <!-- Họ -->
              <div class="row mb-3 align-items-center">
                <label class="col-sm-3 col-form-label text-secondary small">
                  Họ<span class="text-danger">*</span>
                </label>
                <div class="col-sm-7">
                  <input
                    v-model.trim="profileForm.lastName"
                    type="text"
                    class="form-control"
                    placeholder="Nhập họ"
                    required
                  />
                </div>
              </div>

              <!-- Tên -->
              <div class="row mb-3 align-items-center">
                <label class="col-sm-3 col-form-label text-secondary small">
                  Tên<span class="text-danger">*</span>
                </label>
                <div class="col-sm-7">
                  <input
                    v-model.trim="profileForm.firstName"
                    type="text"
                    class="form-control"
                    placeholder="Nhập tên"
                    required
                  />
                </div>
              </div>

              <!-- Số điện thoại -->
              <div class="row mb-3 align-items-center">
                <label class="col-sm-3 col-form-label text-secondary small">Số điện thoại</label>
                <div class="col-sm-7">
                  <div class="input-group">
                    <input
                      ref="phoneInputRef"
                      v-model.trim="profileForm.phone"
                      type="tel"
                      class="form-control border-end-0"
                      :readonly="!editingPhone"
                      placeholder="Nhập số điện thoại (VD: 0912345678)"
                    />
                    <span class="input-group-text bg-white border-start-0">
                      <button
                        type="button"
                        class="btn btn-link btn-sm p-0 text-decoration-none"
                        @click="enablePhoneEdit"
                      >
                        {{ profileForm.phone ? 'Thay đổi' : 'Thêm mới' }}
                      </button>
                    </span>
                  </div>
                </div>
              </div>

              <!-- Email -->
              <div class="row mb-3 align-items-center">
                <label class="col-sm-3 col-form-label text-secondary small">Email</label>
                <div class="col-sm-7">
                  <template v-if="isGoogleAccount">
                    <div class="input-group">
                      <input
                        :value="profileForm.email"
                        type="email"
                        class="form-control bg-light text-secondary"
                        disabled
                        readonly
                      />
                      <span class="input-group-text bg-light text-secondary small">
                        <i class="bi bi-google me-1" aria-hidden="true"></i>Google
                      </span>
                    </div>
                    <div class="form-text text-secondary" style="font-size: 12px">
                      <i class="bi bi-lock-fill me-1" aria-hidden="true"></i>Email được liên kết từ Google nên không thể thay đổi.
                    </div>
                  </template>
                  <div v-else class="input-group">
                    <input
                      ref="emailInputRef"
                      v-model.trim="profileForm.email"
                      type="email"
                      class="form-control border-end-0"
                      :readonly="!editingEmail"
                      placeholder="Chưa có email"
                      required
                    />
                    <span class="input-group-text bg-white border-start-0">
                      <button
                        type="button"
                        class="btn btn-link btn-sm p-0 text-decoration-none"
                        @click="enableEmailEdit"
                      >
                        {{ profileForm.email ? 'Thay đổi' : 'Thêm mới' }}
                      </button>
                    </span>
                  </div>
                </div>
              </div>

              <!-- Giới tính -->
              <div class="row mb-3 align-items-center">
                <label class="col-sm-3 col-form-label text-secondary small">
                  Giới tính<span class="text-danger">*</span>
                </label>
                <div class="col-sm-7 d-flex align-items-center gap-4">
                  <div class="form-check mb-0">
                    <input
                      id="genderMale"
                      v-model="profileForm.gender"
                      class="form-check-input"
                      type="radio"
                      value="male"
                    />
                    <label class="form-check-label small" for="genderMale">Nam</label>
                  </div>
                  <div class="form-check mb-0">
                    <input
                      id="genderFemale"
                      v-model="profileForm.gender"
                      class="form-check-input"
                      type="radio"
                      value="female"
                    />
                    <label class="form-check-label small" for="genderFemale">Nữ</label>
                  </div>
                </div>
              </div>

              <!-- Birthday -->
              <div class="row mb-4 align-items-start">
                <label class="col-sm-3 col-form-label text-secondary small">
                  Ngày sinh<span class="text-danger">*</span>
                </label>
                <div class="col-sm-7">
                  <div class="row g-2">
                    <div class="col-4">
                      <input
                        v-model.trim="profileForm.birthDay"
                        type="text"
                        inputmode="numeric"
                        maxlength="2"
                        class="form-control text-center"
                        :class="{ 'is-invalid': birthdayFieldErrors.day }"
                        placeholder="DD"
                        aria-label="Ngày sinh"
                        @input="onBirthdayInput('birthDay', 'day')"
                      />
                    </div>
                    <div class="col-4">
                      <input
                        v-model.trim="profileForm.birthMonth"
                        type="text"
                        inputmode="numeric"
                        maxlength="2"
                        class="form-control text-center"
                        :class="{ 'is-invalid': birthdayFieldErrors.month }"
                        placeholder="MM"
                        aria-label="Tháng sinh"
                        @input="onBirthdayInput('birthMonth', 'month')"
                      />
                    </div>
                    <div class="col-4">
                      <input
                        v-model.trim="profileForm.birthYear"
                        type="text"
                        inputmode="numeric"
                        maxlength="4"
                        class="form-control text-center"
                        :class="{ 'is-invalid': birthdayFieldErrors.year }"
                        placeholder="YYYY"
                        aria-label="Năm sinh"
                        @input="onBirthdayInput('birthYear', 'year')"
                      />
                    </div>
                  </div>
                  <div v-if="birthdayError" class="text-danger small mt-1" role="alert">
                    <i class="bi bi-exclamation-circle me-1"></i>{{ birthdayError }}
                  </div>
                </div>
              </div>

              <div class="row">
                <div class="col-sm-7 offset-sm-3 text-center">
                  <button
                    type="submit"
                    class="btn btn-brand-danger px-5 py-2 fw-semibold rounded-3"
                    :disabled="savingProfile"
                  >
                    <span v-if="savingProfile" class="spinner-border spinner-border-sm me-2"></span>
                    Lưu thay đổi
                  </button>
                </div>
              </div>
            </form>
          </div>

          <!-- TAB 2: SỔ ĐỊA CHỈ -->
          <div v-else-if="activeTab === 'addresses'" class="card border-0 shadow-sm rounded-3 p-4">
            <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-4">
              <h5 class="fw-bold text-dark mb-0">Sổ địa chỉ</h5>
              <button
                type="button"
                class="btn btn-brand-danger btn-sm px-3 py-2 fw-semibold"
                @click="openAddressForm()"
              >
                <i class="bi bi-plus-lg me-1"></i>Thêm địa chỉ mới
              </button>
            </div>

            <!-- Form thêm/sửa địa chỉ -->
            <div v-if="showAddressForm" class="bg-body-tertiary border rounded-3 p-3 mb-4">
              <h6 class="fw-bold mb-3">
                {{ editingAddressId ? 'Cập nhật địa chỉ' : 'Thêm địa chỉ nhận hàng mới' }}
              </h6>
              <form @submit.prevent="saveAddress">
                <div class="row g-3">
                  <div class="col-md-6">
                    <label class="form-label small text-secondary mb-1">
                      Họ tên người nhận <span class="text-danger">*</span>
                    </label>
                    <input
                      v-model.trim="addressForm.recipient_name"
                      type="text"
                      class="form-control"
                      placeholder="Nhập họ tên người nhận"
                      required
                    />
                  </div>
                  <div class="col-md-6">
                    <label class="form-label small text-secondary mb-1">
                      Số điện thoại <span class="text-danger">*</span>
                    </label>
                    <input
                      v-model.trim="addressForm.recipient_phone"
                      type="tel"
                      class="form-control"
                      placeholder="VD: 0912345678"
                      required
                    />
                  </div>
                  <div class="col-md-4">
                    <label class="form-label small text-secondary mb-1">
                      Tỉnh/Thành phố <span class="text-danger">*</span>
                    </label>
                    <input
                      v-model.trim="addressForm.province"
                      type="text"
                      class="form-control"
                      placeholder="VD: TP. Hồ Chí Minh"
                      required
                    />
                  </div>
                  <div class="col-md-4">
                    <label class="form-label small text-secondary mb-1">
                      Quận/Huyện <span class="text-danger">*</span>
                    </label>
                    <input
                      v-model.trim="addressForm.district"
                      type="text"
                      class="form-control"
                      placeholder="VD: Quận 1"
                      required
                    />
                  </div>
                  <div class="col-md-4">
                    <label class="form-label small text-secondary mb-1">
                      Phường/Xã <span class="text-danger">*</span>
                    </label>
                    <input
                      v-model.trim="addressForm.ward"
                      type="text"
                      class="form-control"
                      placeholder="VD: Phường Bến Nghé"
                      required
                    />
                  </div>
                  <div class="col-12">
                    <label class="form-label small text-secondary mb-1">
                      Địa chỉ cụ thể <span class="text-danger">*</span>
                    </label>
                    <input
                      v-model.trim="addressForm.street_detail"
                      type="text"
                      class="form-control"
                      placeholder="Số nhà, tên đường..."
                      required
                    />
                  </div>
                  <div class="col-12">
                    <div class="form-check">
                      <input
                        id="defaultAddrCheck"
                        v-model="addressForm.is_default"
                        class="form-check-input"
                        type="checkbox"
                      />
                      <label class="form-check-label small" for="defaultAddrCheck">
                        Đặt làm địa chỉ mặc định
                      </label>
                    </div>
                  </div>
                  <div class="col-12 d-flex justify-content-end gap-2">
                    <button
                      type="button"
                      class="btn btn-light border px-3"
                      @click="showAddressForm = false"
                    >
                      Hủy
                    </button>
                    <button
                      type="submit"
                      class="btn btn-brand-danger px-4 fw-semibold"
                      :disabled="savingAddress"
                    >
                      <span
                        v-if="savingAddress"
                        class="spinner-border spinner-border-sm me-1"
                      ></span>
                      Lưu địa chỉ
                    </button>
                  </div>
                </div>
              </form>
            </div>

            <div v-if="loadingAddresses" class="text-center py-4 text-secondary">
              <span class="spinner-border spinner-border-sm text-danger me-2"></span>Đang tải sổ địa
              chỉ...
            </div>
            <div v-else-if="addresses.length === 0" class="text-center py-4 text-secondary">
              <i class="bi bi-geo-alt fs-1 d-block mb-2 text-muted"></i>
              Bạn chưa lưu địa chỉ nhận hàng nào.
            </div>
            <div v-else class="d-flex flex-column gap-3">
              <div
                v-for="addr in addresses"
                :key="addr.address_id"
                class="border rounded-3 p-3 d-flex flex-wrap justify-content-between align-items-start gap-3"
              >
                <div>
                  <div class="d-flex align-items-center flex-wrap gap-2 mb-1">
                    <span class="fw-bold text-dark">{{ addr.recipient_name }}</span>
                    <span class="text-secondary small">| {{ addr.recipient_phone }}</span>
                    <span
                      v-if="addr.is_default"
                      class="badge bg-danger-subtle text-danger border border-danger-subtle"
                    >
                      Mặc định
                    </span>
                  </div>
                  <div class="text-secondary small">
                    {{ addr.street_detail }}, {{ addr.ward }}, {{ addr.district }},
                    {{ addr.province }}
                  </div>
                </div>
                <div class="d-flex align-items-center gap-2">
                  <button
                    type="button"
                    class="btn btn-outline-primary btn-sm"
                    @click="openAddressForm(addr)"
                  >
                    Sửa
                  </button>
                  <button
                    v-if="!addr.is_default"
                    type="button"
                    class="btn btn-outline-secondary btn-sm"
                    @click="makeDefaultAddress(addr.address_id)"
                  >
                    Đặt mặc định
                  </button>
                  <button
                    v-if="!addr.is_default"
                    type="button"
                    class="btn btn-outline-danger btn-sm"
                    @click="removeAddress(addr.address_id)"
                  >
                    Xóa
                  </button>
                </div>
              </div>
            </div>
          </div>

          <!-- TAB 3: ĐỔI MẬT KHẨU -->
          <div v-else-if="activeTab === 'password' && !isGoogleAccount" class="card border-0 shadow-sm rounded-3 p-4">
            <h5 class="fw-bold text-dark mb-4">Đổi mật khẩu</h5>
            <form @submit.prevent="submitPasswordChange">
              <div class="row mb-3 align-items-center">
                <label class="col-sm-3 col-form-label text-secondary small">
                  Mật khẩu hiện tại<span class="text-danger">*</span>
                </label>
                <div class="col-sm-7">
                  <div class="input-group">
                    <input
                      v-model="passwordForm.current_password"
                      :type="showPassword.current ? 'text' : 'password'"
                      class="form-control border-end-0"
                      placeholder="Nhập mật khẩu hiện tại"
                      autocomplete="current-password"
                      required
                    />
                    <button
                      type="button"
                      class="btn bg-white border border-start-0 text-secondary px-3"
                      :title="showPassword.current ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'"
                      :aria-label="showPassword.current ? 'Ẩn mật khẩu hiện tại' : 'Hiện mật khẩu hiện tại'"
                      :aria-pressed="showPassword.current"
                      @click="showPassword.current = !showPassword.current"
                    >
                      <i class="bi" :class="showPassword.current ? 'bi-eye-slash' : 'bi-eye'"></i>
                    </button>
                  </div>
                </div>
              </div>
              <div class="row mb-3 align-items-center">
                <label class="col-sm-3 col-form-label text-secondary small">
                  Mật khẩu mới<span class="text-danger">*</span>
                </label>
                <div class="col-sm-7">
                  <div class="input-group">
                    <input
                      v-model="passwordForm.new_password"
                      :type="showPassword.new ? 'text' : 'password'"
                      class="form-control border-end-0"
                      placeholder="Nhập mật khẩu mới (8–64 ký tự)"
                      minlength="8"
                      maxlength="64"
                      autocomplete="new-password"
                      required
                    />
                    <button
                      type="button"
                      class="btn bg-white border border-start-0 text-secondary px-3"
                      :title="showPassword.new ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'"
                      :aria-label="showPassword.new ? 'Ẩn mật khẩu mới' : 'Hiện mật khẩu mới'"
                      :aria-pressed="showPassword.new"
                      @click="showPassword.new = !showPassword.new"
                    >
                      <i class="bi" :class="showPassword.new ? 'bi-eye-slash' : 'bi-eye'"></i>
                    </button>
                  </div>
                </div>
              </div>
              <div class="row mb-4 align-items-center">
                <label class="col-sm-3 col-form-label text-secondary small">
                  Nhập lại mật khẩu mới<span class="text-danger">*</span>
                </label>
                <div class="col-sm-7">
                  <div class="input-group">
                    <input
                      v-model="passwordForm.confirm_password"
                      :type="showPassword.confirm ? 'text' : 'password'"
                      class="form-control border-end-0"
                      placeholder="Nhập lại mật khẩu mới"
                      autocomplete="new-password"
                      required
                    />
                    <button
                      type="button"
                      class="btn bg-white border border-start-0 text-secondary px-3"
                      :title="showPassword.confirm ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'"
                      :aria-label="showPassword.confirm ? 'Ẩn mật khẩu nhập lại' : 'Hiện mật khẩu nhập lại'"
                      :aria-pressed="showPassword.confirm"
                      @click="showPassword.confirm = !showPassword.confirm"
                    >
                      <i class="bi" :class="showPassword.confirm ? 'bi-eye-slash' : 'bi-eye'"></i>
                    </button>
                  </div>
                </div>
              </div>
              <div class="row">
                <div class="col-sm-7 offset-sm-3 text-center">
                  <button
                    type="submit"
                    class="btn btn-brand-danger px-5 py-2 fw-semibold rounded-3"
                    :disabled="savingPassword"
                  >
                    <span
                      v-if="savingPassword"
                      class="spinner-border spinner-border-sm me-2"
                    ></span>
                    Lưu thay đổi
                  </button>
                </div>
              </div>
            </form>
          </div>

          <!-- TAB 4: VÍ VOUCHER -->
          <div v-else-if="activeTab === 'vouchers'" class="card border-0 shadow-sm rounded-3 p-4">
            <h5 class="fw-bold text-dark mb-4">Ví voucher</h5>
            <p class="small text-secondary">
              Mã khả dụng là mã còn lượt và phù hợp hạng. Điều kiện tiền hàng được kiểm tra tại
              checkout; mã có nhãn khóa dành cho hạng cao hơn.
            </p>
            <div v-if="vouchers.length === 0" class="text-center py-4 text-secondary">
              <i class="bi bi-ticket-perforated fs-1 d-block mb-2 text-muted"></i>
              Hiện chưa có mã giảm giá nào đang áp dụng.
            </div>
            <div v-else class="row g-3">
              <div v-for="v in vouchers" :key="v.voucher_id" class="col-md-6">
                <div
                  class="border rounded-3 p-3 h-100 d-flex flex-column justify-content-between bg-body-tertiary"
                >
                  <div>
                    <span v-if="!v.eligible" class="badge bg-secondary mb-2"
                      >Dành cho hạng {{ v.min_tier_name }} trở lên</span
                    >
                    <span v-else class="badge bg-success mb-2"
                      >Còn {{ v.user_remaining_uses }} lượt cho tài khoản</span
                    >
                    <div class="d-flex align-items-center justify-content-between gap-2 mb-2">
                      <span class="badge bg-danger px-2 py-1 fs-6">{{ v.code }}</span>
                      <span class="small text-secondary"> HSD: {{ formatDate(v.end_date) }} </span>
                    </div>
                    <div class="fw-bold text-dark mb-1">
                      <template v-if="v.discount_type === 'percent'">
                        Giảm {{ Number(v.discount_value) }}%
                        <span v-if="v.max_discount_amount">
                          (Tối đa {{ formatCurrency(v.max_discount_amount) }})
                        </span>
                      </template>
                      <template v-else> Giảm {{ formatCurrency(v.discount_value) }} </template>
                    </div>
                    <div class="small text-secondary mb-3">
                      Đơn tối thiểu: {{ formatCurrency(v.min_order_value) }}
                    </div>
                  </div>
                  <div class="d-flex justify-content-between align-items-center pt-2 border-top">
                    <button
                      type="button"
                      class="btn btn-outline-danger btn-sm fw-semibold"
                      @click="copyVoucherCode(v.code)"
                      :disabled="!v.eligible"
                    >
                      <i class="bi bi-clipboard me-1"></i>Sao chép mã
                    </button>
                    <router-link
                      v-if="v.eligible"
                      to="/cart"
                      class="btn btn-brand-danger btn-sm fw-semibold"
                    >
                      Dùng ngay
                    </router-link>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <!-- TAB 5: ƯU ĐÃI THÀNH VIÊN -->
          <div v-else-if="activeTab === 'benefits'" class="card border-0 shadow-sm rounded-3 p-4">
            <h5 class="fw-bold text-dark mb-3">Ưu đãi thành viên</h5>
            <p class="text-secondary small mb-4">
              Hạng tính theo tổng tiền hàng thực trả của đơn đã giao và đã thanh toán. Không tính
              phí vận chuyển, không đặt lại hằng năm.
            </p>
            <div class="row g-3">
              <div v-for="tier in membershipTiers" :key="tier.tier_id" class="col-md-4">
                <div
                  class="tier-card rounded-4 p-3 h-100 d-flex flex-column justify-content-between"
                  :class="[
                    `tier-card--${getTierTheme(tier.tier_name).key}`,
                    {
                      'tier-card--active shadow-sm':
                        membership?.current_tier?.tier_id === tier.tier_id,
                    },
                  ]"
                >
                  <div>
                    <div class="d-flex align-items-center justify-content-between gap-2 mb-3">
                      <span
                        class="tier-pill badge rounded-pill px-3 py-2 fw-semibold d-inline-flex align-items-center gap-1"
                        :class="`tier-pill--${getTierTheme(tier.tier_name).key}`"
                      >
                        <i
                          class="bi"
                          :class="getTierTheme(tier.tier_name).icon"
                          aria-hidden="true"
                        ></i>
                        <span>Thành viên {{ tier.tier_name }}</span>
                      </span>
                      <i
                        v-if="membership?.current_tier?.tier_id === tier.tier_id"
                        class="bi bi-patch-check-fill fs-5"
                        :class="`tier-accent--${getTierTheme(tier.tier_name).key}`"
                        title="Hạng hiện tại của bạn"
                      ></i>
                    </div>
                    <div class="fw-bold fs-5 text-dark mb-2">Từ {{ formatCurrency(tier.min_spend) }}</div>
                    <p class="small text-secondary mb-3">
                      Sử dụng mã công khai và mã ưu đãi yêu cầu hạng {{ tier.tier_name }} hoặc thấp
                      hơn.
                    </p>
                  </div>
                  <div
                    v-if="membership?.current_tier?.tier_id === tier.tier_id"
                    class="small fw-bold d-inline-flex align-items-center gap-1 pt-2 border-top"
                    :class="`tier-accent--${getTierTheme(tier.tier_name).key}`"
                  >
                    <i class="bi bi-check-circle-fill" aria-hidden="true"></i>
                    <span>Hạng hiện tại của bạn</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, reactive, computed, onMounted, nextTick } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/authStore'
import { useNotificationStore } from '@/stores/notificationStore'
import NotificationsPanel from '@/components/customer/NotificationsPanel.vue'
import { userService } from '@/services/userService'
import { addressService } from '@/services/addressService'
import { useRealtimeSync } from '@/composables/useRealtimeSync'

const authStore = useAuthStore()
const notificationStore = useNotificationStore()
const route = useRoute()
const router = useRouter()

const profile = ref({
  user_id: authStore.user?.user_id || null,
  full_name: authStore.user?.full_name || '',
  email: authStore.user?.email || '',
  phone: authStore.user?.phone || '',
  auth_provider: authStore.user?.auth_provider || 'local',
})

const isGoogleAccount = computed(
  () => (profile.value?.auth_provider || authStore.user?.auth_provider) === 'google',
)

const activeTab = computed(() => {
  if (route.name === 'customer-notifications') return 'notifications'
  const tab = route.query.tab || 'profile'
  if (tab === 'password' && isGoogleAccount.value) return 'profile'
  return tab
})
const accountGroupOpen = ref(true)

const stats = ref({
  year: new Date().getFullYear(),
  order_count: 0,
  total_spent: 0,
})

const vouchers = ref([])
const membership = ref(null)
const membershipTiers = ref([])
const accountError = ref('')
const availableVoucherCount = computed(() => vouchers.value.filter((v) => v.eligible).length)

const profileForm = reactive({
  lastName: '',
  firstName: '',
  phone: '',
  email: '',
  gender: 'male',
  birthDay: '',
  birthMonth: '',
  birthYear: '',
})

const editingPhone = ref(false)
const editingEmail = ref(false)
const phoneInputRef = ref(null)
const emailInputRef = ref(null)
const savingProfile = ref(false)
const birthdayError = ref('')
const birthdayFieldErrors = reactive({
  day: false,
  month: false,
  year: false,
})

// Địa chỉ
const addresses = ref([])
const loadingAddresses = ref(false)
const showAddressForm = ref(false)
const editingAddressId = ref(null)
const savingAddress = ref(false)
const addressForm = reactive({
  recipient_name: '',
  recipient_phone: '',
  province: '',
  district: '',
  ward: '',
  street_detail: '',
  is_default: false,
})

// Đổi mật khẩu
const savingPassword = ref(false)
const passwordForm = reactive({
  current_password: '',
  new_password: '',
  confirm_password: '',
})
const showPassword = reactive({
  current: false,
  new: false,
  confirm: false,
})

const toast = reactive({
  show: false,
  type: 'success',
  message: '',
})

let toastTimer = null
function showToast(message, type = 'success') {
  toast.message = message
  toast.type = type
  toast.show = true
  if (toastTimer) clearTimeout(toastTimer)
  toastTimer = setTimeout(() => {
    toast.show = false
  }, 3200)
}

const isAccountGroupActive = computed(() =>
  ['profile', 'addresses', 'password', 'benefits'].includes(activeTab.value),
)

function getTierTheme(tierName) {
  const normalized = String(tierName || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
  if (normalized.includes('kim cuong') || normalized.includes('diamond')) {
    return { key: 'diamond', icon: 'bi-gem' }
  }
  if (normalized.includes('vang') || normalized.includes('gold')) {
    return { key: 'gold', icon: 'bi-trophy-fill' }
  }
  return { key: 'silver', icon: 'bi-award-fill' }
}

const currentTierTheme = computed(() =>
  getTierTheme(membership.value?.current_tier?.tier_name),
)

const memberTier = computed(() => {
  return {
    name: membership.value?.current_tier
      ? 'Thành viên ' + membership.value.current_tier.tier_name
      : 'Đang tải hạng…',
    nextName: membership.value?.next_tier?.tier_name || '',
    nextNeeded: membership.value?.remaining_spend || 0,
  }
})

const needsProfileUpdate = computed(() => {
  return (
    !profile.value.phone ||
    !profileForm.birthDay ||
    !profileForm.birthMonth ||
    !profileForm.birthYear
  )
})

function splitFullName(fullName) {
  const parts = String(fullName || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
  if (parts.length === 0) return { lastName: '', firstName: '' }
  if (parts.length === 1) return { lastName: '', firstName: parts[0] }
  return {
    lastName: parts.slice(0, -1).join(' '),
    firstName: parts[parts.length - 1],
  }
}

function loadExtraMeta(userId) {
  try {
    const raw = localStorage.getItem(`user_profile_meta_${userId}`)
    if (!raw) return
    const meta = JSON.parse(raw)
    if (meta.gender) profileForm.gender = meta.gender
    if (meta.birthDay) profileForm.birthDay = meta.birthDay
    if (meta.birthMonth) profileForm.birthMonth = meta.birthMonth
    if (meta.birthYear) profileForm.birthYear = meta.birthYear
  } catch {
    // ignore
  }
}

function saveExtraMeta(userId) {
  if (!userId) return
  localStorage.setItem(
    `user_profile_meta_${userId}`,
    JSON.stringify({
      gender: profileForm.gender,
      birthDay: profileForm.birthDay,
      birthMonth: profileForm.birthMonth,
      birthYear: profileForm.birthYear,
    }),
  )
}

function syncFormFromProfile(userObj) {
  const { lastName, firstName } = splitFullName(userObj.full_name)
  profileForm.lastName = lastName
  profileForm.firstName = firstName
  profileForm.phone = userObj.phone || ''
  profileForm.email = userObj.email || ''
  editingPhone.value = !userObj.phone
  editingEmail.value = !userObj.email
  loadExtraMeta(userObj.user_id)
}

async function fetchAccountData() {
  accountError.value = ''
  try {
    const data = await userService.getMe()
    if (data.user) {
      profile.value = data.user
      authStore.updateUser(data.user)
      syncFormFromProfile(data.user)
    }
    if (data.stats) {
      stats.value = data.stats
    }
    membership.value = data.membership || null
    membershipTiers.value = data.tiers || []
    if (Array.isArray(data.vouchers)) {
      vouchers.value = data.vouchers
    }
  } catch (err) {
    accountError.value = err.response?.data?.message || 'Không thể tải thông tin tài khoản'
  }
}

async function fetchAddresses() {
  loadingAddresses.value = true
  try {
    const res = await addressService.getAddresses()
    addresses.value = res.addresses || []
  } catch {
    showToast('Không thể tải sổ địa chỉ', 'error')
  } finally {
    loadingAddresses.value = false
  }
}

function switchTab(tab) {
  router.replace({ name: 'customer-account', query: { ...route.query, tab } })
  if (tab === 'addresses' && addresses.value.length === 0) {
    fetchAddresses()
  }
}

function enablePhoneEdit() {
  editingPhone.value = true
  nextTick(() => phoneInputRef.value?.focus())
}

function enableEmailEdit() {
  editingEmail.value = true
  nextTick(() => emailInputRef.value?.focus())
}

function clearBirthdayErrors() {
  birthdayError.value = ''
  birthdayFieldErrors.day = false
  birthdayFieldErrors.month = false
  birthdayFieldErrors.year = false
}

function onBirthdayInput(fieldKey, errorKey) {
  profileForm[fieldKey] = String(profileForm[fieldKey] || '').replace(/\D/g, '')
  birthdayFieldErrors[errorKey] = false
  if (!birthdayFieldErrors.day && !birthdayFieldErrors.month && !birthdayFieldErrors.year) {
    birthdayError.value = ''
  }
}

function validateBirthday() {
  clearBirthdayErrors()

  const dayStr = String(profileForm.birthDay || '').trim()
  const monthStr = String(profileForm.birthMonth || '').trim()
  const yearStr = String(profileForm.birthYear || '').trim()

  if (!dayStr || !monthStr || !yearStr) {
    birthdayFieldErrors.day = !dayStr
    birthdayFieldErrors.month = !monthStr
    birthdayFieldErrors.year = !yearStr
    birthdayError.value = 'Vui lòng nhập đầy đủ ngày, tháng, năm sinh (DD / MM / YYYY)'
    return false
  }

  if (!/^\d{1,2}$/.test(dayStr)) {
    birthdayFieldErrors.day = true
    birthdayError.value = 'Ngày sinh không hợp lệ'
    return false
  }
  if (!/^\d{1,2}$/.test(monthStr)) {
    birthdayFieldErrors.month = true
    birthdayError.value = 'Tháng sinh không hợp lệ'
    return false
  }
  if (!/^\d{4}$/.test(yearStr)) {
    birthdayFieldErrors.year = true
    birthdayError.value = 'Năm sinh phải gồm 4 chữ số (VD: 2000)'
    return false
  }

  const day = Number(dayStr)
  const month = Number(monthStr)
  const year = Number(yearStr)
  const today = new Date()
  const currentYear = today.getFullYear()

  if (year < 1900 || year > currentYear) {
    birthdayFieldErrors.year = true
    birthdayError.value = `Năm sinh phải nằm trong khoảng 1900 – ${currentYear}`
    return false
  }
  if (month < 1 || month > 12) {
    birthdayFieldErrors.month = true
    birthdayError.value = 'Tháng sinh phải từ 01 đến 12'
    return false
  }

  const maxDayInMonth = new Date(year, month, 0).getDate()
  if (day < 1 || day > maxDayInMonth) {
    birthdayFieldErrors.day = true
    birthdayError.value = `Tháng ${String(month).padStart(2, '0')}/${year} chỉ có tối đa ${maxDayInMonth} ngày`
    return false
  }

  const birthDate = new Date(year, month - 1, day)
  const todayDateOnly = new Date(today.getFullYear(), today.getMonth(), today.getDate())
  if (birthDate > todayDateOnly) {
    birthdayFieldErrors.day = true
    birthdayFieldErrors.month = true
    birthdayFieldErrors.year = true
    birthdayError.value = 'Ngày sinh không được lớn hơn ngày hiện tại'
    return false
  }

  // Chuẩn hóa 2 chữ số cho ngày/tháng
  profileForm.birthDay = String(day).padStart(2, '0')
  profileForm.birthMonth = String(month).padStart(2, '0')
  profileForm.birthYear = String(year)
  return true
}

async function saveProfile() {
  const fullName = [profileForm.lastName, profileForm.firstName].filter(Boolean).join(' ').trim()
  if (!fullName) {
    showToast('Vui lòng nhập đầy đủ Họ và Tên', 'error')
    return
  }

  if (!validateBirthday()) {
    showToast(birthdayError.value, 'error')
    return
  }

  savingProfile.value = true
  try {
    const res = await userService.updateProfile({
      full_name: fullName,
      phone: profileForm.phone,
      email: profileForm.email,
    })
    if (res.user) {
      profile.value = res.user
      authStore.updateUser(res.user)
      saveExtraMeta(res.user.user_id)
      editingPhone.value = false
      editingEmail.value = false
    }
    showToast(res.message || 'Cập nhật hồ sơ thành công')
  } catch (err) {
    showToast(err.response?.data?.message || 'Cập nhật hồ sơ thất bại', 'error')
  } finally {
    savingProfile.value = false
  }
}

function openAddressForm(addr = null) {
  if (addr) {
    editingAddressId.value = addr.address_id
    addressForm.recipient_name = addr.recipient_name
    addressForm.recipient_phone = addr.recipient_phone
    addressForm.province = addr.province
    addressForm.district = addr.district
    addressForm.ward = addr.ward
    addressForm.street_detail = addr.street_detail
    addressForm.is_default = !!addr.is_default
  } else {
    editingAddressId.value = null
    addressForm.recipient_name = profile.value.full_name || ''
    addressForm.recipient_phone = profile.value.phone || ''
    addressForm.province = ''
    addressForm.district = ''
    addressForm.ward = ''
    addressForm.street_detail = ''
    addressForm.is_default = addresses.value.length === 0
  }
  showAddressForm.value = true
}

async function saveAddress() {
  savingAddress.value = true
  try {
    if (editingAddressId.value) {
      await addressService.updateAddress(editingAddressId.value, { ...addressForm })
      showToast('Đã cập nhật địa chỉ')
    } else {
      await addressService.createAddress({ ...addressForm })
      showToast('Đã thêm địa chỉ mới')
    }
    showAddressForm.value = false
    await fetchAddresses()
  } catch (err) {
    showToast(err.response?.data?.message || 'Không thể lưu địa chỉ', 'error')
  } finally {
    savingAddress.value = false
  }
}

async function makeDefaultAddress(addressId) {
  try {
    await addressService.setDefaultAddress(addressId)
    showToast('Đã đặt làm địa chỉ mặc định')
    await fetchAddresses()
  } catch (err) {
    showToast(err.response?.data?.message || 'Không thể đặt mặc định', 'error')
  }
}

async function removeAddress(addressId) {
  if (!window.confirm('Bạn có chắc muốn xóa địa chỉ này?')) return
  try {
    await addressService.deleteAddress(addressId)
    showToast('Đã xóa địa chỉ')
    await fetchAddresses()
  } catch (err) {
    showToast(err.response?.data?.message || 'Không thể xóa địa chỉ', 'error')
  }
}

async function submitPasswordChange() {
  if (passwordForm.new_password !== passwordForm.confirm_password) {
    showToast('Mật khẩu nhập lại không khớp', 'error')
    return
  }
  savingPassword.value = true
  try {
    const res = await userService.changePassword({
      current_password: passwordForm.current_password,
      new_password: passwordForm.new_password,
    })
    passwordForm.current_password = ''
    passwordForm.new_password = ''
    passwordForm.confirm_password = ''
    showPassword.current = false
    showPassword.new = false
    showPassword.confirm = false
    showToast(res.message || 'Đổi mật khẩu thành công')
  } catch (err) {
    showToast(err.response?.data?.message || 'Đổi mật khẩu thất bại', 'error')
  } finally {
    savingPassword.value = false
  }
}

async function copyVoucherCode(code) {
  try {
    await navigator.clipboard.writeText(code)
    showToast(`Đã sao chép mã ${code}`)
  } catch {
    showToast(`Mã giảm giá: ${code}`)
  }
}

const formatCurrency = (val) => Number(val || 0).toLocaleString('vi-VN') + ' đ'
const formatDate = (str) => {
  if (!str) return ''
  const d = new Date(str)
  return Number.isNaN(d.getTime()) ? str : d.toLocaleDateString('vi-VN')
}

async function refreshAccountReadOnly() {
  try {
    const data = await userService.getProfile()
    if (data.stats) stats.value = data.stats
    if (Array.isArray(data.vouchers)) vouchers.value = data.vouchers
    if (data.available_voucher_count !== undefined) availableVoucherCount.value = data.available_voucher_count
    if (data.membership) membership.value = data.membership
    if (Array.isArray(data.tiers)) membershipTiers.value = data.tiers
  } catch {
    // ignore silent refresh errors
  }
}

useRealtimeSync(['order.updated', 'promotions.updated'], refreshAccountReadOnly)

onMounted(() => {
  syncFormFromProfile(profile.value)
  fetchAccountData()
  if (activeTab.value === 'addresses') {
    fetchAddresses()
  }
})
</script>

<style scoped>
.account-active-bar {
  border-left: 3px solid #c92127 !important;
}
.member-banner {
  background: radial-gradient(circle at center, #ffffff 0%, #eef0f3 55%, #e2e5e9 100%);
}
.member-banner--silver {
  background: linear-gradient(135deg, #f8fafc 0%, #e2e8f0 55%, #cbd5e1 100%);
}
.member-banner--gold {
  background: linear-gradient(135deg, #fffbeb 0%, #fef3c7 55%, #fde68a 100%);
}
.member-banner--diamond {
  background: linear-gradient(135deg, #f0f9ff 0%, #e0f2fe 50%, #e0e7ff 100%);
}

.tier-emblem {
  width: 78px;
  height: 78px;
}
.tier-emblem--lg {
  width: 84px;
  height: 84px;
}
.tier-emblem--silver {
  background: linear-gradient(135deg, #94a3b8 0%, #64748b 100%);
  box-shadow: 0 6px 18px rgb(100 116 139 / 30%);
}
.tier-emblem--gold {
  background: linear-gradient(135deg, #fbbf24 0%, #d97706 100%);
  box-shadow: 0 6px 18px rgb(217 119 6 / 35%);
}
.tier-emblem--diamond {
  background: linear-gradient(135deg, #38bdf8 0%, #0284c7 48%, #6366f1 100%);
  box-shadow: 0 6px 18px rgb(14 165 233 / 35%);
}

.tier-pill {
  font-size: 0.78rem;
  letter-spacing: 0.01em;
}
.tier-pill--silver {
  background: linear-gradient(135deg, #64748b 0%, #94a3b8 100%);
  color: #ffffff;
}
.tier-pill--gold {
  background: linear-gradient(135deg, #b45309 0%, #eab308 100%);
  color: #ffffff;
}
.tier-pill--diamond {
  background: linear-gradient(135deg, #0284c7 0%, #06b6d4 50%, #4f46e5 100%);
  color: #ffffff;
}

.tier-progress--silver {
  background: linear-gradient(90deg, #64748b, #94a3b8);
}
.tier-progress--gold {
  background: linear-gradient(90deg, #d97706, #fbbf24);
}
.tier-progress--diamond {
  background: linear-gradient(90deg, #0284c7, #6366f1);
}

.tier-card {
  border: 1.5px solid #e2e8f0;
  background-color: #ffffff;
  transition: transform 0.18s ease, box-shadow 0.18s ease;
}
.tier-card:hover {
  transform: translateY(-2px);
}
.tier-card--silver.tier-card--active {
  border-color: #64748b;
  background: linear-gradient(180deg, #f8fafc 0%, #f1f5f9 100%);
}
.tier-card--gold.tier-card--active {
  border-color: #d97706;
  background: linear-gradient(180deg, #fffbeb 0%, #fef3c7 100%);
}
.tier-card--diamond.tier-card--active {
  border-color: #0284c7;
  background: linear-gradient(180deg, #f0f9ff 0%, #e0f2fe 100%);
}

.tier-accent--silver {
  color: #475569;
}
.tier-accent--gold {
  color: #b45309;
}
.tier-accent--diamond {
  color: #0369a1;
}
.btn-brand-danger {
  background-color: #c92127;
  border-color: #c92127;
  color: #ffffff;
}
.btn-brand-danger:hover:not(:disabled) {
  background-color: #a81b20;
  border-color: #a81b20;
  color: #ffffff;
}
</style>
