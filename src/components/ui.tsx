// Small building blocks shared by every screen, so spacing, radius and colour stay consistent.
import { avatarUrl } from '../lib/avatars'
import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { LoaderCircle, TriangleAlert, type LucideIcon } from 'lucide-react'
import { useLocation } from 'react-router'
import { placeOf } from './navItems'
import { PetalBadge } from './PetalBadge'
import { initials } from '../lib/format'
import { t } from '../lib/i18n'

type ButtonKind = 'primary' | 'secondary' | 'quiet' | 'danger'

// Mac-style buttons: btn-primary / btn-glass are defined in src/index.css.
const buttonStyles: Record<ButtonKind, string> = {
  primary: 'btn-primary',
  secondary: 'btn-glass',
  quiet:
    'inline-flex h-12 items-center justify-center gap-2 rounded-[12px] px-4 text-[15px] font-medium text-ink-700 transition-colors hover:bg-surface/60 active:bg-surface/80',
  danger: 'btn-glass text-urgent!',
}

export function Button({
  kind = 'primary',
  busy = false,
  className = '',
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { kind?: ButtonKind; busy?: boolean }) {
  return (
    <button
      className={`disabled:opacity-50 ${buttonStyles[kind]} ${className}`}
      {...rest}
      disabled={busy || rest.disabled}
    >
      {busy && <LoaderCircle size={18} strokeWidth={1.5} className="animate-spin" />}
      {children}
    </button>
  )
}

/** Loading placeholder: grey bars in the shape of a list of cards, instead of a spinner. Screen readers hear "label". */
export function Spinner({ label = t('Loading'), rows = 3 }: { label?: string; rows?: number }) {
  return (
    <div className="space-y-3 px-1 py-4" role="status" aria-busy="true">
      <span className="sr-only">{label}</span>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="skeleton-card flex items-center gap-3 rounded-[14px] p-4" aria-hidden>
          <div className="skeleton size-11 shrink-0 rounded-[12px]" />
          <div className="min-w-0 flex-1 space-y-2">
            <div className="skeleton h-3.5 w-2/3 rounded-md" />
            <div className="skeleton h-3 w-full rounded-md" />
            <div className="skeleton h-3 w-1/2 rounded-md" />
          </div>
        </div>
      ))}
    </div>
  )
}

export function Notice({
  tone = 'error',
  children,
}: {
  tone?: 'error' | 'caution' | 'info'
  children: ReactNode
}) {
  const styles = {
    error: 'bg-urgent-tint text-urgent',
    caution: 'bg-caution-tint text-caution',
    info: 'bg-accent-tint text-accent-strong',
  }[tone]
  return (
    <div
      className={`flex gap-2 rounded-[10px] px-3 py-2.5 text-sm leading-5 ${styles}`}
      role={tone === 'error' ? 'alert' : 'status'}
    >
      {tone !== 'info' && <TriangleAlert size={18} strokeWidth={1.5} className="mt-px shrink-0" />}
      {/* problems from the database or the sign-in come as plain English sentences: shown in the chosen language */}
      <div>{typeof children === 'string' ? t(children) : children}</div>
    </div>
  )
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="px-6 py-12 text-center">
      <p className="text-[17px] font-semibold text-ink-950">{title}</p>
      {children && <div className="mx-auto mt-1 max-w-[44ch] text-base leading-6 text-ink-700">{children}</div>}
    </div>
  )
}

/** A round profile photo, or the initials when there is none. `photo` is a path in the avatars bucket. */
export function Avatar({ name, size = 40, photo }: { name: string; size?: number; photo?: string | null }) {
  const src = avatarUrl(photo)
  if (src)
    return (
      <img
        src={src}
        alt=""
        width={size}
        height={size}
        loading="lazy"
        className="shrink-0 rounded-full bg-ink-100 object-cover"
        style={{ width: size, height: size }}
      />
    )
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded-full bg-ink-100 font-medium text-ink-700"
      style={{ width: size, height: size, fontSize: size * 0.38 }}
      aria-hidden
    >
      {initials(name)}
    </span>
  )
}

export function Card({ className = '', children }: { className?: string; children: ReactNode }) {
  return (
    <div className={`glass ${className.includes('rounded') ? '' : 'rounded-2xl'} ${className}`}>{children}</div>
  )
}

export function Field({
  label,
  children,
  hint,
}: {
  label: string
  children: ReactNode
  hint?: string
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium text-ink-700">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-ink-500">{hint}</span>}
    </label>
  )
}

export const inputClass =
  'hairline h-12 w-full rounded-[12px] bg-surface/80 px-3 text-base text-ink-900 shadow-[inset_0_1px_2px_rgb(27_26_23/0.06)] transition-colors placeholder:text-ink-500 focus:border-accent-strong focus:bg-surface focus:outline-none'

/** The top of a page: its title on a small wave in the section's colour, with the page's badge. The main button goes in `action`. */
export function PageHeader({
  title,
  subtitle,
  action,
  icon,
}: {
  title: string
  subtitle?: string
  action?: ReactNode
  icon?: LucideIcon
}) {
  const place = placeOf(useLocation().pathname)
  return (
    <header className={`page-head ${place.sec}`}>
      <svg className="page-waves" viewBox="0 0 1000 40" preserveAspectRatio="none" aria-hidden>
        {['one', 'two', 'thread'].map((c) => (
          <path key={c} className={`page-wave-${c}`} d="M0 20C120 2 260 2 420 18S760 42 1000 14" />
        ))}
      </svg>
      <PetalBadge icon={icon ?? place.icon} />
      <div className="page-title">
        <h1>{title}</h1>
        {subtitle?.trim() && <p>{subtitle}</p>}
      </div>
      {action && <div className="page-action">{action}</div>}
    </header>
  )
}
