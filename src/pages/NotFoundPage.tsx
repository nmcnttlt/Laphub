import { Compass, Home, Search } from 'lucide-react'
import { Link } from 'react-router-dom'
import { usePageTitle } from '../lib/hooks'

export function NotFoundPage() {
  usePageTitle('Không tìm thấy trang')
  return (
    <div className="notfound-page">
      <div className="notfound-card">
        <span className="notfound-code">404</span>
        <span className="eyebrow"><Compass size={13} /> Lạc đường rồi!</span>
        <h1>Trang bạn tìm không tồn tại</h1>
        <p>Đường dẫn có thể đã thay đổi hoặc sản phẩm không còn được kinh doanh. Hãy quay về trang chủ để tiếp tục khám phá LapHub.</p>
        <div className="notfound-actions">
          <Link to="/" className="btn btn-primary"><Home size={16} /> Về trang chủ</Link>
          <Link to="/products" className="btn btn-outline"><Search size={16} /> Xem tất cả laptop</Link>
        </div>
      </div>
    </div>
  )
}
