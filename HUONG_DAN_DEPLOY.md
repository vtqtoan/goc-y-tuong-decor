# Hướng Dẫn Deploy & Quản Trị Website Góc Ý Tưởng Backdrop & Decor (v2.1)

Hệ thống v2.1 hỗ trợ **Dual-Engine** (tự động nhận diện Hosting PHP hoặc Static Host), trang Quản trị viên đầy đủ (`admin.html`), mã **VietQR động** tự điền số tiền & nội dung chuyển khoản, đối soát đơn hàng/nạp ví B2B và Webhook ngân hàng 24/7.

---

## 1. Thông Tin Đăng Nhập Trang Quản Trị (`admin.html`)

- **Đường dẫn:** Mở `/admin.html` (hoặc bấm nút **⚙ Quản trị Admin** dưới chân trang chủ).
- **Tài khoản mặc định:** `admin`
- **Mật khẩu mặc định:** `Admin@2026`
- Sau khi đăng nhập lần đầu, vào mục **🔒 Bảo mật & Sao lưu** để đổi sang mật khẩu riêng của bạn.

### Các chức năng trên trang Admin:
1. **📊 Tổng quan:** Thống kê thực thu ngân hàng, doanh thu đơn VietQR lẻ, tiền nạp ví B2B và hàng đợi duyệt nhanh 1 chạm.
2. **🧾 Đơn đặt mẫu:** Đối soát đơn chuyển khoản VietQR (bấm `Duyệt` chuyển sang trạng thái `Đã duyệt` kèm nút `Hoàn tác`, khóa xóa đơn hàng để bảo toàn sổ kế toán), sao chép **Mã PIN kích hoạt 6 ký tự** gửi Zalo cho khách mở khóa tức thì, mở chat Zalo khách hàng 1 chạm.
3. **💳 Ví B2B & thành viên:** Duyệt cộng số dư Ví B2B (+10% / +15% / +20%) kèm nút `Hoàn tác`, cộng/trừ ví thủ công, cấp lại mật khẩu cho thành viên quên PIN, khóa/mở khóa tài khoản.
4. **🖼 Kho mẫu & Link tải:** Thêm mẫu mới, sửa giá B2C/B2B, tải ảnh đại diện (tự động nén WebP), gắn **Link Canva Template** và **Link Google Drive PSD/AI/CDR + Bộ Font** (chỉ mở khóa khi đơn ở trạng thái `paid`).
5. **🏦 PayOS, VietQR & ưu đãi:**
   - **Gắn sẵn bộ 3 khóa PayOS (`Client ID`, `API Key`, `Checksum Key`)**: Lấy tại https://my.payos.vn → Kênh thanh toán → dán 3 khóa vào ô cấu hình trong `admin.html` → tích chọn **Kích hoạt cổng PayOS** → bấm **Lưu khóa PayOS** và **Kiểm tra chữ ký & kết nối**.
   - **Webhook PayOS 24/7:** Khi chạy trên hosting PHP, sao chép đường dẫn `https://<ten-mien>/api.php?action=webhook_payos` dán vào cấu hình Webhook trên `my.payos.vn` (ngoài ra `api.php` cũng tự động đối soát trạng thái `PAID` trực tiếp từ `api-merchant.payos.vn/v2/payment-requests` mỗi 3 giây ngay cả khi chưa gắn Webhook).
   - Đổi STK ngân hàng nhận VietQR động, lấy URL Webhook SePay/Casso, tạo/tắt/xóa mã giảm giá.
6. **💬 Đánh giá & Liên hệ:** Ẩn/xóa đánh giá rác và xử lý phiếu yêu cầu hỗ trợ kỹ thuật.
7. **🔒 Bảo mật & Sao lưu:** Đổi mật khẩu Admin, Xuất/Nhập toàn bộ dữ liệu hệ thống ra tệp `.json`.

---

## 2. Triển Khai Lên Hosting PHP (ByetHost / InfinityFree / cPanel — Khuyên dùng cho vận hành thật)

1. Tải toàn bộ tệp trong thư mục (`index.html`, `admin.html`, `api.php`, thư mục `data/`, thư mục `assets/`) lên `htdocs/` hoặc `public_html/`.
2. Dữ liệu được lưu an toàn trong `data/store.php` (có header PHP `403 Forbidden` + `data/.htaccess` chặn truy cập trực tiếp từ bên ngoài và khóa `flock` chống ghi đè).
3. Nếu muốn **tự động mở khóa đơn hàng & cộng ví 24/7 khi tiền về MB Bank**:
   - Đăng nhập `admin.html` → mục **🏦 VietQR & Coupon** → sao chép **Webhook URL** (`https://<ten-mien>/api.php?action=webhook_vietqr&key=...`) dán vào cấu hình Webhook của **SePay.vn** hoặc **Casso.vn**.

---

## 3. Triển Khai Nhanh Lên Netlify Drop / Chạy Thử Trên Máy Cá Nhân

- **Netlify Drop:** Kéo thả thư mục lên https://app.netlify.com/drop. Khi không có PHP, `assets/js/backend.js` tự động chuyển sang chế độ đồng bộ trình duyệt (`Static Sync`), cho phép mở song song `index.html` và `admin.html` trên cùng trình duyệt để demo đầy đủ luồng đặt hàng → Admin duyệt đơn → khách tự mở khóa tải file.
- **Chạy local trên Windows PowerShell:**
  ```powershell
  python -m http.server 8765
  ```
  - Trang khách hàng: `http://127.0.0.1:8765/index.html`
  - Trang quản trị Admin: `http://127.0.0.1:8765/admin.html`
