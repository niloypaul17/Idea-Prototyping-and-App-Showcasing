// Footer for the welcome, legal, contact and 404 pages.
import { Link } from 'react-router'
import { Mail, Phone } from 'lucide-react'
import { COPYRIGHT_YEAR, SUPPORT_EMAIL, SUPPORT_PHONE, SUPPORT_PHONE_LABEL } from '../lib/site'

export function Footer({ className = '' }: { className?: string }) {
  return (
    <footer className={`site-footer ${className}`}>
      <nav aria-label="Footer" className="flex flex-wrap justify-center gap-x-5 gap-y-2 text-sm">
        <Link to="/about">About</Link>
        <Link to="/contact">Contact</Link>
        <Link to="/terms">Terms</Link>
        <Link to="/privacy">Privacy</Link>
      </nav>
      <div className="mt-3 flex flex-wrap justify-center gap-x-5 gap-y-1.5 text-[13px]">
        <a href={`mailto:${SUPPORT_EMAIL}`} className="inline-flex items-center gap-1.5">
          <Mail size={14} strokeWidth={1.8} aria-hidden /> {SUPPORT_EMAIL}
        </a>
        <a href={`tel:${SUPPORT_PHONE}`} className="inline-flex items-center gap-1.5">
          <Phone size={14} strokeWidth={1.8} aria-hidden /> {SUPPORT_PHONE_LABEL}
        </a>
      </div>
      <p className="mt-3 text-center text-xs">© {COPYRIGHT_YEAR} Haatmilao. Made in Bangladesh.</p>
    </footer>
  )
}
