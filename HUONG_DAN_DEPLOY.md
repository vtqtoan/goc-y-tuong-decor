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

## 2. Đồng Bộ Toàn Cầu Đa Thiết Bị Cho GitHub Pages (Cloudflare Worker + KV — Miễn Phí 24/7)

Vì GitHub Pages chỉ chạy file tĩnh (`index.html`, `admin.html`), nếu không nối backend thì dữ liệu tài khoản và khóa PayOS chỉ lưu cục bộ trong trình duyệt từng máy (`Local 1 máy`). Để **mọi điện thoại và máy tính dùng chung tài khoản, số dư ví và cổng PayOS**:

1. **Tạo dữ liệu KV trên Cloudflare:** Đăng nhập https://dash.cloudflare.com → **Workers & Pages** → **KV** → **Create namespace**, đặt tên `GY_KV`.
2. **Tạo Worker API:** Vào **Workers & Pages** → **Create** → **Create Worker** (đặt tên VD `gocy-api`) → **Deploy** → **Settings → Bindings → Add → KV Namespace**: Variable name = `GY_KV`, Namespace = `GY_KV`.
3. **Dán mã nguồn:** Bấm **Edit Code**, copy toàn bộ nội dung tệp `cloudflare_worker.js` trong repo dán vào và bấm **Deploy**.
4. **Gắn URL vào Web:**
   - Mở trang `admin.html` trên máy đang giữ dữ liệu cũ → **Bảo mật & sao lưu** → bấm **Tải xuống bản sao lưu (.json)** (giữ lại toàn bộ tài khoản, số dư ví và bộ 3 khóa PayOS đã nhập).
   - Ở mục **Đồng bộ đa thiết bị toàn cầu**, dán URL Worker (`https://gocy-api.<ten-ban>.workers.dev`) → **Kiểm tra & gắn API đồng bộ**, rồi nhập lại tệp `.json` vừa tải để đưa dữ liệu lên Cloud.
   - Mở `assets/js/data.js` điền `remoteApiUrl: "https://gocy-api.<ten-ban>.workers.dev",` rồi `git push` — từ đó **mọi khách hàng ở mọi máy khác** đều thấy tài khoản, ví và thanh toán PayOS tức thì.

---

## 3. Triển Khai Lên Hosting PHP (ByetHost / InfinityFree / cPanel — Tự Đồng Bộ Sẵn)

1. Tải toàn bộ tệp trong thư mục (`index.html`, `admin.html`, `api.php`, thư mục `data/`, thư mục `assets/`) lên `htdocs/` hoặc `public_html/`.
2. Hosting PHP tự chạy `ENGINE_MODE = "php"`, lưu dữ liệu tập trung trong `data/store.php` (khóa `flock` + chặn HTTP 403), mọi khách hàng trên mọi máy tự động đồng bộ mà không cần Cloudflare Worker.
3. Nếu muốn **tự động mở khóa đơn hàng & cộng ví 24/7 khi tiền về MB Bank**:
   - Đăng nhập `admin.html` → mục **PayOS, VietQR & ưu đãi** → sao chép **Webhook URL** dán vào cấu hình Webhook của `my.payos.vn` hoặc SePay/Casso.

---

## 4. Chạy Thử Cục Bộ Trên Máy Cá Nhân

- Khi không có PHP và chưa điền `remoteApiUrl`, `assets/js/backend.js` chạy chế độ `Local (1 máy)` trên `localStorage` để kiểm thử 1 trình duyệt.
- **Chạy local trên Windows PowerShell:**
  ```powershell
  python -m http.server 8765
  ```
  - Trang khách hàng: `http://127.0.0.1:8765/index.html`
  - Trang quản trị Admin: `http://127.0.0.1:8765/admin.html`
