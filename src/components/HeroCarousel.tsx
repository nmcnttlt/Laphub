import { ArrowRight, ChevronLeft, ChevronRight, Sparkles } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'

const SLIDES = [
  {
    image: '/banners/laphub_banner_1.jpg',
    eyebrow: 'Game Finder · Đối chiếu thông minh',
    title: 'Chọn đúng laptop, chiến đúng tựa game',
    description: 'So khớp cấu hình máy với yêu cầu của hơn 100 tựa game phổ biến chỉ trong vài giây.',
    cta: 'Khám phá Game Finder',
    href: '/game-filtering',
  },
  {
    image: '/banners/laphub_banner_2.png',
    eyebrow: 'Hệ thống laptop chính hãng',
    title: 'Gaming · Đồ họa · Văn phòng',
    description: 'Hơn 150 dòng laptop từ 9 thương hiệu lớn, bảo hành chính hãng và nhiều quà tặng hấp dẫn.',
    cta: 'Xem tất cả laptop',
    href: '/products',
  },
  {
    image: '/banners/laphub_banner_3.png',
    eyebrow: 'Bộ sưu tập gaming',
    title: 'Chiến game đỉnh cao, làm chủ mọi trận đấu',
    description: 'RTX 50 series, màn hình 240Hz và tản nhiệt buồng hơi cho hiệu năng bứt phá.',
    cta: 'Chọn laptop Gaming',
    href: '/products?category=gaming',
  },
  {
    image: '/banners/laphub_banner_4.png',
    eyebrow: 'AI & sáng tạo',
    title: 'Siêu phẩm laptop AI cho người sáng tạo',
    description: 'Màn hình OLED 3K, hiệu năng AI mạnh mẽ, thiết kế mỏng nhẹ cho công việc chuyên nghiệp.',
    cta: 'Chọn laptop Đồ họa',
    href: '/products?category=graphics',
  },
  {
    image: '/banners/laphub_banner_5.png',
    eyebrow: 'Republic of Gamers',
    title: 'ASUS ROG Strix SCAR – For those who dare',
    description: 'Cấu hình đỉnh cao, màn hình mini LED 240Hz và thiết kế dành riêng cho game thủ khó tính.',
    cta: 'Xem dòng ROG Strix',
    href: '/products?q=ROG%20Strix',
  },
]

const DURATION = 10_000
const TICK = 50

export function HeroCarousel() {
  const [index, setIndex] = useState(0)
  const [elapsed, setElapsed] = useState(0)
  const [paused, setPaused] = useState(false)
  const touchX = useRef<number | null>(null)
  const slide = SLIDES[index]

  const goTo = (next: number) => {
    setIndex((next + SLIDES.length) % SLIDES.length)
    setElapsed(0)
  }

  useEffect(() => {
    if (paused) return
    const id = window.setInterval(() => {
      if (document.hidden) return
      setElapsed((value) => Math.min(DURATION, value + TICK))
    }, TICK)
    return () => window.clearInterval(id)
  }, [paused])

  useEffect(() => {
    if (elapsed < DURATION) return
    setElapsed(0)
    setIndex((current) => (current + 1) % SLIDES.length)
  }, [elapsed])

  const progress = Math.min(1, elapsed / DURATION)

  return (
    <section
      className="hero"
      aria-roledescription="carousel"
      aria-label="Ưu đãi nổi bật"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'ArrowLeft') goTo(index - 1)
        if (e.key === 'ArrowRight') goTo(index + 1)
      }}
    >
      <div
        className="hero-frame"
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
        onTouchStart={(e) => {
          setPaused(true)
          touchX.current = e.touches[0].clientX
        }}
        onTouchEnd={(e) => {
          setPaused(false)
          if (touchX.current == null) return
          const delta = e.changedTouches[0].clientX - touchX.current
          if (Math.abs(delta) > 50) goTo(index + (delta < 0 ? 1 : -1))
          touchX.current = null
        }}
      >
        <div className="hero-slides">
          {SLIDES.map((item, i) => (
            <img key={item.image} src={item.image} alt="" className={i === index ? 'active' : ''} loading={i === 0 ? 'eager' : 'lazy'} />
          ))}
          <div className="hero-glow" />
          <button type="button" className="hero-arrow prev" onClick={() => goTo(index - 1)} aria-label="Banner trước">
            <ChevronLeft size={20} />
          </button>
          <button type="button" className="hero-arrow next" onClick={() => goTo(index + 1)} aria-label="Banner sau">
            <ChevronRight size={20} />
          </button>
          <div className="hero-dots">
            {SLIDES.map((item, i) => (
              <button key={item.image} type="button" className={i === index ? 'active' : ''} onClick={() => goTo(i)} aria-label={`Banner ${i + 1}`} />
            ))}
          </div>
        </div>
        <div className="hero-caption">
          <div className="hero-copy">
            <span className="eyebrow"><Sparkles size={13} /> {slide.eyebrow}</span>
            <h1>{slide.title}</h1>
            <p>{slide.description}</p>
          </div>
          <Link to={slide.href} className="btn btn-primary hero-cta">
            {slide.cta} <ArrowRight size={16} />
          </Link>
        </div>
        <div className="hero-progress" aria-hidden="true">
          <span className="track" />
          <span className="grow left" style={{ width: `${progress * 50}%` }} />
          <span className="grow right" style={{ width: `${progress * 50}%` }} />
        </div>
      </div>
    </section>
  )
}
