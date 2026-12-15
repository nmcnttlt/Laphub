# LapHub – Website thương mại điện tử laptop

LapHub là website bán laptop xây dựng theo bộ đặc tả Phase 1–6 trong `../Project-02`, gồm mua sắm, Game Finder, giỏ hàng, thanh toán mô phỏng, tài khoản khách hàng và trang quản trị.

## Công nghệ

- Vite + React 19 + TypeScript
- React Router
- Lucide React
- CSS thuần, Light / Dark theme
- Dữ liệu trình duyệt dùng `localStorage`; dữ liệu dùng chung đồng bộ qua Vite API khi chạy `npm run dev` hoặc `npm run preview`

## Chạy dự án

```bash
npm install
npm run dev
```

Mở địa chỉ Vite in ra, mặc định `http://localhost:5173`.

Build và chạy bản production:

```bash
npm run build
npm run preview
```

## Tài khoản dùng thử

| Vai trò | Email | Mật khẩu | Hồ sơ |
| --- | --- | --- | --- |
| CUSTOMER | `customer@laphub.vn` | `Customer@123` | Violetta |

## Chức năng chính

### Khách hàng

- Trang chủ, thương hiệu nổi bật, rail Khuyến mãi và 3 nhóm danh mục: Gaming, Học tập - Văn phòng, Workstation.
- Quiz tư vấn nhu cầu ở góc phải thanh danh mục: 5 câu hỏi về mục đích, ngân sách, ưu tiên, kích thước màn hình và hệ điều hành; tự tạo bộ lọc và chuyển tới danh sách laptop phù hợp.
- Danh sách sản phẩm: tìm kiếm, sắp xếp, phân trang, bộ lọc cơ bản và nâng cao, skeleton/empty state.
- Chi tiết sản phẩm: gallery, lightbox, cấu hình theo tech-specs, tồn kho, thông số kỹ thuật, đánh giá, sản phẩm tương tự.
- Giá niêm yết, giá khuyến mãi, % giảm và tự động đưa sản phẩm vào danh mục Khuyến mãi khi Admin điều chỉnh giá.
- So sánh tối đa 4 laptop.
- Game Finder: chọn 1–5 game, xem laptop tương thích theo từng cấu hình.
- Giỏ hàng, COD và thanh toán QR chuyển khoản MB Bank (VietQR); tự động xác nhận qua webhook SePay.
- Bắt buộc đăng nhập khi mua ngay hoặc thanh toán; khách vẫn có thể thêm sản phẩm vào giỏ.
- Tài khoản:
  - Đăng ký bằng username, email, số điện thoại, mật khẩu và xác minh OTP.
  - Đăng nhập bằng email + mật khẩu.
  - Username có thể trùng; email và số điện thoại chỉ bị giữ bởi tài khoản đã tạo.
  - Đổi username, số điện thoại, email trực tiếp trong hồ sơ.
  - Quên mật khẩu bằng email + OTP email.
  - Sổ địa chỉ, đơn hàng, hủy đơn, đánh giá, xóa tài khoản có xác nhận OTP.
- Live chat: mỗi khách một hội thoại; trạng thái Đang mở / Đã phân công / Đã đóng.
- Cookie Policy, Light / Dark theme.

### Quản trị (`/admin`)

- Dashboard doanh thu, đơn hàng, khách hàng, tồn kho và COD chưa đối soát.
- Quản lý sản phẩm:
  - Thêm sản phẩm mới với một cấu hình theo thông số nhập vào.
  - Xóa sản phẩm khỏi cửa hàng và giỏ hàng hiện tại; đơn hàng cũ vẫn giữ thông tin.
  - Trạng thái PUBLISHED / DRAFT / DISABLED / ARCHIVED.
  - Trạng thái từng Variant.
  - Điều chỉnh tồn kho.
  - Điều chỉnh giá bán và giá niêm yết; chỉ ADMIN được đổi giá.
- Quản lý đơn hàng, phân công STAFF, cập nhật trạng thái, xác nhận thanh toán/COD, hủy đơn, hoàn tiền.
- Hộp thư hỗ trợ, phân công STAFF, trả lời khách, đổi trạng thái hội thoại.
- Quản lý người dùng:
  - Khóa / mở khóa tài khoản.
  - Gỡ quyền STAFF (trở về CUSTOMER).
  - Mời STAFF bằng tài khoản khách hàng đang tồn tại; lời mời nằm trong thông báo của khách.
- Quản lý Game Finder.
- Quản lý danh mục & thương hiệu.
- Audit Log.
- Cấu hình hệ thống; STAFF chỉ được xem.

## Đồng bộ dữ liệu

Khi chạy bằng Vite dev/preview, dữ liệu dùng chung được lưu tại `.laphub-data/`:

- `orders.json`
- `chat.json`
- `users.json`
- `invitations.json`
- `notifications.json`
- `shop-state.json`

Các nhóm dữ liệu được đồng bộ khoảng mỗi 3 giây:

- Tài khoản, vai trò, trạng thái khóa
- Đơn hàng, chat, thông báo, lời mời
- Giá, giảm giá, khuyến mãi
- Trạng thái sản phẩm / Variant
- Tồn kho
- Đánh giá
- Brand, danh mục, cấu hình hệ thống, Game Finder

Giỏ hàng và danh sách so sánh vẫn lưu riêng theo trình duyệt.

## Gửi email OTP

OTP do server sinh, có hiệu lực 5 phút, gắn với email và mục đích yêu cầu:

- `REGISTER`: tạo tài khoản.
- `PASSWORD_RESET`: đặt lại mật khẩu.
- `ACCOUNT_DELETE`: xóa tài khoản.

Mã OTP được băm SHA-256 kèm salt ngẫu nhiên trước khi lưu. Server kiểm tra hạn dùng, số lần nhập sai và trả đúng trạng thái hết hạn / sai mã.

Cấu hình gửi mail trong `.env`:

```env
EMAIL_FROM=nmcntt.hcmus@gmail.com
CF_API_TOKEN=token_cloudflare
```

Hoặc dùng SMTP:

```env
EMAIL_FROM=nmcntt.hcmus@gmail.com
EMAIL_SMTP_HOST=smtp.gmail.com
EMAIL_SMTP_PORT=465
EMAIL_SMTP_SECURE=true
EMAIL_SMTP_USER=nmcntt.hcmus@gmail.com
EMAIL_SMTP_PASSWORD=app_password
```

## Cấu trúc chính

```text
src/
  components/       Header, Footer, ProductCard, FilterDrawer, ChatWidget, ...
  data/             JSON catalog/game + dữ liệu tỉnh thành
  lib/              format, filter/search, compatibility, sync
  pages/            Home, Products, ProductDetail, Compare, Cart, Checkout, Auth, Profile, GameFinder, Admin, ...
  store/            AppContext + seed/storage helpers
  styles/           design system và CSS theo khu vực
scripts/
  build-data.mjs    Sinh JSON và copy ảnh từ ../Project-02/laphub-database
public/
  products/ games/ brands/ banners/ images/
```

## Dữ liệu catalog

- `src/data/products.json`: 150 mẫu laptop, 150 cấu hình — mỗi mẫu đúng 1 Variant theo tech-specs.
- Tồn kho khởi tạo 100 máy/mẫu.
- Không lưu lịch sử bán hàng, không seed đánh giá.
- `src/data/games.json`: 100 game cho Game Finder.

Sinh lại dữ liệu từ database gốc:

```bash
node scripts/build-data.mjs
```

## Route chính

| Chức năng | Route |
| --- | --- |
| Trang chủ | `/` |
| Danh sách sản phẩm | `/products` |
| Khuyến mãi | `/products?promo=1` |
| Chi tiết sản phẩm | `/products/:slug` |
| Game Finder | `/game-filtering` |
| Kết quả tương thích | `/games/:slug1,slug2/compatible-laptops` |
| So sánh | `/compare` |
| Giỏ hàng | `/cart` |
| Thanh toán | `/checkout` |
| Kết quả đơn hàng | `/checkout/success/:orderCode` |
| Xác nhận QR | `/payment-confirm/:orderCode?token=...` |
| Đăng nhập / đăng ký | `/auth` |
| Thiết lập địa chỉ | `/setup-address` |
| Nhận lời mời STAFF | `/staff-invite/:token` |
| Hồ sơ & đơn hàng | `/profile`, `/profile/orders/:id` |
| Cookie Policy | `/cookie-policy` |
| Quản trị | `/admin` |

## Ghi chú

- Đây là demo frontend; API chạy bằng Vite plugin, không phải backend production.
- Mật khẩu dùng hash demo, không dùng cho production.
- Thanh toán QR dùng MB Bank VietQR; webhook SePay tại `POST /api/webhook/sepay` xác nhận thanh toán khi nhận đúng header `Authorization: Apikey <SEPAY_API_KEY>` và đúng số tiền.
- Cấu hình `SEPAY_API_KEY` trong `.env`; nếu để trống, webhook trả về `401 Unauthorized`.
- Vite dev/preview lắng nghe mọi interface (`host: true`); có thể dùng IP LAN hoặc ngrok để ngân hàng/SePay gọi webhook.
- Tồn kho được giữ khi tạo đơn và hoàn lại khi hủy, thanh toán thất bại hoặc QR hết hạn.
- STAFF chỉ thấy đơn/chat được phân công, không tự nâng quyền.
- Phiên đăng nhập tối đa 7 ngày; mật khẩu tối thiểu 8 ký tự gồm chữ thường, chữ hoa, số và ký tự đặc biệt.
- Không commit `.env` hoặc token/mật khẩu thật.
q