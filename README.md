# LapHub – Website thương mại điện tử laptop

LapHub là website bán laptop xây dựng theo bộ đặc tả Phase 1–6 trong `../Project-02`, bao gồm trải nghiệm mua sắm, Game Finder, giỏ hàng, thanh toán mô phỏng và trang quản trị.

## Công nghệ

- Vite + React 19 + TypeScript
- React Router
- Lucide React (icon)
- CSS thuần, design token cho Light / Dark / System
- Dữ liệu lưu cục bộ bằng `localStorage` / `sessionStorage` (không cần backend)

## Chạy dự án

```bash
npm install
npm run dev
```

Mở địa chỉ Vite in ra (mặc định `http://localhost:5173`).

Build bản production:

```bash
npm run build
npm run preview
```

## Tài khoản dùng thử

| Vai trò | Email | Mật khẩu |
| --- | --- | --- |
| ADMIN | `nmcntt.hcmus@gmail.com` | `Admin@12345` (hoặc `VITE_INITIAL_ADMIN_PASSWORD` trong `.env`) |
| CUSTOMER | `customer@laphub.vn` | `Customer@123` |

Tài khoản ADMIN được seed khi database trình duyệt còn trống. Có thể sao chép `.env.example` thành `.env` để đổi mật khẩu seed. Mật khẩu chỉ được lưu dưới dạng hash demo.

## Chức năng chính

### Khách hàng

- Trang chủ: hero carousel 5 banner, thương hiệu và 3 nhóm danh mục trên Header: Gaming, Học tập - Văn phòng, Workstation.
- Danh sách sản phẩm: tìm kiếm, sắp xếp, phân trang 20 sản phẩm/trang, bộ lọc 7 nhóm chính + 10 nhóm nâng cao, tag lọc, trạng thái rỗng/skeleton.
- Chi tiết sản phẩm: gallery + lightbox, cấu hình theo tech-specs, tồn kho, thông số kỹ thuật, đánh giá, sản phẩm tương tự. Không còn tab mô tả sản phẩm. Giá hiển thị là giá niêm yết; chưa triển khai giá khuyến mãi.
- So sánh: tối đa 4 laptop, bảng thông số theo nhóm, làm nổi bật điểm khác biệt, thêm nhanh sản phẩm.
- Game Finder: mục trong Global Search Dropdown; trang `/game-filtering` chọn 1–5 game, tìm game theo tên, lưu lựa chọn vào URL; trang kết quả chuẩn `/games/:slug1,slug2/compatible-laptops` đối chiếu đa game theo từng Variant, Aggregate Status, bộ lọc tương thích và tổng dung lượng cài đặt.
- Giỏ hàng: chọn từng sản phẩm, cập nhật số lượng, cảnh báo biến động giá/tồn kho, xác nhận giá mới.
- Thanh toán: COD hoặc QR mô phỏng có nhãn demo rõ ràng; không có giao dịch thật. Đơn QR giữ tồn kho 5 phút, khách dùng nút mô phỏng thành công/thất bại, ADMIN/STAFF có quyền xác nhận thanh toán trong trang quản trị.
- Tài khoản: đăng ký username/email, xác minh OTP, đăng nhập email + mật khẩu, chọn username khi một email có nhiều tài khoản, quên mật khẩu OTP, thiết lập địa chỉ, hồ sơ, sổ địa chỉ, đơn hàng, hủy đơn, đánh giá, đổi email xác minh hai chiều, đổi mật khẩu, khóa/mở khóa tài khoản.
- Guest Cart: lưu đúng key `laphub_guest_cart_v1`, hết hạn sau 30 ngày không hoạt động, hợp nhất vào giỏ tài khoản khi đăng nhập.
- Live chat: mỗi khách có một hội thoại riêng; tin nhắn tự động của hệ thống được ghi rõ là "LapHub tự động"; trạng thái OPEN / ASSIGNED / CLOSED; STAFF chỉ thấy hội thoại được ADMIN phân công, ADMIN quản lý tất cả.
- Cookie Policy tại `/cookie-policy`, truy cập từ trang đăng nhập hoặc tab Bảo mật tài khoản; không dùng Analytics/Marketing Cookie.
- Light / Dark / System theme, lưu lựa chọn trên trình duyệt.

### Quản trị (`/admin`)

- Dashboard doanh thu theo Payment đã thu, thống kê đơn hàng/khách hàng/tồn kho, phân bố trạng thái, COD chưa đối soát; STAFF chỉ thấy đơn được phân công và dashboard vận hành.
- Quản lý sản phẩm: tìm kiếm, đổi trạng thái PUBLISHED/DRAFT/DISABLED/ARCHIVED, điều chỉnh tồn kho kèm lý do; mỗi Variant có trạng thái ACTIVE/DISABLED/ARCHIVED và tồn kho riêng.
- Quản lý đơn: lọc, xem chi tiết, phân công STAFF phụ trách, chuyển trạng thái theo luồng, xác nhận QR/COD, hủy đơn, hoàn tiền.
- Hộp thư hỗ trợ khách hàng: danh sách hội thoại, tin chưa đọc, phân công STAFF, xem thông tin khách, trả lời trực tiếp, đổi trạng thái hội thoại.
- Quản lý tồn kho theo SKU/sản phẩm, StockMovement và lịch sử biến động kho.
- Quản lý khách hàng, khóa/mở khóa tài khoản, mời STAFF qua invitation có token, thu hồi lời mời.
- Quản lý Game Finder: thêm/sửa game, cover, developer, publisher, store URL, Steam App ID, bật/tắt, cập nhật Minimum/Recommended, nguồn và ngày xác minh.
- Quản lý danh mục & thương hiệu: bật/tắt, thứ tự danh mục, thương hiệu nổi bật.
- Audit Log dùng chung cho các thao tác quản trị quan trọng.
- Cấu hình hệ thống: tên website, slogan, hotline, email, mạng xã hội, phương thức thanh toán/vận chuyển, phí hỏa tốc, ngưỡng sắp hết. STAFF chỉ được xem, chỉ ADMIN chỉnh sửa.

## Cấu trúc chính

```text
src/
  components/       Header, Footer, ProductCard, FilterDrawer, CompareTray, ChatWidget, ...
  data/             JSON catalog/game + dữ liệu tỉnh thành
  lib/              format, search/filter, compatibility engine, hooks
  pages/            Home, Products, ProductDetail, Compare, Cart, Checkout, Auth, Profile, GameFiltering, GameFilteringResults, Admin, ...
  store/            AppContext + seed/storage helpers
  styles/           design system và CSS theo khu vực
scripts/
  build-data.mjs    Sinh JSON và copy ảnh từ ../Project-02/laphub-database
public/
  products/ games/ brands/ banners/ images/
```

## Dữ liệu

Catalog được sinh sẵn trong `src/data/products.json` (150 dòng máy, 150 cấu hình — mỗi mẫu đúng 1 Variant theo tech-specs, tồn kho khởi tạo 100 máy/mẫu, không lưu lịch sử bán hàng) và `src/data/games.json` (100 game). Nếu cần sinh lại từ database gốc:

```bash
node scripts/build-data.mjs
```

Script đọc `Project-02/laphub-database`, chuẩn hóa thông số, tạo đúng một Variant từ tech-specs gốc của từng mẫu máy, ảnh sản phẩm/game và copy asset sang `public/`. Không sinh thêm cấu hình RAM/SSD suy đoán. Script không sinh đánh giá/rating mẫu; sản phẩm mới bắt đầu với trạng thái chưa có đánh giá.

## Ghi chú triển khai

- Đây là bản demo frontend, không có backend. Mật khẩu dùng hash FNV để mô phỏng, không dùng cho production.
- Thanh toán QR là mô phỏng có nhãn demo, không tạo mã QR chuyển khoản và không kết nối ngân hàng/cổng thanh toán thật. ADMIN/STAFF xác nhận thanh toán trong trang quản trị; khách hàng chỉ thấy trạng thái.
- Tồn kho được giữ khi tạo đơn và hoàn lại đúng một lần khi hủy đơn, thanh toán mô phỏng thất bại hoặc QR hết hạn sau 5 phút. Bộ quét hết hạn chạy khi mở ứng dụng và mỗi 30 giây.
- Dữ liệu đơn hàng, tài khoản, giỏ hàng, so sánh, chat và theme được lưu trên trình duyệt. Chat/đơn hàng của Customer và Admin chỉ đồng bộ trong cùng một trình duyệt; mở trình duyệt hoặc thiết bị khác sẽ không thấy dữ liệu của nhau. Xóa dữ liệu trang web để quay về seed ban đầu.
- Footer chỉ gồm 2 khu vực theo đặc tả: thương hiệu/kết nối và liên hệ. Gmail luôn dùng email liên hệ; Facebook/GitHub chỉ hiển thị khi ADMIN cấu hình URL hợp lệ trong Cấu hình hệ thống.
- Một số nhãn thông số trong database gốc có thể chứa chuỗi mô tả dài; giao diện đã chuẩn hóa các trường hiển thị chính (CPU, GPU, RAM, SSD, màn hình, pin, trọng lượng, hệ điều hành).
- Bản demo tập trung vào luồng khách hàng và các module quản trị cốt lõi. Chưa triển khai đa kho/nhà cung cấp, Backend thật, cookie HttpOnly/CSRF, Argon2id, rate limit thật hoặc cổng thanh toán thật.
- Phiên đăng nhập có hiệu lực tối đa 7 ngày. Mật khẩu phải có ít nhất 8 ký tự, gồm chữ thường, chữ hoa, số và ký tự đặc biệt.
- STAFF được tạo qua lời mời tại `/staff-invite/:token`, không thể tự đăng ký hoặc tự nâng quyền.

## Route chính

| Chức năng | Route |
| --- | --- |
| Trang chủ | `/` |
| Danh sách sản phẩm / tìm kiếm / lọc | `/products` |
| Chi tiết sản phẩm | `/products/:slug` |
| Chọn game cho Game Finder | `/game-filtering` |
| Kết quả laptop tương thích nhiều game | `/games/slug-1,slug-2/compatible-laptops` |
| So sánh | `/compare` |
| Giỏ hàng | `/cart` |
| Thanh toán | `/checkout` |
| Kết quả đơn hàng | `/checkout/success/:orderCode` |
| Đăng nhập / đăng ký | `/auth` |
| Thiết lập địa chỉ | `/setup-address` |
| Nhận lời mời STAFF | `/staff-invite/:token` |
| Hồ sơ & đơn hàng | `/profile`, `/profile/orders/:id` |
| Chính sách Cookie | `/cookie-policy` |
| Quản trị | `/admin` |

> Product Detail từ Game Finder dùng dạng `/products/:slug?variant=:variantId&game=:gameSlug`. Route cũ `/game-filtering/results?games=...` được chuyển hướng sang route kết quả chuẩn `/games/:slug/compatible-laptops`.

## Đối chiếu Master Consistency

- Route kết quả Game Finder dùng `/games/:slug1,slug2/compatible-laptops`; route cũ `/game-filtering/results?games=...` chỉ còn redirect. Product Detail từ Game Finder dùng `?variant=...&game=...`.
- Live Chat dùng trạng thái `OPEN / ASSIGNED / CLOSED`; ADMIN phân công hội thoại cho STAFF, STAFF chỉ thấy và trả lời hội thoại được phân công.
- STAFF không dùng tài khoản để mua hàng, chỉ thấy đơn/vận đơn được phân công, được quản lý sản phẩm/tồn kho và chỉ xem System Settings.
- Variant có `status` (`ACTIVE / DISABLED / ARCHIVED`) và `stock` riêng; giá bán, tồn kho khả dụng và thao tác mua đều kiểm tra Variant.
- COD và xác nhận thanh toán QR là hai thao tác riêng; chỉ ADMIN/STAFF xác nhận thanh toán. Order có `paymentFailureReason` cho QR hết hạn/thất bại, `codCollectedBy/At` khi thu COD và `refundStatus` khi hoàn tiền.
- Các phần cần backend thật vẫn được mô phỏng: API `/api/...`, HttpOnly cookie/CSRF, Argon2id, transaction Reservation, `PaymentTransaction`, `OrderCancellation` và `StockReservation` là entity riêng.
