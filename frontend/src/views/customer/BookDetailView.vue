<template>
  <div class="book-detail-page bg-light py-4 min-vh-100">
    <div class="container">
      
      <!-- Loading Skeleton -->
      <div v-if="isLoading" class="py-5 text-center">
        <div class="spinner-border text-danger" role="status">
          <span class="visually-hidden">Đang tải dữ liệu...</span>
        </div>
        <p class="text-muted mt-2">Đang tải thông tin chi tiết sách...</p>
      </div>

      <!-- Lỗi không tìm thấy sách -->
      <div v-else-if="errorMessage" class="bg-white rounded-4 shadow-sm p-5 text-center my-4">
        <i class="bi bi-exclamation-triangle text-warning fs-1 mb-3 d-block"></i>
        <h4 class="fw-bold text-dark mb-2">{{ errorMessage }}</h4>
        <p class="text-muted mb-4">Cuốn sách bạn đang tìm kiếm có thể đã ngừng kinh doanh hoặc đường dẫn không chính xác.</p>
        <router-link to="/" class="btn btn-danger px-4 py-2 rounded-pill fw-semibold">
          <i class="bi bi-arrow-left me-2"></i> Quay lại trang chủ
        </router-link>
      </div>

      <!-- Nội dung chi tiết sách -->
      <div v-else-if="book">
        
        <!-- 1. BREADCRUMB -->
        <nav aria-label="breadcrumb" class="mb-3">
          <ol class="breadcrumb small mb-0 py-2">
            <li class="breadcrumb-item">
              <router-link to="/" class="text-decoration-none text-muted">Trang chủ</router-link>
            </li>
            <li class="breadcrumb-item" v-if="book.category">
              <router-link 
                :to="{ path: '/', query: { category: book.category.category_id } }" 
                class="text-decoration-none text-muted"
              >
                {{ book.category.category_name }}
              </router-link>
            </li>
            <li class="breadcrumb-item active text-truncate fw-semibold" style="max-width: 500px;" aria-current="page">
              {{ book.title }}
            </li>
          </ol>
        </nav>

        <!-- 2. BỐ CỤC CHÍNH 2 CỘT -->
        <div class="row g-3 mb-3">
          
          <!-- CỘT TRÁI (COL-LG-5): BỘ SƯU TẬP ẢNH, NÚT MUA, CHÍNH SÁCH -->
          <div class="col-lg-5">
            <div class="bg-white rounded-3 shadow-sm p-4 sticky-top" style="top: 85px; z-index: 10;">
              
              <!-- Khung Ảnh Lớn Chính -->
              <div class="text-center p-2 mb-3 d-flex align-items-center justify-content-center" style="min-height: 380px;">
                <img 
                  :src="currentImageUrl" 
                  :alt="book.title"
                  class="img-fluid rounded main-book-image"
                  style="max-height: 380px; object-fit: contain;"
                >
              </div>

              <!-- Dải ảnh Thumbnails -->
              <div class="d-flex gap-2 overflow-auto pb-2 mb-3 scrollbar-none align-items-center" v-if="galleryImages.length > 1">
                <div 
                  v-for="(img, idx) in galleryImages" 
                  :key="img.image_id || idx"
                  class="rounded border p-1 cursor-pointer transition-all bg-white flex-shrink-0"
                  :class="selectedImageIndex === idx ? 'border-danger border-2' : 'border-light-subtle opacity-75'"
                  style="width: 64px; height: 84px;"
                  @click="selectedImageIndex = idx"
                  @mouseenter="selectedImageIndex = idx"
                >
                  <img 
                    :src="img.full_url" 
                    :alt="book.title"
                    class="w-100 h-100 rounded"
                    style="object-fit: cover;"
                  >
                </div>
              </div>

              <!-- Hàng Nút Hành Động (Thêm giỏ hàng + Mua ngay / Tạm hết hàng) -->
              <div v-if="!isOutOfStock" class="row g-2 mb-4">
                <div class="col-6">
                  <button 
                    class="btn btn-outline-danger w-100 py-2 fw-bold rounded-2 d-flex align-items-center justify-content-center h-100"
                    :disabled="isAddingCart"
                    @click="handleAddToCart"
                  >
                    <i class="bi bi-cart3 fs-5 me-2"></i>
                    <span>Thêm vào giỏ hàng</span>
                  </button>
                </div>
                <div class="col-6">
                  <button 
                    class="btn btn-danger w-100 py-2 fw-bold rounded-2 d-flex align-items-center justify-content-center h-100"
                    :disabled="isAddingCart"
                    @click="handleBuyNow"
                  >
                    <span>Mua ngay</span>
                  </button>
                </div>
              </div>
              <div v-else class="mb-4">
                <button 
                  class="btn btn-secondary w-100 py-2 fw-bold rounded-2"
                  disabled
                >
                  Tạm hết hàng
                </button>
              </div>

              <!-- Chính Sách Ưu Đãi Của BookStore (Hình 1 & 2) -->
              <div class="border-top pt-3">
                <h6 class="fw-bold text-dark mb-3">Chính sách ưu đãi của BookStore</h6>
                <div class="d-flex flex-column gap-2 small">
                  <div class="d-flex align-items-center justify-content-between text-secondary py-1 cursor-pointer">
                    <div class="d-flex align-items-center">
                      <i class="bi bi-truck text-danger fs-5 me-3"></i>
                      <span><strong class="text-dark">Thời gian giao hàng:</strong> Giao nhanh và uy tín</span>
                    </div>
                    <i class="bi bi-chevron-right text-muted small"></i>
                  </div>

                  <div class="d-flex align-items-center justify-content-between text-secondary py-1 cursor-pointer">
                    <div class="d-flex align-items-center">
                      <i class="bi bi-box-seam text-danger fs-5 me-3"></i>
                      <span><strong class="text-dark">Chính sách đổi trả:</strong> Đổi trả miễn phí toàn quốc</span>
                    </div>
                    <i class="bi bi-chevron-right text-muted small"></i>
                  </div>

                  <div class="d-flex align-items-center justify-content-between text-secondary py-1 cursor-pointer">
                    <div class="d-flex align-items-center">
                      <i class="bi bi-shop text-danger fs-5 me-3"></i>
                      <span><strong class="text-dark">Chính sách khách sỉ:</strong> Ưu đãi khi mua số lượng lớn</span>
                    </div>
                    <i class="bi bi-chevron-right text-muted small"></i>
                  </div>
                </div>
              </div>

            </div>
          </div>

          <!-- CỘT PHẢI (COL-LG-7): TIÊU ĐỀ, GIÁ, TỒN KHO, SỐ LƯỢNG, THÔNG SỐ, MÔ TẢ -->
          <div class="col-lg-7">
            
            <!-- 1. THẺ THÔNG TIN CƠ BẢN & GIÁ BÁN & SỐ LƯỢNG -->
            <div class="bg-white rounded-3 shadow-sm p-4 mb-3">
              
              <!-- Tiêu đề Sách -->
              <h4 class="fw-semibold text-dark mb-2" style="line-height: 1.4;">
                {{ book.title }}
              </h4>

              <!-- Tag sách -->
              <div v-if="book.tags && book.tags.length" class="d-flex flex-wrap gap-1 mb-3">
                <span
                  v-for="tag in book.tags"
                  :key="tag.tag_id"
                  class="badge rounded-pill px-2 py-1"
                  :style="{ backgroundColor: tag.color }"
                >
                  {{ tag.tag_name }}
                </span>
              </div>

              <!-- Thông tin nhanh 2 cột (Hình 1) -->
              <div class="row g-2 small text-secondary mb-2">
                <div class="col-sm-6">
                  <div class="mb-1">
                    Nhà cung cấp: 
                    <strong class="text-primary fw-semibold">{{ book.supplier?.supplier_name || 'Đang cập nhật' }}</strong>
                  </div>
                  <div>
                    Nhà xuất bản: 
                    <strong class="text-dark">{{ book.publisher?.publisher_name || 'Đang cập nhật' }}</strong>
                  </div>
                </div>
                <div class="col-sm-6">
                  <div class="mb-1">
                    Tác giả: 
                    <strong class="text-dark">{{ authorNames }}</strong>
                  </div>
                  <div>
                    Hình thức bìa: 
                    <strong class="text-dark">{{ book.cover_type || 'Bìa Mềm' }}</strong>
                  </div>
                </div>
              </div>

              <a v-if="reviewSummary" href="#book-reviews" class="book-rating mb-3"
                :aria-label="reviewSummary.total ? `${reviewSummary.average} trên 5 sao, ${reviewSummary.total} đánh giá` : 'Chưa có đánh giá'">
                <span class="book-rating-stars" aria-hidden="true">
                  <span v-for="star in 5" :key="star" class="book-rating-star">
                    <i class="bi bi-star"></i>
                    <span class="book-rating-fill" :style="{
                      width: Math.max(0, Math.min(1, (reviewSummary.average ?? 0) - star + 1)) * 100 + '%'
                    }"><i class="bi bi-star-fill"></i></span>
                  </span>
                </span>
                <span>({{ reviewSummary.total }} đánh giá)</span>
              </a>

              <!-- Khối Giá Bán -->
              <div class="mb-3">
                <div class="d-flex align-items-center gap-3">
                  <span class="text-danger fw-bold fs-2">{{ formatCurrency(book.final_price) }}</span>
                  <span v-if="(book.effective_discount_percent ?? book.discount_percent) > 0" class="text-muted text-decoration-line-through">
                    {{ formatCurrency(book.price) }}
                  </span>
                  <span v-if="(book.effective_discount_percent ?? book.discount_percent) > 0" class="badge bg-danger">
                    -{{ Math.round((book.effective_discount_percent ?? book.discount_percent)) }}%
                  </span>
                </div>
                <div class="small text-danger mt-1">
                  Chính sách khuyến mãi trên chỉ áp dụng tại hệ thống BookStore <i class="bi bi-chevron-right" style="font-size: 11px;"></i>
                </div>
              </div>

              <!-- Tình trạng tồn kho thực tế (Thanh thông báo phẳng giống Fahasa) -->
              <div 
                v-if="!isOutOfStock" 
                class="py-2 px-3 rounded-2 small fw-semibold mb-3"
                style="background-color: #e8f3ff; color: #2489f4;"
              >
                Còn hàng ({{ stockQuantity }} sản phẩm có sẵn)
              </div>
              <div 
                v-else 
                class="py-2 px-3 rounded-2 small fw-semibold mb-1"
                style="background-color: #fce8e6; color: #c92127;"
              >
                Sản phẩm tạm hết hàng
              </div>

              <!-- Bộ chọn số lượng (Chỉ hiển thị khi còn hàng) -->
              <div v-if="!isOutOfStock" class="d-flex align-items-center pt-3 border-top">
                <label class="fw-semibold text-secondary me-4 mb-0" style="min-width: 80px;">Số lượng:</label>
                <div class="input-group" style="width: 124px;">
                  <button 
                    class="btn btn-outline-secondary px-2 d-flex align-items-center justify-content-center border-secondary-subtle text-dark" 
                    style="width: 36px; height: 34px;"
                    type="button"
                    :disabled="quantity <= 1"
                    @click="decreaseQuantity"
                  >
                    <i class="bi bi-dash"></i>
                  </button>
                  <input 
                    type="number" 
                    class="form-control text-center fw-bold px-1 border-secondary-subtle no-spinners" 
                    style="height: 34px;"
                    v-model.number="quantity"
                    :min="1"
                    :max="stockQuantity"
                    @change="validateQuantity"
                  >
                  <button 
                    class="btn btn-outline-secondary px-2 d-flex align-items-center justify-content-center border-secondary-subtle text-dark" 
                    style="width: 36px; height: 34px;"
                    type="button"
                    :disabled="quantity >= stockQuantity"
                    @click="increaseQuantity"
                  >
                    <i class="bi bi-plus"></i>
                  </button>
                </div>
                <span v-if="currentInCart > 0" class="small text-muted ms-3">
                  (Đã có {{ currentInCart }} trong giỏ)
                </span>
              </div>

            </div>

            <!-- 2. THẺ THÔNG TIN CHI TIẾT (Specs Table - Hình 1 & 2) -->
            <div class="bg-white rounded-3 shadow-sm p-4 mb-3">
              <h6 class="fw-bold text-dark mb-3">Thông tin chi tiết</h6>
              <div class="table-responsive">
                <table class="table table-borderless table-sm mb-0 small">
                  <tbody>
                    <tr class="border-bottom">
                      <td class="text-secondary py-2" style="width: 35%;">Mã sản phẩm</td>
                      <td class="text-dark py-2">{{ book.isbn || ('BK' + book.book_id.toString().padStart(6, '0')) }}</td>
                    </tr>
                    <tr class="border-bottom">
                      <td class="text-secondary py-2">Tên Nhà Cung Cấp</td>
                      <td class="text-primary py-2">{{ book.supplier?.supplier_name || 'Đang cập nhật' }}</td>
                    </tr>
                    <tr class="border-bottom">
                      <td class="text-secondary py-2">Tác giả</td>
                      <td class="text-dark py-2">{{ authorNames }}</td>
                    </tr>
                    <tr class="border-bottom">
                      <td class="text-secondary py-2">Người Dịch</td>
                      <td class="text-dark py-2">{{ book.translator || '--' }}</td>
                    </tr>
                    <tr class="border-bottom">
                      <td class="text-secondary py-2">NXB</td>
                      <td class="text-dark py-2">{{ book.publisher?.publisher_name || 'Đang cập nhật' }}</td>
                    </tr>
                    <tr class="border-bottom">
                      <td class="text-secondary py-2">Năm XB</td>
                      <td class="text-dark py-2">{{ book.publication_year || 'Đang cập nhật' }}</td>
                    </tr>
                    <tr class="border-bottom">
                      <td class="text-secondary py-2">Ngôn Ngữ</td>
                      <td class="text-dark py-2">Tiếng Việt</td>
                    </tr>
                    <tr class="border-bottom">
                      <td class="text-secondary py-2">Trọng lượng (gr)</td>
                      <td class="text-dark py-2">{{ book.weight ? `${book.weight}` : 'Đang cập nhật' }}</td>
                    </tr>
                    <tr class="border-bottom">
                      <td class="text-secondary py-2">Kích Thước Bao Bì</td>
                      <td class="text-dark py-2">{{ dimensionsText }}</td>
                    </tr>
                    <tr class="border-bottom">
                      <td class="text-secondary py-2">Số trang</td>
                      <td class="text-dark py-2">{{ book.page_count || 'Đang cập nhật' }}</td>
                    </tr>
                    <tr>
                      <td class="text-secondary py-2">Hình thức</td>
                      <td class="text-dark py-2">{{ book.cover_type || 'Bìa Mềm' }}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            <!-- 3. THẺ MÔ TẢ SẢN PHẨM (Description - Hình 2) -->
            <div class="bg-white rounded-3 shadow-sm p-4 mb-3">
              <h6 class="fw-bold text-dark mb-3">Mô tả sản phẩm</h6>
              <div class="fw-bold text-dark text-uppercase mb-2 small">{{ book.title }}</div>
              
              <div 
                class="book-description-content text-secondary small position-relative overflow-hidden transition-all"
                :style="{ maxHeight: isExpandedDesc ? 'none' : '220px' }"
                style="line-height: 1.7; white-space: pre-line;"
              >
                {{ book.description || defaultDescription }}

                <!-- Lớp mờ bóng nếu chưa mở rộng -->
                <div 
                  v-if="!isExpandedDesc" 
                  class="position-absolute bottom-0 start-0 w-100" 
                  style="height: 60px; background: linear-gradient(to bottom, rgba(255,255,255,0), rgba(255,255,255,1));"
                ></div>
              </div>

              <!-- Nút Xem thêm / Thu gọn -->
              <div class="text-center mt-2">
                <button 
                  class="btn btn-link text-primary text-decoration-none small p-0" 
                  @click="isExpandedDesc = !isExpandedDesc"
                >
                  {{ isExpandedDesc ? 'Thu gọn' : 'Xem thêm' }}
                </button>
              </div>
            </div>

          </div>
        </div>

        <section id="book-reviews" class="bg-white rounded-3 shadow-sm p-4 mb-3">
          <h6 class="fw-bold mb-3">Đánh giá sản phẩm</h6>
          <p v-if="reviewsLoading" role="status">Đang tải đánh giá…</p>
          <div v-if="reviewsError" class="text-danger mb-3" role="alert">
            Không thể tải đánh giá.
            <button type="button" class="btn btn-sm btn-link" @click="loadReviews(book.book_id, reviewPage)">
              Thử lại
            </button>
          </div>
          <template v-if="reviewSummary">
            <p v-if="!reviewSummary.total" class="text-secondary mb-0">Chưa có đánh giá.</p>
            <template v-else>
              <p>
                <strong class="fs-4">{{ reviewSummary.average }}/5</strong>
                <span class="text-secondary ms-2">{{ reviewSummary.total }} đánh giá</span>
              </p>
              <div v-for="star in [5, 4, 3, 2, 1]" :key="star" class="d-flex align-items-center gap-2 small mb-1">
                <span>{{ star }} sao</span>
                <div class="progress flex-grow-1" style="height: 5px; max-width: 220px;" aria-hidden="true">
                  <div class="progress-bar bg-warning" :style="{ width: (reviewSummary.counts[star - 1] / reviewSummary.total * 100) + '%' }"></div>
                </div>
                <span>{{ reviewSummary.counts[star - 1] }}</span>
              </div>
              <h6 class="review-list-heading mt-4 mb-0">Mới nhất</h6>
              <ul class="list-unstyled mb-0">
                <li v-for="review in displayedReviews" :key="review.review_id" class="review-entry">
                  <div class="review-author">
                    <strong>{{ review.author_name }}</strong>
                    <time v-if="review.created_at" :datetime="review.created_at" class="text-secondary small">
                      {{ new Date(review.created_at).toLocaleDateString('vi-VN') }}
                    </time>
                  </div>
                  <div class="review-content">
                    <div class="review-stars" role="img" :aria-label="`${review.rating} trên 5 sao`">
                      <i v-for="star in 5" :key="star" class="bi"
                        :class="star <= review.rating ? 'bi-star-fill' : 'bi-star'" aria-hidden="true"></i>
                    </div>
                    <p v-if="review.comment" :id="`review-comment-${review.review_id}`" class="review-comment">
                      {{ expandedReviews[review.review_id] ? review.comment : review.preview }}
                    </p>
                    <button v-if="review.preview !== review.comment" type="button"
                      class="btn btn-link review-toggle"
                      :aria-controls="`review-comment-${review.review_id}`"
                      :aria-expanded="Boolean(expandedReviews[review.review_id])"
                      @click="expandedReviews[review.review_id] = !expandedReviews[review.review_id]">
                      {{ expandedReviews[review.review_id] ? 'Thu gọn' : 'Xem thêm' }}
                    </button>
                    <div v-if="!reportFlags[review.review_id]?.own" class="mt-2 small">
                      <span v-if="reportFlags[review.review_id]?.reported" class="review-report-status" role="status">
                        <i class="bi bi-check-circle" aria-hidden="true"></i>
                        Đã gửi báo cáo
                      </span>
                      <button v-else type="button" class="review-report-button"
                        :disabled="reportBusy" @click="openReport(review.review_id)">
                        <i class="bi bi-exclamation-circle" aria-hidden="true"></i>
                        Báo cáo
                      </button>
                    </div>
                    <form v-if="reportId === review.review_id" class="mt-2 p-3 rounded bg-light"
                      @submit.prevent="submitReport(review.review_id)">
                      <label class="form-label d-block">
                        Lý do báo cáo
                        <select v-model="reportReason" class="form-select form-select-sm" :disabled="reportBusy" required>
                          <option value="" disabled>Chọn lý do</option>
                          <option v-for="(label, code) in reviewReportReasons" :key="code" :value="code">{{ label }}</option>
                        </select>
                      </label>
                      <label class="form-label d-block">
                        Mô tả {{ reportReason === 'other' ? '(bắt buộc)' : '(không bắt buộc)' }}
                        <textarea v-model="reportDescription" class="form-control form-control-sm"
                          maxlength="1000" rows="2" :disabled="reportBusy" :required="reportReason === 'other'"></textarea>
                      </label>
                      <p v-if="reportError" class="small text-danger" role="alert">{{ reportError }}</p>
                      <button class="btn btn-sm btn-primary me-2"
                        :disabled="reportBusy || !reportReason || (reportReason === 'other' && !reportDescription.trim())">
                        Gửi báo cáo
                      </button>
                      <button type="button" class="btn btn-sm btn-outline-secondary" :disabled="reportBusy"
                        @click="reportId = null">Hủy</button>
                    </form>
                  </div>
                </li>
              </ul>
              <nav v-if="reviewSummary.totalPages > 1" aria-label="Phân trang đánh giá" class="d-flex gap-2 align-items-center mt-3">
                <button type="button" class="btn btn-sm btn-outline-secondary" :disabled="reviewsLoading || reviewSummary.page === 1"
                  @click="loadReviews(book.book_id, reviewSummary.page - 1)">Trang trước</button>
                <span>{{ reviewSummary.page }} / {{ reviewSummary.totalPages }}</span>
                <button type="button" class="btn btn-sm btn-outline-secondary" :disabled="reviewsLoading || reviewSummary.page >= reviewSummary.totalPages"
                  @click="loadReviews(book.book_id, reviewSummary.page + 1)">Trang sau</button>
              </nav>
            </template>
          </template>
        </section>

        <!-- 4. KHỐI FAHASA GIỚI THIỆU (Carousel chuẩn theo ảnh) -->
        <div class="bg-white rounded-3 shadow-sm p-4 mb-5 position-relative" v-if="relatedBooks.length > 0">
          <h5 class="fw-bold text-dark text-uppercase mb-4">FAHASA GIỚI THIỆU</h5>

          <!-- Nút cuộn trái -->
          <button 
            v-if="canScrollLeft"
            class="btn btn-light rounded-circle shadow border position-absolute top-50 start-0 translate-middle-y z-3 ms-2 d-flex align-items-center justify-content-center"
            style="width: 42px; height: 42px;"
            type="button"
            @click="scrollCarousel('left')"
          >
            <i class="bi bi-chevron-left fs-5"></i>
          </button>

          <!-- Nút cuộn phải -->
          <button 
            v-if="canScrollRight"
            class="btn btn-light rounded-circle shadow border position-absolute top-50 end-0 translate-middle-y z-3 me-2 d-flex align-items-center justify-content-center"
            style="width: 42px; height: 42px;"
            type="button"
            @click="scrollCarousel('right')"
          >
            <i class="bi bi-chevron-right fs-5"></i>
          </button>

          <!-- Danh sách sản phẩm trượt ngang (Horizontal Carousel) -->
          <div 
            ref="carouselRef" 
            class="d-flex gap-3 overflow-auto pb-3 scrollbar-none px-1"
            style="scroll-behavior: smooth;"
            @scroll="checkScroll"
          >
            <div 
              v-for="relBook in relatedBooks" 
              :key="relBook.book_id"
              class="card border-0 flex-shrink-0 cursor-pointer bg-white fahasa-item"
              style="width: 200px;"
              @click="navigateToBook(relBook.book_id)"
            >
              <div class="text-center p-2 mb-2">
                <img 
                  :src="getBookCoverUrl(relBook.images, relBook.title)" 
                  class="rounded img-fluid" 
                  :alt="relBook.title"
                  style="aspect-ratio: 3/4; object-fit: cover; max-height: 220px; width: 100%;"
                >
              </div>

              <div class="card-body p-1 d-flex flex-column">
                <div 
                  class="fw-semibold text-dark text-truncate-2 mb-2 small" 
                  style="min-height: 38px; line-height: 1.4;" 
                  :title="relBook.title"
                >
                  {{ relBook.title }}
                </div>

                <div class="mt-auto">
                  <div class="d-flex align-items-baseline gap-2 mb-1">
                    <span class="text-danger fw-bold fs-6">{{ formatCurrency(relBook.final_price) }}</span>
                    <span v-if="(relBook.effective_discount_percent ?? relBook.discount_percent) > 0" class="badge bg-danger" style="font-size: 11px;">
                      -{{ Math.round((relBook.effective_discount_percent ?? relBook.discount_percent)) }}%
                    </span>
                  </div>

                  <div 
                    v-if="(relBook.effective_discount_percent ?? relBook.discount_percent) > 0"
                    class="text-muted text-decoration-line-through small" 
                    style="font-size: 12px; min-height: 18px;"
                  >
                    {{ formatCurrency(relBook.price) }}
                  </div>
                  <div v-else style="min-height: 18px;"></div>

                  <div class="text-secondary small mt-1" style="font-size: 11px;">
                    ☆☆☆☆☆ <span class="text-muted">(0)</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <!-- Nút Xem thêm ở giữa dưới cùng -->
          <div class="text-center mt-3 pt-2">
            <button 
              class="btn btn-outline-danger px-5 py-2 fw-semibold rounded-2"
              @click="handleSeeMore"
            >
              Xem thêm
            </button>
          </div>
        </div>

      </div>

    </div>

    <!-- TOAST THÔNG BÁO THÊM GIỎ HÀNG THÀNH CÔNG -->
    <div 
      class="toast-container position-fixed bottom-0 end-0 p-3" 
      style="z-index: 1100;"
    >
      <div 
        class="toast align-items-center text-bg-dark border-0 shadow-lg" 
        :class="{ 'show': showToast }" 
        role="alert" 
        aria-live="assertive" 
        aria-atomic="true"
      >
        <div class="d-flex">
          <div class="toast-body d-flex align-items-center">
            <i 
              class="bi fs-4 me-2" 
              :class="toastType === 'error' ? 'bi-exclamation-triangle-fill text-warning' : 'bi-check-circle-fill text-success'"
            ></i>
            <div>
              <div class="fw-bold">{{ toastType === 'error' ? 'Không thể thêm vào giỏ' : 'Thành công!' }}</div>
              <div class="small">{{ toastMessage }}</div>
            </div>
          </div>
          <button 
            type="button" 
            class="btn-close btn-close-white me-2 m-auto" 
            @click="showToast = false"
          ></button>
        </div>
      </div>
    </div>

  </div>
</template>

<script setup>
import { ref, computed, onMounted, watch } from 'vue';
import { useRealtimeSync } from '@/composables/useRealtimeSync';
import { useRoute, useRouter } from 'vue-router';
import { reviewService, reviewReportReasons } from '@/services/reviewService';
import { useAuthStore } from '@/stores/authStore';
import { publicBookService } from '@/services/bookService';
import { formatImageUrl, getBookCoverUrl } from '@/utils/imageHelper';
import { useCartStore } from '@/stores/cartStore';

const route = useRoute();
const router = useRouter();
const authStore = useAuthStore();
const cartStore = useCartStore();

// Trạng thái dữ liệu
const book = ref(null);
const relatedBooks = ref([]);
const isLoading = ref(true);
const errorMessage = ref('');

// Trạng thái hiển thị giao diện
const selectedImageIndex = ref(0);
const quantity = ref(1);
const isAddingCart = ref(false);
const isExpandedDesc = ref(false);

// Carousel điều hướng sách liên quan
const carouselRef = ref(null);
const canScrollLeft = ref(false);
const canScrollRight = ref(true);

// Toast & Modal
const showToast = ref(false);
const toastMessage = ref('');
const toastType = ref('success');
const reviewSummary = ref(null);
const reviewPage = ref(1);
const reviewsLoading = ref(false);
const reviewsError = ref(false);
const expandedReviews = ref({});
const reportFlags = ref({});
const reportId = ref(null);
const reportReason = ref('');
const reportDescription = ref('');
const reportError = ref('');
const reportBusy = ref(false);

function openReport(id) {
  if (!authStore.isLoggedIn) {
    router.push({ name: 'login', query: { redirect: route.fullPath } });
    return;
  }
  reportId.value = id;
  reportReason.value = '';
  reportDescription.value = '';
  reportError.value = '';
}

async function submitReport(id) {
  if (reportBusy.value || !reportReason.value) return;
  reportBusy.value = true;
  reportError.value = '';
  const request = reviewRequest;
  try {
    await reviewService.report(id, { reason: reportReason.value, description: reportDescription.value });
    if (request !== reviewRequest) return;
    reportFlags.value[id] = { reported: true };
    reportId.value = null;
  } catch (error) {
    if (request !== reviewRequest) return;
    if (error.response?.data?.code === 'ALREADY_REPORTED') {
      reportFlags.value[id] = { reported: true };
      reportId.value = null;
    } else {
      reportError.value = error.response?.data?.message || 'Không thể gửi báo cáo.';
    }
  } finally {
    reportBusy.value = false;
  }
}
const displayedReviews = computed(() => (reviewSummary.value?.reviews ?? []).map(review => {
  const comment = review.comment;
  if (!comment) return { ...review, preview: comment };

  const lines = comment.split('\n');
  const firstLines = lines.slice(0, 4).join('\n');
  const characters = Array.from(firstLines);
  if (lines.length <= 4 && characters.length <= 360) return { ...review, preview: comment };

  let preview = characters.slice(0, 360).join('');
  if (characters.length > 360) {
    const lastSpace = preview.lastIndexOf(' ');
    if (lastSpace > 0) preview = preview.slice(0, lastSpace);
  }
  return { ...review, preview: `${preview.trimEnd()}…` };
}));
let reviewRequest = 0;

async function loadReviews(bookId, page = 1) {
  const request = ++reviewRequest;
  reportId.value = null;
  if (page === 1) {
    reviewSummary.value = null;
    reportFlags.value = {};
  }
  reviewPage.value = page;
  reviewsLoading.value = true;
  reviewsError.value = false;
  try {
    const result = await reviewService.list(bookId, page);
    if (request !== reviewRequest) return;
    if (page > 1 && page > result.totalPages) {
      await loadReviews(bookId, Math.max(1, result.totalPages));
      return;
    }
    expandedReviews.value = {};
    reviewSummary.value = result;
    if (authStore.isLoggedIn && result.total) {
      reviewService.reportStatus(bookId).then(flags => {
        if (request !== reviewRequest) return;
        for (const flag of flags) reportFlags.value[flag.review_id] = flag;
      }).catch(() => {});
    }
  } catch {
    if (request === reviewRequest) reviewsError.value = true;
  } finally {
    if (request === reviewRequest) reviewsLoading.value = false;
  }
}

// Số lượng cuốn sách này hiện đã có trong giỏ hàng của user
const currentInCart = computed(() => {
  const item = cartStore.items.find(i => i.book_id === book.value?.book_id);
  return item ? item.quantity : 0;
});

const defaultDescription = `Tác phẩm mang đến cho độc giả những trải nghiệm sâu sắc và góc nhìn đa chiều về cuộc sống và con người. Cuốn sách không chỉ là một ấn phẩm giải trí đơn thuần mà còn chứa đựng nhiều thông điệp nhân văn đầy ý nghĩa.`;

// Danh sách ảnh phụ + ảnh chính
const galleryImages = computed(() => {
  if (!book.value || !book.value.images || book.value.images.length === 0) {
    return [{
      image_id: 0,
      image_url: null,
      full_url: formatImageUrl(null, book.value?.title || 'Book Cover')
    }];
  }

  return book.value.images.map((img, idx) => ({
    ...img,
    full_url: formatImageUrl(img.image_url, `${book.value.title} - ${idx + 1}`)
  }));
});

// URL ảnh lớn hiển thị hiện tại
const currentImageUrl = computed(() => {
  if (galleryImages.value.length === 0) {
    return formatImageUrl(null, book.value?.title || 'No Cover');
  }
  const selected = galleryImages.value[selectedImageIndex.value];
  return selected ? selected.full_url : galleryImages.value[0].full_url;
});

// Tồn kho
const stockQuantity = computed(() => {
  return book.value?.inventory?.stock_quantity ?? 0;
});

const isOutOfStock = computed(() => {
  return stockQuantity.value <= 0;
});

// Danh sách tác giả
const authorNames = computed(() => {
  if (!book.value?.authors || book.value.authors.length === 0) {
    return 'Đang cập nhật';
  }
  return book.value.authors.map(a => a.author_name).join(', ');
});

// Kích thước bao bì
const dimensionsText = computed(() => {
  if (!book.value) return 'Đang cập nhật';
  const l = book.value.length;
  const w = book.value.width;
  const h = book.value.height;
  if (!l && !w && !h) return '20 x 13 cm';
  return `${l || 20} x ${w || 13} ${h ? 'x ' + h : ''} cm`;
});

// Tăng/giảm số lượng
function increaseQuantity() {
  if (quantity.value < stockQuantity.value) {
    quantity.value++;
  }
}

function decreaseQuantity() {
  if (quantity.value > 1) {
    quantity.value--;
  }
}

function validateQuantity() {
  if (!quantity.value || quantity.value < 1) {
    quantity.value = 1;
  } else if (quantity.value > stockQuantity.value) {
    quantity.value = stockQuantity.value;
  }
}

// Format tiền tệ VND
function formatCurrency(val) {
  if (val === undefined || val === null) return '0 ₫';
  return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(val);
}

// Tải dữ liệu chi tiết sách
async function loadBookDetail(id, { silent = false } = {}) {
  try {
    if (!silent) {
      isLoading.value = true;
      errorMessage.value = '';
      selectedImageIndex.value = 0;
      quantity.value = 1;
    }

    const res = await publicBookService.getBookById(id);
    book.value = res;

    // Tải sách cùng thể loại
    if (res.category_id && !silent) {
      loadRelatedBooks(res.book_id, res.category_id);
    }
  } catch (error) {
    console.error('Lỗi tải chi tiết sách:', error);
    if (!silent) {
      errorMessage.value = error.response?.data?.message || 'Không thể tải thông tin cuốn sách';
    }
  } finally {
    if (!silent) isLoading.value = false;
  }
}

useRealtimeSync(['catalog.updated', 'flash_sale.updated'], () => {
  if (route.params.id) loadBookDetail(route.params.id, { silent: true });
});

// Tải sách cùng thể loại (12 cuốn để cuộn carousel)
async function loadRelatedBooks(bookId, categoryId) {
  try {
    const res = await publicBookService.getRelatedBooks(bookId, categoryId, 12);
    relatedBooks.value = res || [];
    setTimeout(checkScroll, 150);
  } catch (error) {
    console.error('Lỗi tải sách liên quan:', error);
  }
}

// Điều hướng cuộn carousel
function scrollCarousel(direction) {
  if (!carouselRef.value) return;
  const amount = direction === 'left' ? -420 : 420;
  carouselRef.value.scrollBy({ left: amount, behavior: 'smooth' });
  setTimeout(checkScroll, 300);
}

function checkScroll() {
  if (!carouselRef.value) return;
  const el = carouselRef.value;
  canScrollLeft.value = el.scrollLeft > 10;
  canScrollRight.value = el.scrollLeft + el.clientWidth < el.scrollWidth - 10;
}

// Nút Xem thêm: xem thêm sách cùng thể loại trên trang chủ
function handleSeeMore() {
  if (book.value?.category_id) {
    router.push({ path: '/', query: { category: book.value.category_id } });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
}

// Thêm vào giỏ hàng
async function handleAddToCart() {
  if (isOutOfStock.value || isAddingCart.value) return;

  try {
    isAddingCart.value = true;
    const result = await cartStore.addToCart(book.value.book_id, quantity.value);
    
    if (result.success) {
      triggerToast(`Đã thêm ${quantity.value} cuốn "${book.value.title}" vào giỏ hàng.`, 'success');
    } else if (result.message) {
      triggerToast(result.message, 'error');
    }
  } finally {
    isAddingCart.value = false;
  }
}

// Mua ngay (Chuyển thẳng tới trang Thanh toán /checkout với đúng cuốn sách này)
async function handleBuyNow() {
  if (isOutOfStock.value || isAddingCart.value) return;

  try {
    isAddingCart.value = true;
    const result = await cartStore.buyNow(book.value.book_id, quantity.value);
    
    if (result.success) {
      router.push('/checkout');
    } else if (result.message) {
      triggerToast(result.message, 'error');
    }
  } finally {
    isAddingCart.value = false;
  }
}

// Kích hoạt Toast thông báo (Hỗ trợ type: success | error)
function triggerToast(msg, type = 'success') {
  toastMessage.value = msg;
  toastType.value = type;
  showToast.value = true;
  setTimeout(() => {
    showToast.value = false;
  }, 4000);
}

// Điều hướng tới sách khác
function navigateToBook(id) {
  router.push(`/books/${id}`);
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

// Theo dõi thay đổi ID trên URL
watch(() => route.params.id, (newId) => {
  if (newId) {
    loadBookDetail(newId);
    loadReviews(newId);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
});

onMounted(() => {
  const id = route.params.id;
  if (id) {
    loadBookDetail(id);
    loadReviews(id);
  }
});
</script>

<style scoped>
.review-report-button,
.review-report-status {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  color: var(--bs-secondary-color);
}

.review-report-button {
  min-height: 2rem;
  padding: 0.25rem 0.5rem;
  margin-inline-start: -0.5rem;
  border: 0;
  border-radius: 0.375rem;
  background: transparent;
  font-size: inherit;
}

.review-report-button .bi,
.review-report-status .bi {
  font-size: 1rem;
  line-height: 1;
}

.review-report-button:hover:not(:disabled) {
  color: var(--bs-primary-text-emphasis);
  background-color: var(--bs-primary-bg-subtle);
}

.review-report-button:focus-visible {
  outline: 2px solid var(--bs-primary);
  outline-offset: 2px;
}

.review-report-button:disabled {
  opacity: 0.55;
}

.book-rating {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  color: #ad6500;
  font-size: 0.875rem;
  text-decoration: none;
}

.book-rating:hover {
  text-decoration: underline;
}

.book-rating-stars {
  display: inline-flex;
  color: #f59e0b;
  font-size: 1rem;
  line-height: 1;
}

.book-rating-star {
  position: relative;
}

.book-rating-fill {
  position: absolute;
  inset: 0 auto 0 0;
  overflow: hidden;
}

.review-list-heading {
  padding: 0.75rem 0;
  color: var(--bs-primary-text-emphasis);
  border-bottom: 2px solid var(--bs-primary-border-subtle);
}

.review-entry {
  display: grid;
  grid-template-columns: minmax(0, 11rem) minmax(0, 1fr);
  gap: 1.25rem;
  padding: 1.125rem 0;
  border-bottom: 1px solid var(--bs-border-color);
}

.review-author {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  overflow-wrap: anywhere;
}

.review-stars {
  display: flex;
  gap: 0.2rem;
  color: #a86400;
}

.review-comment {
  margin: 0.4rem 0 0;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.review-toggle {
  padding: 0.25rem 0 0;
  font-size: 0.875rem;
}

@media (max-width: 575.98px) {
  .review-entry {
    grid-template-columns: minmax(0, 1fr);
    gap: 0.625rem;
  }

  .review-author {
    flex-flow: row wrap;
    align-items: baseline;
    justify-content: space-between;
    column-gap: 0.75rem;
  }
}

.cursor-pointer {
  cursor: pointer;
}

.transition-all {
  transition: all 0.2s ease-in-out;
}

.scrollbar-none::-webkit-scrollbar {
  display: none;
}
.scrollbar-none {
  -ms-overflow-style: none;
  scrollbar-width: none;
}

.fahasa-item {
  transition: transform 0.2s ease, box-shadow 0.2s ease;
}

.fahasa-item:hover {
  transform: translateY(-4px);
}

.main-book-image {
  transition: transform 0.3s ease;
}

.main-book-image:hover {
  transform: scale(1.02);
}

.no-spinners::-webkit-inner-spin-button,
.no-spinners::-webkit-outer-spin-button {
  -webkit-appearance: none;
  margin: 0;
}
.no-spinners {
  -moz-appearance: textfield;
  appearance: textfield;
}

@media (min-width: 768px) {
  .border-end-md {
    border-right: 1px solid #dee2e6;
  }
}
</style>
