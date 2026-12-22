// Small building blocks shared by every screen, so spacing, radius and colour stay consistent.
import { avatarUrl } from '../lib/avatars'
import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { LoaderCircle, TriangleAlert } from 'lucide-react'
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
export function Spinner({ label = 'Loading', rows = 3 }: { label?: string; rows?: number }) {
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
      <p className="text-[15px] font-medium text-ink-900">{title}</p>
      {children && <div className="mt-1 text-sm leading-5 text-ink-500">{children}</div>}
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
      <span className="mb-1.5 block text-[13px] font-medium text-ink-700">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-ink-500">{hint}</span>}
    </label>
  )
}

export const inputClass =
  'hairline h-12 w-full rounded-[12px] bg-surface/80 px-3 text-base text-ink-900 shadow-[inset_0_1px_2px_rgb(27_26_23/0.06)] transition-colors placeholder:text-ink-300 focus:border-accent-strong focus:bg-surface focus:outline-none'

// Page title row used at the top of every tab
export function PageHeader({
  title,
  subtitle,
  action,
}: {
  title: string
  subtitle?: string
  action?: ReactNode
}) {
  return (
    <header className="flex items-start justify-between gap-3 px-4 pb-3 pt-5 md:px-6">
      <div className="min-w-0">
        <h1 className="text-[22px] font-semibold leading-7 tracking-tight text-ink-950">{title}</h1>
        {subtitle && <p className="mt-0.5 truncate text-sm text-ink-500">{subtitle}</p>}
      </div>
      {action}
    </header>
  )
}
