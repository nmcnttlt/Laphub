import { Cookie, Database, ShieldCheck } from 'lucide-react'
import { Breadcrumb } from '../components/Breadcrumb'
import { usePageTitle } from '../lib/hooks'
import { useApp } from '../store/AppContext'

export function CookiePolicyPage() {
  usePageTitle('Chính sách Cookie & dữ liệu trình duyệt')
  const { settings } = useApp()
  return (
    <div className="policy-page">
      <div className="container page-head">
        <Breadcrumb items={[{ label: 'Trang chủ', to: '/' }, { label: 'Chính sách Cookie' }]} />
        <div className="policy-title">
          <span className="eyebrow"><Cookie size={13} /> Minh bạch dữ liệu</span>
          <h1>Chính sách Cookie & dữ liệu trình duyệt</h1>
          <p>Cập nhật lần cuối: 25/11/2026 · Áp dụng cho website {settings.siteName}</p>
        </div>
      </div>
      <div className="container policy-layout">
        <article className="policy-content">
          <section>
            <h2>1. Cookie là gì?</h2>
            <p>Cookie là các tệp dữ liệu nhỏ được trình duyệt lưu khi bạn truy cập website. Cookie giúp website ghi nhớ phiên đăng nhập và một số trạng thái cần thiết. LapHub không sử dụng cookie quảng cáo hoặc theo dõi hành vi trong phiên bản hiện tại.</p>
          </section>
          <section>
            <h2>2. Các loại Cookie và Browser Storage LapHub sử dụng</h2>
            <div className="policy-table-wrap">
              <table className="policy-table">
                <thead><tr><th>Loại</th><th>Tên / Key</th><th>Mục đích</th><th>Thời hạn</th></tr></thead>
                <tbody>
                  <tr><td>Essential Cookie</td><td><code>__Host-laphub_session</code></td><td>Duy trì phiên đăng nhập an toàn</td><td>Tối đa 7 ngày</td></tr>
                  <tr><td>LocalStorage</td><td><code>laphub_guest_cart_v1</code></td><td>Lưu giỏ hàng của khách chưa đăng nhập</td><td>30 ngày không hoạt động</td></tr>
                  <tr><td>LocalStorage</td><td><code>laphub_account_cart_v1_*</code></td><td>Lưu tạm giỏ hàng tài khoản trong bản demo frontend</td><td>30 ngày không hoạt động</td></tr>
                  <tr><td>LocalStorage</td><td><code>laphub:v1:*</code></td><td>Dữ liệu demo: tài khoản, đơn hàng, đánh giá, thông báo, giao diện, so sánh</td><td>Đến khi người dùng xóa dữ liệu trình duyệt</td></tr>
                  <tr><td>LocalStorage</td><td><code>laphub:v1:chatConversations</code>, <code>laphub:v1:chatMessages</code></td><td>Hội thoại hỗ trợ giữa khách hàng và ADMIN/STAFF trong bản demo một trình duyệt</td><td>Đến khi người dùng xóa dữ liệu trình duyệt</td></tr>
                  <tr><td>SessionStorage</td><td><code>laphub:v1:checkout</code>, <code>laphub:pendingUserId</code></td><td>Giữ trạng thái mua ngay và tài khoản đang thiết lập địa chỉ trong tab hiện tại</td><td>Trong phiên tab</td></tr>
                </tbody>
              </table>
            </div>
          </section>
          <section>
            <h2>3. Mục đích sử dụng</h2>
            <ul>
              <li>Xác thực người dùng và duy trì phiên đăng nhập.</li>
              <li>Giữ giỏ hàng của khách khi tải lại trang hoặc mở lại website.</li>
              <li>Hợp nhất giỏ hàng khách vào giỏ tài khoản sau khi đăng nhập.</li>
              <li>Ghi nhớ lựa chọn giao diện Sáng / Tối / Hệ thống và danh sách so sánh sản phẩm.</li>
              <li>Lưu trạng thái tạm thời của luồng thanh toán trong cùng một tab.</li>
            </ul>
          </section>
          <section>
            <h2>4. Dữ liệu được lưu trên thiết bị</h2>
            <p>Giỏ hàng khách chỉ lưu <code>variantId</code>, số lượng, đơn giá tham khảo, thời điểm thêm và thời điểm cập nhật. Giá bán và tồn kho chính thức luôn được kiểm tra lại khi mở giỏ hàng và khi thanh toán.</p>
            <p>Phiên bản demo frontend chưa có backend nên một số dữ liệu nghiệp vụ như tài khoản, đơn hàng và đánh giá được mô phỏng trong LocalStorage để phục vụ trải nghiệm. Không nên sử dụng mô hình này cho môi trường production.</p>
            <p>Không lưu mật khẩu dạng văn bản thuần, OTP đang hiệu lực, token xác thực thô hoặc thông tin thanh toán/thẻ ngân hàng trong Browser Storage.</p>
          </section>
          <section>
            <h2>5. Cách xóa Cookie và Browser Storage</h2>
            <p>Bạn có thể mở phần cài đặt trình duyệt, chọn mục quyền riêng tư/dữ liệu trang web, tìm tên miền LapHub và xóa Cookie cùng dữ liệu trang web. Xóa dữ liệu sẽ đăng xuất tài khoản trên thiết bị và xóa giỏ hàng khách cục bộ.</p>
          </section>
          <section>
            <h2>6. Cập nhật chính sách</h2>
            <p>Khi LapHub bổ sung công nghệ lưu trữ mới hoặc công cụ phân tích/quảng cáo, chính sách này sẽ được cập nhật và cơ chế đồng ý sẽ được đánh giá lại trước khi kích hoạt. Mọi thắc mắc vui lòng liên hệ <a href={`mailto:${settings.contactEmail}`}>{settings.contactEmail}</a>.</p>
          </section>
        </article>
        <aside className="policy-side">
          <div><ShieldCheck size={20} /><strong>Chỉ dữ liệu cần thiết</strong><p>Không triển khai Analytics, Marketing Cookie hoặc third-party tracking.</p></div>
          <div><Database size={20} /><strong>Giỏ khách tồn tại 30 ngày</strong><p>Chỉ thao tác thêm, xóa hoặc đổi số lượng mới làm mới thời hạn.</p></div>
          <div><Cookie size={20} /><strong>Không có Consent Banner</strong><p>Phiên bản đầu chỉ dùng lưu trữ thiết yếu và chức năng, không cần banner chặn truy cập.</p></div>
        </aside>
      </div>
    </div>
  )
}
