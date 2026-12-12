<template>
  <div class="container-fluid py-2">
    <!-- Nút quay lại & Tiêu đề -->
    <div class="d-flex align-items-center mb-4">
      <router-link :to="backToBooksRoute" class="btn btn-light me-3 shadow-sm rounded-circle p-2 d-flex align-items-center justify-content-center" style="width: 40px; height: 40px;">
        <i class="bi bi-arrow-left fs-5"></i>
      </router-link>
      <div>
        <h4 class="fw-bold text-dark mb-0">{{ isEditMode ? 'Chỉnh sửa Sách' : 'Thêm Sách mới' }}</h4>
        <small class="text-muted">{{ isEditMode ? 'Cập nhật thông tin chi tiết' : 'Tạo mới cuốn sách kèm tác giả, hình ảnh và khởi tạo tồn kho' }}</small>
      </div>
    </div>

    <!-- Thông báo lỗi / thành công -->
    <div v-if="alertMsg || validationSummary.length" class="alert alert-danger alert-dismissible fade show shadow-sm" role="alert">
      <div v-if="alertMsg" class="fw-bold mb-1">
        <i class="bi bi-exclamation-triangle-fill me-2"></i>{{ alertMsg }}
      </div>
      <ul v-if="validationSummary.length" class="mb-0 ps-3 small">
        <li v-for="(err, idx) in validationSummary" :key="idx">{{ err }}</li>
      </ul>
      <button type="button" class="btn-close" @click="clearAlert"></button>
    </div>

    <form @submit.prevent="handleSubmit" novalidate>
      <div class="row g-4">
        
        <!-- CỘT TRÁI: Thông tin chính -->
        <div class="col-lg-8">
          
          <!-- KHỐI 1: Thông tin cơ bản -->
          <div class="card border-0 shadow-sm rounded-4 mb-4">
            <div class="card-header bg-white border-bottom-0 pt-4 px-4 pb-0">
              <h5 class="fw-bold mb-0 text-primary"><i class="bi bi-info-circle me-2"></i>1. Thông tin chung</h5>
            </div>
            <div class="card-body p-4">
              <div class="mb-3">
                <label class="form-label fw-bold text-secondary small">Tên sách <span class="text-danger">*</span></label>
                <input
                  type="text"
                  class="form-control"
                  :class="{ 'is-invalid': errors.title }"
                  v-model="form.title"
                  @input="clearFieldError('title')"
                  placeholder="Nhập tên đầy đủ của cuốn sách..."
                >
                <div v-if="errors.title" class="invalid-feedback">{{ errors.title }}</div>
              </div>

              <div class="row g-3 mb-3">
                <div class="col-md-6">
                  <label class="form-label fw-bold text-secondary small">Mã sản phẩm (tối đa 13 chữ số) <span class="text-danger">*</span></label>
                  <input
                    type="text"
                    class="form-control"
                    :class="{ 'is-invalid': errors.isbn }"
                    v-model="form.isbn"
                    maxlength="13"
                    @input="clearFieldError('isbn')"
                    placeholder="Ví dụ: 9786045892345"
                  >
                  <div v-if="errors.isbn" class="invalid-feedback">{{ errors.isbn }}</div>
                </div>
                <div class="col-md-6">
                  <label class="form-label fw-bold text-secondary small">Loại bìa <span class="text-danger">*</span></label>
                  <input 
                    type="text" 
                    class="form-control" 
                    :class="{ 'is-invalid': errors.cover_type }"
                    list="coverTypeOptions" 
                    v-model="form.cover_type" 
                    @input="clearFieldError('cover_type')"
                    placeholder="Chọn gợi ý hoặc tự nhập loại bìa mới..."
                  >
                  <div v-if="errors.cover_type" class="invalid-feedback">{{ errors.cover_type }}</div>
                  <datalist id="coverTypeOptions">
                    <option value="Bìa mềm"></option>
                    <option value="Bìa cứng"></option>
                    <option value="Bìa gập (Tay gập)"></option>
                    <option value="Bìa da"></option>
                    <option value="Bìa áo (Dust jacket)"></option>
                    <option value="Boxset (Bộ hộp)"></option>
                  </datalist>
                </div>
              </div>

              <div class="row g-3 mb-3">
                <div class="col-md-6">
                  <label class="form-label fw-bold text-secondary small">Năm xuất bản <span class="text-danger">*</span></label>
                  <input
                    type="number"
                    class="form-control"
                    :class="{ 'is-invalid': errors.publication_year }"
                    v-model.number="form.publication_year"
                    @input="clearFieldError('publication_year')"
                    placeholder="VD: 2024"
                  >
                  <div v-if="errors.publication_year" class="invalid-feedback">{{ errors.publication_year }}</div>
                </div>
                <div class="col-md-6">
                  <label class="form-label fw-bold text-secondary small">Số trang <span class="text-danger">*</span></label>
                  <input
                    type="number"
                    min="1"
                    class="form-control"
                    :class="{ 'is-invalid': errors.page_count }"
                    v-model.number="form.page_count"
                    @input="clearFieldError('page_count')"
                    placeholder="VD: 320"
                  >
                  <div v-if="errors.page_count" class="invalid-feedback">{{ errors.page_count }}</div>
                </div>
              </div>

              <!-- Kích thước và Trọng lượng (Phục vụ đóng gói & Vận chuyển) -->
              <div class="mb-4 p-3 bg-light rounded-3 border">
                <div class="row g-3">
                  <div class="col-md-3">
                    <label class="form-label fw-bold text-secondary small">Trọng lượng (gram) <span class="text-danger">*</span></label>
                    <input
                      type="number"
                      step="0.1"
                      min="0.1"
                      class="form-control"
                      :class="{ 'is-invalid': errors.weight }"
                      v-model.number="form.weight"
                      @input="clearFieldError('weight')"
                      placeholder="VD: 450"
                    >
                    <div v-if="errors.weight" class="invalid-feedback">{{ errors.weight }}</div>
                  </div>
                  <div class="col-md-3">
                    <label class="form-label fw-bold text-secondary small">Chiều dài (cm) <span class="text-danger">*</span></label>
                    <input
                      type="number"
                      step="0.1"
                      min="0.1"
                      class="form-control"
                      :class="{ 'is-invalid': errors.length }"
                      v-model.number="form.length"
                      @input="clearFieldError('length')"
                      placeholder="VD: 20.5"
                    >
                    <div v-if="errors.length" class="invalid-feedback">{{ errors.length }}</div>
                  </div>
                  <div class="col-md-3">
                    <label class="form-label fw-bold text-secondary small">Chiều rộng (cm) <span class="text-danger">*</span></label>
                    <input
                      type="number"
                      step="0.1"
                      min="0.1"
                      class="form-control"
                      :class="{ 'is-invalid': errors.width }"
                      v-model.number="form.width"
                      @input="clearFieldError('width')"
                      placeholder="VD: 14.5"
                    >
                    <div v-if="errors.width" class="invalid-feedback">{{ errors.width }}</div>
                  </div>
                  <div class="col-md-3">
                    <label class="form-label fw-bold text-secondary small">Độ dày / cao (cm) <span class="text-danger">*</span></label>
                    <input
                      type="number"
                      step="0.1"
                      min="0.1"
                      class="form-control"
                      :class="{ 'is-invalid': errors.height }"
                      v-model.number="form.height"
                      @input="clearFieldError('height')"
                      placeholder="VD: 1.8"
                    >
                    <div v-if="errors.height" class="invalid-feedback">{{ errors.height }}</div>
                  </div>
                  <div class="col-12 mt-1">
                    <small class="text-muted fst-italic">
                      <i class="bi bi-box-seam me-1"></i> Kích thước đóng gói: 
                      <strong>{{ (form.length || 0) }} x {{ (form.width || 0) }} x {{ (form.height || 0) }} cm</strong>
                    </small>
                  </div>
                </div>
              </div>

              <div class="mb-0">
                <label class="form-label fw-bold text-secondary small">Mô tả nội dung sách <span class="text-danger">*</span></label>
                <textarea
                  class="form-control"
                  :class="{ 'is-invalid': errors.description }"
                  rows="4"
                  v-model="form.description"
                  @input="clearFieldError('description')"
                  placeholder="Nhập tóm tắt giới thiệu cuốn sách..."
                ></textarea>
                <div v-if="errors.description" class="invalid-feedback">{{ errors.description }}</div>
              </div>
            </div>
          </div>

          <!-- KHỐI 2: Giá cả & Khuyến mãi -->
          <div class="card border-0 shadow-sm rounded-4 mb-4">
            <div class="card-header bg-white border-bottom-0 pt-4 px-4 pb-0">
              <h5 class="fw-bold mb-0 text-primary"><i class="bi bi-tag me-2"></i>2. Giá cả & Khuyến mãi</h5>
            </div>
            <div class="card-body p-4">
              <div class="row g-3 align-items-start">
                <div class="col-md-4">
                  <label class="form-label fw-bold text-secondary small">Giá niêm yết (Gốc) <span class="text-danger">*</span></label>
                  <div class="input-group" :class="{ 'has-validation': errors.price }">
                    <input
                      type="number"
                      min="1"
                      step="1000"
                      class="form-control"
                      :class="{ 'is-invalid': errors.price }"
                      v-model.number="form.price"
                      @input="clearFieldError('price')"
                      placeholder="0"
                    >
                    <span class="input-group-text">đ</span>
                    <div v-if="errors.price" class="invalid-feedback">{{ errors.price }}</div>
                  </div>
                </div>
                <div class="col-md-4">
                  <label class="form-label fw-bold text-secondary small">Giảm giá (%) <span class="text-danger">*</span></label>
                  <div class="input-group" :class="{ 'has-validation': errors.discount_percent }">
                    <input
                      type="number"
                      min="0"
                      max="100"
                      class="form-control"
                      :class="{ 'is-invalid': errors.discount_percent }"
                      v-model.number="form.discount_percent"
                      @input="clearFieldError('discount_percent')"
                    >
                    <span class="input-group-text">%</span>
                    <div v-if="errors.discount_percent" class="invalid-feedback">{{ errors.discount_percent }}</div>
                  </div>
                </div>
                <div class="col-md-4">
                  <label class="form-label fw-bold text-secondary small">Giá bán thực tế (Preview)</label>
                  <div class="fs-5 fw-bold text-danger py-1">
                    {{ computedCurrentPrice }}
                  </div>
                </div>
              </div>
            </div>
          </div>

          <!-- KHỐI 3: Tác giả & Dịch giả (Tìm kiếm thông minh & Thêm nhanh) -->
          <div class="card border-0 shadow-sm rounded-4 mb-4">
            <div class="card-header bg-white border-bottom-0 pt-4 px-4 pb-0 d-flex justify-content-between align-items-center">
              <div>
                <h5 class="fw-bold mb-0 text-primary"><i class="bi bi-people me-2"></i>3. Danh sách Tác giả / Dịch giả <span class="text-danger">*</span></h5>
                <small class="text-muted" style="font-size: 11px;">Gõ tên để tìm kiếm nhanh hoặc bấm "+" để tạo mới tác giả ngay tại đây</small>
              </div>
              <div class="d-flex gap-2">
                <button type="button" class="btn btn-sm btn-outline-success" @click="openQuickAuthorModal" title="Tạo tác giả mới ngay">
                  <i class="bi bi-person-plus-fill me-1"></i>Tạo tác giả mới
                </button>
                <button type="button" class="btn btn-sm btn-outline-primary" @click="addAuthorRow">
                  <i class="bi bi-plus me-1"></i>Thêm dòng
                </button>
              </div>
            </div>
            <div class="card-body p-4">
              <div v-if="errors.authors" class="alert alert-danger py-2 px-3 small mb-3">
                <i class="bi bi-exclamation-circle me-1"></i>{{ errors.authors }}
              </div>
              <div v-if="form.authors.length === 0" class="text-center py-3 text-muted small border rounded-3 bg-light">
                Chưa có tác giả nào. Hãy bấm "Thêm dòng" ở trên.
              </div>
              
              <div v-for="(item, index) in form.authors" :key="index" class="mb-3 p-3 rounded-3 bg-light border" :class="{ 'border-danger': errors.authors && !item.author_id }">
                <div class="row g-2 align-items-center">
                  <!-- Cột Chọn / Tìm kiếm tác giả -->
                  <div class="col-md-7 position-relative">
                    <div class="input-group">
                      <span class="input-group-text bg-white border-end-0 text-muted"><i class="bi bi-search"></i></span>
                      <input 
                        type="text" 
                        class="form-control border-start-0 shadow-none" 
                        v-model="item.searchKeyword"
                        placeholder="Gõ tên tác giả để tìm..."
                        @focus="item.showDropdown = true"
                        @input="item.showDropdown = true"
                      >
                      <button 
                        v-if="item.author_id" 
                        class="btn btn-outline-secondary" 
                        type="button" 
                        @click="clearAuthorSelection(item)"
                        title="Hủy chọn"
                      >
                        <i class="bi bi-x-circle"></i>
                      </button>
                    </div>

                    <!-- Dropdown gợi ý tìm kiếm -->
                    <div 
                      v-if="item.showDropdown" 
                      class="position-absolute bg-white shadow-lg border rounded-3 w-100 mt-1 py-1 overflow-auto" 
                      style="max-height: 200px; z-index: 1050; top: 100%; left: 0;"
                    >
                      <div 
                        v-for="auth in filterAuthors(item.searchKeyword)" 
                        :key="auth.author_id"
                        class="px-3 py-2 cursor-pointer dropdown-item-author border-bottom"
                        @click="selectAuthor(item, auth)"
                      >
                        <div class="fw-bold text-dark">{{ auth.author_name }}</div>
                        <small class="text-muted text-truncate d-block" style="font-size: 11px;">{{ auth.bio || 'Chưa có tiểu sử' }}</small>
                      </div>
                      <div v-if="filterAuthors(item.searchKeyword).length === 0" class="px-3 py-2 text-muted small text-center">
                        Không tìm thấy "{{ item.searchKeyword }}". 
                        <a href="#" class="text-primary fw-bold text-decoration-none d-block mt-1" @click.prevent="openQuickAuthorModalWithKeyword(item.searchKeyword)">
                          + Bấm vào đây để tạo nhanh tác giả này
                        </a>
                      </div>
                    </div>
                  </div>

                  <!-- Cột Chọn vai trò -->
                  <div class="col-md-4">
                    <select class="form-select shadow-none" v-model="item.role">
                      <option value="author">Tác giả</option>
                      <option value="translator">Dịch giả</option>
                    </select>
                  </div>

                  <!-- Nút Xóa dòng -->
                  <div class="col-md-1 text-end">
                    <button type="button" class="btn btn-outline-danger btn-sm p-2 w-100 d-flex align-items-center justify-content-center" @click="removeAuthorRow(index)" :disabled="form.authors.length <= 1" title="Xóa dòng này">
                      <i class="bi bi-trash"></i>
                    </button>
                  </div>
                </div>

                <!-- Hiển thị badge xác nhận đã chọn bên dưới -->
                <div v-if="item.author_id" class="mt-2 pt-1 border-top">
                  <small class="text-success fw-bold">
                    <i class="bi bi-check-circle-fill me-1"></i>Đã chọn thành công: {{ getAuthorName(item.author_id) }}
                  </small>
                </div>
              </div>
            </div>
          </div>

        </div>

        <!-- CỘT PHẢI: Phân loại, Trạng thái & Upload Hình ảnh -->
        <div class="col-lg-4">
          
          <!-- Phân loại & Xuất bản -->
          <div class="card border-0 shadow-sm rounded-4 mb-4">
            <div class="card-header bg-white border-bottom-0 pt-4 px-4 pb-0">
              <h5 class="fw-bold mb-0 text-primary"><i class="bi bi-folder2-open me-2"></i>Phân loại</h5>
            </div>
            <div class="card-body p-4">
              <div class="mb-3">
                <label class="form-label fw-bold text-secondary small">Thể loại sách <span class="text-danger">*</span></label>
                <select
                  class="form-select"
                  :class="{ 'is-invalid': errors.category_id }"
                  v-model="form.category_id"
                  @change="clearFieldError('category_id')"
                >
                  <option value="" disabled>-- Chọn thể loại --</option>
                  <option v-for="cat in categoriesList" :key="cat.category_id" :value="cat.category_id">
                    {{ cat.category_name }}
                  </option>
                </select>
                <div v-if="errors.category_id" class="invalid-feedback">{{ errors.category_id }}</div>
              </div>

              <div class="mb-3">
                <label class="form-label fw-bold text-secondary small">Nhà xuất bản <span class="text-danger">*</span></label>
                <select
                  class="form-select"
                  :class="{ 'is-invalid': errors.publisher_id }"
                  v-model="form.publisher_id"
                  @change="clearFieldError('publisher_id')"
                >
                  <option :value="null" disabled>-- Chọn nhà xuất bản --</option>
                  <option v-for="pub in publishersList" :key="pub.publisher_id" :value="pub.publisher_id">
                    {{ pub.publisher_name }}
                  </option>
                </select>
                <div v-if="errors.publisher_id" class="invalid-feedback">{{ errors.publisher_id }}</div>
              </div>

              <div class="mb-3">
                <label class="form-label fw-bold text-secondary small">Nhà cung cấp <span class="text-danger">*</span></label>
                <select
                  class="form-select"
                  :class="{ 'is-invalid': errors.supplier_id }"
                  v-model="form.supplier_id"
                  @change="clearFieldError('supplier_id')"
                >
                  <option :value="null" disabled>-- Chọn nhà cung cấp --</option>
                  <option v-for="sup in suppliersList" :key="sup.supplier_id" :value="sup.supplier_id">
                    {{ sup.supplier_name }}{{ sup.is_active === false ? ' (Ngừng hợp tác)' : '' }}
                  </option>
                </select>
                <div v-if="errors.supplier_id" class="invalid-feedback">{{ errors.supplier_id }}</div>
              </div>

              <!-- Tag sách cố định (Sách mới, Độc quyền, Giới hạn) -->
              <div class="mb-3">
                <label class="form-label fw-bold text-secondary small d-block mb-1">Nhãn phân loại đặc biệt</label>
                <div v-if="tagsList.length" class="d-flex flex-wrap gap-2">
                  <button
                    v-for="tag in tagsList"
                    :key="tag.tag_id"
                    type="button"
                    class="btn btn-sm rounded-pill tag-chip"
                    :style="tagChipStyle(tag, form.tag_ids.includes(tag.tag_id))"
                    :aria-pressed="form.tag_ids.includes(tag.tag_id)"
                    @click="toggleTag(tag.tag_id)"
                  >
                    <i v-if="form.tag_ids.includes(tag.tag_id)" class="bi bi-check-lg me-1"></i>{{ tag.tag_name }}
                  </button>
                </div>
                <small class="text-muted d-block mt-1" style="font-size: 11px;">
                  Sách gắn nhãn sẽ tự động hiển thị ở mục tương ứng trên Trang chủ.
                </small>
              </div>

              <div class="form-check form-switch pt-2">
                <input class="form-check-input" type="checkbox" role="switch" id="activeSwitch" v-model="form.is_active">
                <label class="form-check-label fw-bold small text-secondary" for="activeSwitch">Hiển thị bán trên website</label>
              </div>
            </div>
          </div>

          <!-- Quản lý Hình ảnh & Upload Multer -->
          <div class="card border-0 shadow-sm rounded-4 mb-4" :class="{ 'border border-danger': errors.images }">
            <div class="card-header bg-white border-bottom-0 pt-4 px-4 pb-0 d-flex justify-content-between align-items-center">
              <h5 class="fw-bold mb-0 text-primary">
                <i class="bi bi-image me-2"></i>Hình ảnh bìa sách <span class="text-danger">*</span>
              </h5>
              <span
                class="badge rounded-pill"
                :class="form.images.length >= MAX_BOOK_IMAGES ? 'text-bg-warning' : 'text-bg-light border text-secondary'"
              >
                {{ form.images.length }}/{{ MAX_BOOK_IMAGES }} ảnh
              </span>
            </div>
            <div class="card-body p-4">
              <!-- Nút chọn file tải lên -->
              <div class="mb-3">
                <label
                  class="btn btn-outline-primary w-100 py-2 border-dashed d-flex align-items-center justify-content-center"
                  :class="isUploading || form.images.length >= MAX_BOOK_IMAGES ? 'disabled opacity-50' : 'cursor-pointer'"
                >
                  <i class="bi bi-cloud-arrow-up me-2 fs-5"></i>
                  <span>
                    {{ isUploading
                      ? 'Đang tải ảnh lên...'
                      : form.images.length >= MAX_BOOK_IMAGES
                        ? `Đã đạt giới hạn tối đa ${MAX_BOOK_IMAGES} ảnh`
                        : 'Tải ảnh từ máy tính' }}
                  </span>
                  <input
                    type="file"
                    class="d-none"
                    accept="image/jpeg,image/png,image/webp"
                    multiple
                    @change="handleFileUpload"
                    :disabled="isUploading || form.images.length >= MAX_BOOK_IMAGES"
                  >
                </label>
                <small class="text-muted d-block text-center mt-1" style="font-size: 11px;">
                  Chấp nhận JPG, PNG, WEBP (Tối đa 5MB/ảnh, tối thiểu 1 và tối đa {{ MAX_BOOK_IMAGES }} ảnh)
                </small>
                <div v-if="errors.images" class="text-danger small mt-2 fw-semibold">
                  <i class="bi bi-exclamation-circle me-1"></i>{{ errors.images }}
                </div>
              </div>

              <!-- Danh sách preview ảnh -->
              <div v-if="form.images.length === 0" class="text-center py-4 text-muted small border rounded-3 bg-light">
                Chưa có hình ảnh nào.
              </div>
              <div v-else class="d-flex flex-column gap-2">
                <div 
                  v-for="(img, idx) in form.images" 
                  :key="idx" 
                  class="d-flex align-items-center p-2 border rounded-3"
                  :class="{ 'border-primary bg-primary-subtle': img.is_primary }"
                >
                  <img :src="getImageUrl(img.image_url)" alt="thumb" class="rounded me-2" style="width: 45px; height: 60px; object-fit: cover;">
                  <div class="flex-grow-1 overflow-hidden">
                    <div class="form-check">
                      <input 
                        class="form-check-input" 
                        type="radio" 
                        name="primaryImgRadio" 
                        :id="`imgRadio${idx}`" 
                        :checked="img.is_primary"
                        @change="setPrimaryImage(idx)"
                      >
                      <label class="form-check-label small fw-bold cursor-pointer" :for="`imgRadio${idx}`">
                        {{ img.is_primary ? 'Ảnh chính' : 'Ảnh phụ' }}
                      </label>
                    </div>
                  </div>
                  <button type="button" class="btn btn-sm btn-outline-danger p-1" @click="removeImage(idx)">
                    <i class="bi bi-trash"></i>
                  </button>
                </div>
              </div>
            </div>
          </div>

          <!-- Nút Lưu -->
          <div class="d-flex gap-2">
            <router-link :to="backToBooksRoute" class="btn btn-light w-50 py-2 fw-bold">Hủy bỏ</router-link>
            <button type="submit" class="btn btn-primary w-50 py-2 fw-bold shadow-sm" :disabled="isSaving">
              <span v-if="isSaving" class="spinner-border spinner-border-sm me-2"></span>
              {{ isEditMode ? 'Cập nhật' : 'Tạo sách' }}
            </button>
          </div>

        </div>

      </div>
    </form>

    <!-- Modal Thêm nhanh Tác giả (Popup trực tiếp không cần rời trang) -->
    <div v-if="showQuickAuthorModal" class="modal-backdrop fade show" style="opacity: 0.5;"></div>
    <div v-if="showQuickAuthorModal" class="modal fade show d-block" tabindex="-1">
      <div class="modal-dialog modal-dialog-centered">
        <div class="modal-content border-0 shadow-lg rounded-4">
          <div class="modal-header border-bottom-0 pb-0">
            <h5 class="modal-title fw-bold text-success"><i class="bi bi-person-plus me-2"></i>Thêm nhanh Tác giả</h5>
            <button type="button" class="btn-close" @click="showQuickAuthorModal = false"></button>
          </div>
          <div class="modal-body">
            <div v-if="quickAuthorError" class="alert alert-danger py-2 small">{{ quickAuthorError }}</div>
            <div class="mb-3">
              <label class="form-label fw-bold text-secondary small">Tên tác giả <span class="text-danger">*</span></label>
              <input type="text" class="form-control" v-model="quickAuthorForm.author_name" placeholder="Ví dụ: Haruki Murakami" required>
            </div>
            <div class="mb-3">
              <label class="form-label fw-bold text-secondary small">Tiểu sử ngắn</label>
              <textarea class="form-control" rows="2" v-model="quickAuthorForm.bio" placeholder="Tóm tắt tiểu sử tác giả..."></textarea>
            </div>
            <div class="d-flex justify-content-end gap-2">
              <button type="button" class="btn btn-light" @click="showQuickAuthorModal = false">Hủy</button>
              <button type="button" class="btn btn-success px-4" :disabled="isQuickAuthorSaving" @click="handleSaveQuickAuthor">
                <span v-if="isQuickAuthorSaving" class="spinner-border spinner-border-sm me-2"></span>
                Tạo và chọn ngay
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>

  </div>
</template>

<script setup>
import { ref, reactive, computed, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { 
  bookService, 
  categoryService, 
  authorService, 
  publisherService,
  supplierService,
  tagService
} from '@/services/adminService'

const route = useRoute()
const router = useRouter()

const isEditMode = computed(() => !!route.params.id)
const backToBooksRoute = computed(() => ({
  path: '/admin/books',
  query: { ...route.query }
}))
const isSaving = ref(false)
const isUploading = ref(false)
const alertMsg = ref('')
const validationSummary = ref([])

const MAX_BOOK_IMAGES = 10
const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024
const ALLOWED_IMAGE_MIME = ['image/jpeg', 'image/png', 'image/webp']
const ALLOWED_IMAGE_EXT = /\.(jpe?g|png|webp)$/i

const errors = reactive({
  title: '',
  isbn: '',
  cover_type: '',
  publication_year: '',
  page_count: '',
  weight: '',
  length: '',
  width: '',
  height: '',
  description: '',
  price: '',
  discount_percent: '',
  authors: '',
  category_id: '',
  publisher_id: '',
  supplier_id: '',
  images: ''
})

const clearFieldError = (field) => {
  if (errors[field]) errors[field] = ''
}

const clearAllErrors = () => {
  Object.keys(errors).forEach((key) => {
    errors[key] = ''
  })
  validationSummary.value = []
  alertMsg.value = ''
}

const clearAlert = () => {
  alertMsg.value = ''
  validationSummary.value = []
}

// Dropdowns data
const categoriesList = ref([])
const authorsList = ref([])
const publishersList = ref([])
const suppliersList = ref([])
const tagsList = ref([])

// Form state
const form = reactive({
  title: '',
  isbn: '',
  cover_type: 'Bìa mềm',
  price: 0,
  discount_percent: 0,
  description: '',
  publication_year: new Date().getFullYear(),
  page_count: null,
  weight: null,
  length: null,
  width: null,
  height: null,
  category_id: '',
  publisher_id: null,
  supplier_id: null,
  is_active: true,
  tag_ids: [],
  authors: [{ author_id: '', role: 'author', searchKeyword: '', showDropdown: false }],
  images: []
})

// Quick author modal state
const showQuickAuthorModal = ref(false)
const isQuickAuthorSaving = ref(false)
const quickAuthorError = ref('')
const quickAuthorForm = reactive({ author_name: '', bio: '' })

// Lọc tác giả theo từ khóa
const filterAuthors = (keyword) => {
  if (!keyword || !keyword.trim()) return authorsList.value
  const kw = keyword.toLowerCase().trim()
  return authorsList.value.filter(a => a.author_name.toLowerCase().includes(kw))
}

const selectAuthor = (item, auth) => {
  item.author_id = auth.author_id
  item.searchKeyword = auth.author_name
  item.showDropdown = false
  clearFieldError('authors')
}

const clearAuthorSelection = (item) => {
  item.author_id = ''
  item.searchKeyword = ''
  item.showDropdown = true
}

const getAuthorName = (id) => {
  const found = authorsList.value.find(a => a.author_id === id)
  return found ? found.author_name : ''
}

const openQuickAuthorModal = () => {
  quickAuthorForm.author_name = ''
  quickAuthorForm.bio = ''
  quickAuthorError.value = ''
  showQuickAuthorModal.value = true
}

const openQuickAuthorModalWithKeyword = (keyword) => {
  quickAuthorForm.author_name = keyword || ''
  quickAuthorForm.bio = ''
  quickAuthorError.value = ''
  showQuickAuthorModal.value = true
}

const handleSaveQuickAuthor = async () => {
  if (!quickAuthorForm.author_name.trim()) {
    quickAuthorError.value = 'Vui lòng nhập tên tác giả'
    return
  }
  try {
    isQuickAuthorSaving.value = true
    quickAuthorError.value = ''
    const newAuthor = await authorService.create({
      author_name: quickAuthorForm.author_name.trim(),
      bio: quickAuthorForm.bio
    })
    // Thêm vào danh sách tác giả hiện tại
    authorsList.value.push(newAuthor)

    // Nếu đang đứng ở một dòng tác giả, tự động gán luôn
    const emptyRow = form.authors.find(a => !a.author_id)
    if (emptyRow) {
      selectAuthor(emptyRow, newAuthor)
    } else {
      form.authors.push({
        author_id: newAuthor.author_id,
        role: 'author',
        searchKeyword: newAuthor.author_name,
        showDropdown: false
      })
    }

    showQuickAuthorModal.value = false
  } catch (error) {
    quickAuthorError.value = error.response?.data?.message || 'Lỗi tạo tác giả: ' + error.message
  } finally {
    isQuickAuthorSaving.value = false
  }
}

// Tính giá bán thực tế
const computedCurrentPrice = computed(() => {
  const p = Number(form.price) || 0
  const d = Number(form.discount_percent) || 0
  const current = p * (1 - d / 100)
  return Math.round(current).toLocaleString('vi-VN') + ' đ'
})

// Tác giả Actions
const addAuthorRow = () => {
  form.authors.push({ author_id: '', role: 'author', searchKeyword: '', showDropdown: false })
}

const removeAuthorRow = (index) => {
  form.authors.splice(index, 1)
}

// Upload file ảnh thật qua Multer (hỗ trợ chọn nhiều ảnh, giới hạn tối đa 10 ảnh)
const handleFileUpload = async (e) => {
  const files = Array.from(e.target.files || [])
  if (files.length === 0) return

  const remainingSlots = MAX_BOOK_IMAGES - form.images.length
  if (remainingSlots <= 0) {
    errors.images = `Chỉ được tải lên tối đa ${MAX_BOOK_IMAGES} ảnh cho mỗi cuốn sách. Vui lòng xóa bớt ảnh cũ nếu muốn thêm ảnh mới.`
    e.target.value = ''
    return
  }

  if (files.length > remainingSlots) {
    errors.images = `Bạn đã chọn ${files.length} ảnh nhưng chỉ được phép tải thêm tối đa ${remainingSlots} ảnh nữa (giới hạn tối đa ${MAX_BOOK_IMAGES} ảnh/sách).`
    e.target.value = ''
    return
  }

  // Kiểm tra định dạng và dung lượng từng file trước khi upload
  const invalidFiles = []
  for (const file of files) {
    const validMime = ALLOWED_IMAGE_MIME.includes(file.type)
    const validExt = ALLOWED_IMAGE_EXT.test(file.name)
    if (!validMime || !validExt) {
      invalidFiles.push(`"${file.name}" không đúng định dạng (chỉ chấp nhận JPG, PNG, WEBP)`)
      continue
    }
    if (file.size > MAX_IMAGE_SIZE_BYTES) {
      const sizeMb = (file.size / (1024 * 1024)).toFixed(1)
      invalidFiles.push(`"${file.name}" có dung lượng ${sizeMb}MB vượt quá giới hạn 5MB`)
    }
  }

  if (invalidFiles.length > 0) {
    errors.images = `Không thể tải ảnh lên: ${invalidFiles.join('; ')}.`
    e.target.value = ''
    return
  }

  try {
    isUploading.value = true
    errors.images = ''
    alertMsg.value = ''

    for (const file of files) {
      if (form.images.length >= MAX_BOOK_IMAGES) break
      const res = await bookService.uploadImage(file)
      const isFirst = form.images.length === 0
      form.images.push({
        image_url: res.image_url,
        is_primary: isFirst
      })
    }
  } catch (error) {
    errors.images = error.response?.data?.message || 'Lỗi tải ảnh lên: ' + error.message
  } finally {
    isUploading.value = false
    e.target.value = ''
  }
}

const setPrimaryImage = (selectedIndex) => {
  form.images.forEach((img, idx) => {
    img.is_primary = idx === selectedIndex
  })
}

const removeImage = (index) => {
  const removed = form.images.splice(index, 1)[0]
  // Nếu vừa xóa ảnh chính mà vẫn còn ảnh khác, đặt ảnh đầu tiên làm ảnh chính
  if (removed.is_primary && form.images.length > 0) {
    form.images[0].is_primary = true
  }
}

const getImageUrl = (url) => {
  if (url && url.startsWith('/uploads')) {
    return `http://localhost:5000${url}`
  }
  return url || 'https://via.placeholder.com/150x200?text=No+Cover'
}

// Load dropdowns
const loadDropdowns = async () => {
  try {
    const [cats, auths, pubs, sups, tags] = await Promise.all([
      categoryService.getAll(),
      authorService.getAll(),
      publisherService.getAll(),
      supplierService.getOptions(),
      tagService.getAll().catch(() => [])
    ])
    categoriesList.value = cats
    authorsList.value = auths
    publishersList.value = pubs
    suppliersList.value = Array.isArray(sups) ? sups : (sups?.suppliers || sups?.data || [])
    tagsList.value = Array.isArray(tags) ? tags : []
  } catch (error) {
    console.error('Lỗi tải danh mục dropdown:', error)
  }
}

// Load chi tiết sách khi ở chế độ Edit
const loadBookDetails = async (id) => {
  try {
    const book = await bookService.getById(id)
    form.title = book.title
    form.isbn = book.isbn || ''
    form.cover_type = book.cover_type || 'Bìa mềm'
    form.price = Number(book.price)
    form.discount_percent = Number(book.discount_percent) || 0
    form.description = book.description || ''
    form.publication_year = book.publication_year
    form.page_count = book.page_count
    form.weight = book.weight
    form.length = book.length
    form.width = book.width
    form.height = book.height
    form.category_id = book.category_id
    form.publisher_id = book.publisher_id
    form.supplier_id = book.supplier_id || null
    // Giữ NCC hiện tại trong ô chọn kể cả khi đã ngừng hợp tác (tránh mất khi lưu)
    if (book.supplier && !suppliersList.value.some(s => s.supplier_id === book.supplier.supplier_id)) {
      suppliersList.value.push(book.supplier)
    }
    form.is_active = book.is_active
    form.tag_ids = (book.tags || []).map(t => t.tag_id)

    // Map tác giả
    if (book.book_authors && book.book_authors.length > 0) {
      form.authors = book.book_authors.map(ba => ({
        author_id: ba.author_id,
        role: ba.role || 'author',
        searchKeyword: ba.author?.author_name || getAuthorName(ba.author_id),
        showDropdown: false
      }))
    }

    // Map ảnh (giữ lại image_id để bảo toàn embedding_vector)
    if (book.images && book.images.length > 0) {
      form.images = book.images.map(img => ({
        image_id: img.image_id,
        image_url: img.image_url,
        is_primary: img.is_primary
      }))
    }
  } catch (error) {
    alertMsg.value = 'Lỗi tải thông tin sách: ' + (error.response?.data?.message || error.message)
  }
}

// ===== Tag sách =====
const toggleTag = (tagId) => {
  const idx = form.tag_ids.indexOf(tagId)
  if (idx === -1) form.tag_ids.push(tagId)
  else form.tag_ids.splice(idx, 1)
}

// Tag đã chọn: nền màu tag; chưa chọn: viền màu tag
const tagChipStyle = (tag, selected) => selected
  ? { backgroundColor: tag.color, borderColor: tag.color, color: '#fff' }
  : { backgroundColor: '#fff', borderColor: tag.color, color: tag.color }

const isBlankNumber = (val) => val === null || val === undefined || val === '' || Number.isNaN(Number(val))

// Validate toàn bộ form thêm/sửa sách
const validateForm = () => {
  clearAllErrors()
  const list = []
  const setErr = (field, msg) => {
    errors[field] = msg
    list.push(msg)
  }

  // 1. Tên sách
  const title = (form.title || '').trim()
  if (!title) {
    setErr('title', 'Tên sách không được để trống.')
  } else if (title.length > 255) {
    setErr('title', 'Tên sách không được vượt quá 255 ký tự.')
  }

  // 2. Mã sản phẩm (chỉ gồm chữ số, tối đa 13 chữ số)
  const rawIsbn = (form.isbn || '').trim()
  if (!rawIsbn) {
    setErr('isbn', 'Mã sản phẩm không được để trống.')
  } else {
    const cleanIsbn = rawIsbn.replace(/[-\s]/g, '')
    if (!/^\d{1,13}$/.test(cleanIsbn)) {
      setErr('isbn', 'Mã sản phẩm không hợp lệ (chỉ gồm chữ số, tối đa 13 chữ số).')
    }
  }

  // 3. Loại bìa
  const coverType = (form.cover_type || '').trim()
  if (!coverType) {
    setErr('cover_type', 'Loại bìa không được để trống.')
  } else if (coverType.length > 50) {
    setErr('cover_type', 'Loại bìa không được vượt quá 50 ký tự.')
  }

  // 4. Năm xuất bản
  const maxYear = new Date().getFullYear() + 1
  if (isBlankNumber(form.publication_year)) {
    setErr('publication_year', 'Năm xuất bản không được để trống.')
  } else {
    const year = Number(form.publication_year)
    if (!Number.isInteger(year) || year < 1900 || year > maxYear) {
      setErr('publication_year', `Năm xuất bản phải là số nguyên từ 1900 đến ${maxYear}.`)
    }
  }

  // 5. Số trang
  if (isBlankNumber(form.page_count)) {
    setErr('page_count', 'Số trang không được để trống.')
  } else {
    const pages = Number(form.page_count)
    if (!Number.isInteger(pages) || pages <= 0) {
      setErr('page_count', 'Số trang phải là số nguyên lớn hơn 0.')
    }
  }

  // 6. Trọng lượng & Kích thước
  if (isBlankNumber(form.weight)) {
    setErr('weight', 'Trọng lượng không được để trống.')
  } else if (Number(form.weight) <= 0) {
    setErr('weight', 'Trọng lượng phải lớn hơn 0 gram.')
  }

  if (isBlankNumber(form.length)) {
    setErr('length', 'Chiều dài không được để trống.')
  } else if (Number(form.length) <= 0) {
    setErr('length', 'Chiều dài phải lớn hơn 0 cm.')
  }

  if (isBlankNumber(form.width)) {
    setErr('width', 'Chiều rộng không được để trống.')
  } else if (Number(form.width) <= 0) {
    setErr('width', 'Chiều rộng phải lớn hơn 0 cm.')
  }

  if (isBlankNumber(form.height)) {
    setErr('height', 'Độ dày / cao không được để trống.')
  } else if (Number(form.height) <= 0) {
    setErr('height', 'Độ dày / cao phải lớn hơn 0 cm.')
  }

  // 7. Mô tả nội dung sách
  if (!(form.description || '').trim()) {
    setErr('description', 'Mô tả nội dung sách không được để trống.')
  }

  // 8. Giá niêm yết & Giảm giá
  if (isBlankNumber(form.price)) {
    setErr('price', 'Giá niêm yết không được để trống.')
  } else if (Number(form.price) <= 0) {
    setErr('price', 'Giá niêm yết phải lớn hơn 0 đ.')
  }

  if (isBlankNumber(form.discount_percent)) {
    setErr('discount_percent', 'Phần trăm giảm giá không được để trống (nhập 0 nếu không giảm).')
  } else {
    const dp = Number(form.discount_percent)
    if (dp < 0 || dp > 100) {
      setErr('discount_percent', 'Phần trăm giảm giá phải nằm trong khoảng từ 0% đến 100%.')
    }
  }

  // 9. Tác giả / Dịch giả
  if (!form.authors || form.authors.length === 0) {
    setErr('authors', 'Vui lòng thêm và chọn ít nhất 1 tác giả/dịch giả cho cuốn sách.')
  } else {
    const missingRowIndex = form.authors.findIndex(a => !a.author_id)
    if (missingRowIndex !== -1) {
      setErr('authors', `Dòng tác giả số ${missingRowIndex + 1} chưa chọn tác giả từ danh sách (hoặc bấm xóa dòng thừa).`)
    } else {
      const seen = new Set()
      const duplicate = form.authors.some(a => {
        const key = `${a.author_id}-${a.role || 'author'}`
        if (seen.has(key)) return true
        seen.add(key)
        return false
      })
      if (duplicate) {
        setErr('authors', 'Danh sách tác giả/dịch giả bị trùng lặp cùng vai trò. Vui lòng xóa dòng trùng.')
      }
    }
  }

  // 10. Thể loại, Nhà xuất bản, Nhà cung cấp
  if (!form.category_id) {
    setErr('category_id', 'Vui lòng chọn thể loại sách.')
  }
  if (!form.publisher_id) {
    setErr('publisher_id', 'Vui lòng chọn nhà xuất bản.')
  }
  if (!form.supplier_id) {
    setErr('supplier_id', 'Vui lòng chọn nhà cung cấp.')
  }

  // 11. Hình ảnh bìa sách (1 đến 10 ảnh)
  if (!form.images || form.images.length === 0) {
    setErr('images', 'Vui lòng tải lên ít nhất 1 hình ảnh bìa sách.')
  } else if (form.images.length > MAX_BOOK_IMAGES) {
    setErr('images', `Chỉ được phép tải lên tối đa ${MAX_BOOK_IMAGES} hình ảnh (hiện có ${form.images.length} ảnh).`)
  }

  if (list.length > 0) {
    alertMsg.value = `Vui lòng hoàn thiện đầy đủ thông tin trước khi lưu (còn ${list.length} mục thiếu hoặc chưa hợp lệ):`
    validationSummary.value = list
    window.scrollTo({ top: 0, behavior: 'smooth' })
    return false
  }
  return true
}

// Submit Form
const handleSubmit = async () => {
  if (!validateForm()) return

  try {
    isSaving.value = true
    const validAuthors = form.authors.filter(a => a.author_id)
    const payload = {
      ...form,
      title: form.title.trim(),
      isbn: form.isbn.trim(),
      cover_type: form.cover_type.trim(),
      description: form.description.trim(),
      publication_year: Number(form.publication_year),
      page_count: Number(form.page_count),
      weight: Number(form.weight),
      length: Number(form.length),
      width: Number(form.width),
      height: Number(form.height),
      price: Number(form.price),
      discount_percent: Number(form.discount_percent),
      authors: validAuthors
    }

    if (isEditMode.value) {
      await bookService.update(route.params.id, payload)
    } else {
      await bookService.create(payload)
    }

    // Truyền thông báo thành công sang trang danh sách qua history state
    router.push({
      path: '/admin/books',
      query: isEditMode.value ? { ...route.query } : {},
      state: { flash: `Đã ${isEditMode.value ? 'cập nhật' : 'thêm'} sách "${form.title.trim()}" thành công!` }
    })
  } catch (error) {
    const resData = error.response?.data
    alertMsg.value = resData?.message || 'Lỗi lưu thông tin sách: ' + error.message
    if (Array.isArray(resData?.errors) && resData.errors.length > 0) {
      validationSummary.value = resData.errors
    }
    window.scrollTo({ top: 0, behavior: 'smooth' })
  } finally {
    isSaving.value = false
  }
}

onMounted(async () => {
  await loadDropdowns()
  if (isEditMode.value) {
    await loadBookDetails(route.params.id)
  }
})
</script>

<style scoped>
.border-dashed {
  border-style: dashed !important;
  border-width: 2px !important;
}
.cursor-pointer {
  cursor: pointer;
}
.dropdown-item-author:hover {
  background-color: #f0f4f8;
}
.tag-chip {
  border-width: 1.5px;
  font-weight: 600;
  font-size: 12px;
  padding: 2px 12px;
  transition: transform 0.1s;
}
.tag-chip:hover {
  transform: translateY(-1px);
}
</style>
