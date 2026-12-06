import { ArrowRight, Gamepad2, Headphones, ShieldCheck, Sparkles, Truck, Wallet } from 'lucide-react'
import { useMemo, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { HeroCarousel } from '../components/HeroCarousel'
import { ProductCard } from '../components/ProductCard'
import { usePageTitle } from '../lib/hooks'
import { activeCategoryGroups } from '../lib/format'
import { discountOf } from '../lib/product'
import { useApp } from '../store/AppContext'
import type { Product } from '../types'

function ProductRail({ title, subtitle, products, href, icon }: { title: string; subtitle?: string; products: Product[]; href: string; icon?: ReactNode }) {
  if (!products.length) return null
  return (
    <section className="home-section">
      <div className="rail-head">
        <div>
          <span className="eyebrow">{icon ?? <Sparkles size={13} />} Bộ sưu tập LapHub</span>
          <h2>{title}</h2>
          {subtitle && <p>{subtitle}</p>}
        </div>
        <Link to={href} className="see-all">
          Xem tất cả <ArrowRight size={15} />
        </Link>
      </div>
      <div className="product-grid rail-grid">
        {products.map((product) => (
          <ProductCard key={product.id} product={product} />
        ))}
      </div>
    </section>
  )
}

export function HomePage() {
  usePageTitle()
  const { products, brands, categories } = useApp()

  const featuredBrands = useMemo(() => brands.filter((b) => b.featured).sort((a, b) => a.featuredOrder - b.featuredOrder), [brands])
  const categoryRails = useMemo(
    () =>
      activeCategoryGroups(categories).map((group) => ({
        ...group,
        items: [...products]
          .filter((p) => p.categories.some((category) => (group.slugs as readonly string[]).includes(category)))
          .sort((a, b) => a.name.localeCompare(b.name, 'vi'))
          .slice(0, 8),
      })),
    [categories, products],
  )
  const promotionProducts = useMemo(
    () =>
      [...products]
        .filter((product) => discountOf(product) > 0)
        .sort((a, b) => discountOf(b) - discountOf(a))
        .slice(0, 8),
    [products],
  )

  return (
    <div className="home">
      <HeroCarousel />

      <section className="container trust-strip" aria-label="Cam kết dịch vụ">
        <div><ShieldCheck size={20} /><span><strong>Chính hãng 100%</strong><small>Bảo hành tới 24 tháng</small></span></div>
        <div><Truck size={20} /><span><strong>Miễn phí giao hàng</strong><small>Toàn quốc, 2 – 3 ngày</small></span></div>
        <div><Wallet size={20} /><span><strong>Thanh toán linh hoạt</strong><small>COD hoặc QR mô phỏng</small></span></div>
        <div><Headphones size={20} /><span><strong>Tư vấn 1:1</strong><small>Đồng hành cùng bạn</small></span></div>
      </section>

      <div className="container home-content">
        {featuredBrands.length > 0 && (
          <section className="brand-section">
            <div className="rail-head">
              <div>
                <span className="eyebrow"><ShieldCheck size={13} /> Đối tác chính hãng</span>
                <h2>Thương hiệu nổi bật</h2>
              </div>
            </div>
            <div className="brand-grid">
              {featuredBrands.map((brand) => (
                <Link key={brand.slug} to={`/products?brand=${brand.slug}`} className="brand-card" aria-label={`Xem laptop ${brand.name}`}>
                  <img src={brand.logo} alt={brand.name} loading="lazy" />
                  <span>{brand.name}</span>
                  <small>{brand.count} sản phẩm</small>
                </Link>
              ))}
            </div>
          </section>
        )}

        <ProductRail
          title="Khuyến mãi"
          subtitle="Các mẫu laptop đang được giảm giá so với giá niêm yết."
          products={promotionProducts}
          href="/products?promo=1"
          icon={<Sparkles size={13} />}
        />

        {categoryRails.map((category) => (
          <ProductRail
            key={category.value}
            title={category.label}
            subtitle={`Những mẫu ${category.label.toLowerCase()} tại LapHub.`}
            products={category.items}
            href={`/products?category=${category.value}`}
            icon={<Gamepad2 size={13} />}
          />
        ))}
      </div>
    </div>
  )
}
