// Footer for the welcome, legal, contact and 404 pages: a slim glass bar pinned to the bottom of the
// screen, so it is always in view without scrolling (owner, 7 Dec). A spacer keeps the page's last
// lines clear of it. It is drawn on <body> (a portal) so page animations never move it.
import { createPortal } from 'react-dom'
import { Link } from 'react-router'
import { Mail, Phone } from 'lucide-react'
import { COPYRIGHT_YEAR, SUPPORT_EMAIL, SUPPORT_PHONE, SUPPORT_PHONE_LABEL } from '../lib/site'
import { t } from '../lib/i18n'

export function Footer({ className = '' }: { className?: string }) {
  return (
    <>
      <div className="site-footer-space" aria-hidden />
      {createPortal(
        <footer className={`site-footer ${className}`}>
          <nav aria-label={t('Footer')} className="site-footer-row">
            <Link to="/about">{t('About')}</Link>
            <Link to="/contact">{t('Contact')}</Link>
            <Link to="/terms">{t('Terms')}</Link>
            <Link to="/privacy">{t('Privacy')}</Link>
            <Link to="/cookies">{t('Cookies')}</Link>
            <a href={`mailto:${SUPPORT_EMAIL}`} aria-label={t('Email {SUPPORT_EMAIL}', { SUPPORT_EMAIL })} title={SUPPORT_EMAIL}>
              <Mail size={16} strokeWidth={1.8} aria-hidden />
            </a>
            <a href={`tel:${SUPPORT_PHONE}`} aria-label={t('Call {SUPPORT_PHONE_LABEL}', { SUPPORT_PHONE_LABEL })} title={SUPPORT_PHONE_LABEL}>
              <Phone size={16} strokeWidth={1.8} aria-hidden />
            </a>
          </nav>
          <p className="site-footer-copy">© {COPYRIGHT_YEAR} {t('Haatmilao. Made in Bangladesh.')}</p>
        </footer>,
        document.body,
      )}
    </>
  )
}
