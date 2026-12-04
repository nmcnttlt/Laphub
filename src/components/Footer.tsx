import { Mail, Phone } from 'lucide-react'
import { SITE } from '../config'
import { useApp } from '../store/AppContext'
import { Logo } from './Logo'

function GmailIcon() {
  return (
    <svg viewBox="0 0 24 24" width="17" height="17" fill="currentColor" aria-hidden="true">
      <path d="M3 5h18a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1h-3V9.7l-6 4.3-6-4.3V19H3a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Zm1 2.3V7h.2L12 12.4 19.8 7H20v.3l-8 5.7-8-5.7Z" />
    </svg>
  )
}

function FacebookIcon() {
  return (
    <svg viewBox="0 0 24 24" width="17" height="17" fill="currentColor" aria-hidden="true">
      <path d="M13.5 21v-7.5h2.6l.4-3h-3V8.6c0-.9.3-1.5 1.6-1.5h1.6V4.4c-.3 0-1.3-.1-2.4-.1-2.4 0-4 1.5-4 4.2v2h-2.6v3h2.6V21h3.2Z" />
    </svg>
  )
}

function GithubIcon() {
  return (
    <svg viewBox="0 0 24 24" width="17" height="17" fill="currentColor" aria-hidden="true">
      <path d="M12 2C6.5 2 2 6.5 2 12c0 4.4 2.9 8.1 6.8 9.5.5.1.7-.2.7-.5v-1.7c-2.8.6-3.4-1.2-3.4-1.2-.5-1.1-1.1-1.4-1.1-1.4-.9-.6.1-.6.1-.6 1 .1 1.5 1 1.5 1 .9 1.5 2.3 1.1 2.9.8.1-.6.4-1.1.6-1.3-2.2-.3-4.5-1.1-4.5-4.9 0-1.1.4-2 1-2.7-.1-.3-.4-1.3.1-2.7 0 0 .8-.3 2.7 1a9.4 9.4 0 0 1 5 0c1.9-1.3 2.7-1 2.7-1 .5 1.4.2 2.4.1 2.7.6.7 1 1.6 1 2.7 0 3.8-2.3 4.6-4.5 4.9.4.3.7 1 .7 2v3c0 .3.2.6.7.5A10 10 0 0 0 22 12c0-5.5-4.5-10-10-10Z" />
    </svg>
  )
}

export function Footer() {
  const { settings } = useApp()
  const socialLinks = [
    { id: 'gmail', label: 'Gmail', href: `mailto:${settings.contactEmail}`, icon: 'mail' as const },
    { id: 'facebook', label: 'Facebook', href: settings.socialFacebook, icon: 'facebook' as const },
    { id: 'github', label: 'GitHub', href: settings.socialGithub, icon: 'github' as const },
  ].filter((link) => Boolean(link.href))

  return (
    <footer className="site-footer">
      <div className="container footer-grid">
        <div className="footer-brand">
          <Logo />
          <p className="footer-slogan">{settings.slogan}</p>
          <p className="footer-desc">Chọn laptop phù hợp, đồng hành cùng mọi nhu cầu.</p>
          <div className="footer-social">
            <span>Kết nối với chúng tôi</span>
            <div className="social-links">
              {socialLinks.map((link) => (
                <a
                  key={link.id}
                  href={link.href}
                  aria-label={link.label}
                  title={link.label}
                  target={link.href.startsWith('http') ? '_blank' : undefined}
                  rel={link.href.startsWith('http') ? 'noreferrer' : undefined}
                >
                  {link.icon === 'mail' ? <GmailIcon /> : link.icon === 'facebook' ? <FacebookIcon /> : <GithubIcon />}
                </a>
              ))}
            </div>
          </div>
        </div>
        <div className="footer-contact">
          <h3>Liên hệ</h3>
          <a href={`tel:${settings.hotline.replace(/\s/g, '')}`} className="contact-row">
            <span className="contact-icon"><Phone size={17} /></span>
            <span>
              <small>Hotline</small>
              <strong>{settings.hotline}</strong>
            </span>
          </a>
          <a href={`mailto:${settings.contactEmail}`} className="contact-row">
            <span className="contact-icon"><Mail size={17} /></span>
            <span>
              <small>Email</small>
              <strong>{settings.contactEmail}</strong>
            </span>
          </a>
        </div>
      </div>
      <div className="footer-bottom">
        <div className="container">© {SITE.year} {settings.siteName}. All rights reserved.</div>
      </div>
    </footer>
  )
}

export function CompactFooter() {
  const { settings } = useApp()
  return (
    <footer className="compact-footer">
      <div className="container compact-footer-inner">
        <div className="compact-footer-brand">
          <Logo />
          <span>© {SITE.year} {settings.siteName}. All rights reserved.</span>
        </div>
        <div className="compact-footer-links">
          <a href={`tel:${settings.hotline.replace(/\s/g, '')}`}>Hotline: {settings.hotline}</a>
          <a href={`mailto:${settings.contactEmail}`}>{settings.contactEmail}</a>
        </div>
      </div>
    </footer>
  )
}
