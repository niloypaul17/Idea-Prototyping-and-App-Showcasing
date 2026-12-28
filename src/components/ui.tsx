// Small building blocks shared by every screen, so spacing, radius and colour stay consistent.
import { avatarUrl } from '../lib/avatars'
import { useEffect, useState, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { ArrowLeft, LoaderCircle, TriangleAlert, type LucideIcon } from 'lucide-react'
import { useLocation } from 'react-router'
import { placeOf } from './navItems'
import { PetalBadge } from './PetalBadge'
import { initials } from '../lib/format'
import { num, t } from '../lib/i18n'
import { useGoUp } from '../lib/trail'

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
type Shape = 'rows' | 'post' | 'card' | 'chat' | 'profile'
const Bone = ({ className }: { className: string }) => <div className={`skeleton ${className}`} />

/** Grey shapes where content is still loading, drawn like that content. Titles, tabs and buttons stay on the page. */
export function Spinner({ label = t('Loading'), rows = 3, shape = 'rows' }: { label?: string; rows?: number; shape?: Shape }) {
  const one = (i: number) => {
    if (shape === 'chat') return <Bone key={i} className={`rounded-[18px] ${i % 3 === 1 ? 'ml-auto h-10 w-2/5' : i % 3 === 0 ? 'h-14 w-3/5' : 'h-10 w-1/3'}`} />
    if (shape === 'profile')
      return (
        <div key={i} className="skeleton-card overflow-hidden rounded-2xl">
          <Bone className="h-40 w-full" />
          <div className="space-y-2.5 p-4">
            <Bone className="h-5 w-2/5 rounded-md" />
            <Bone className="h-3.5 w-4/5 rounded-md" />
            <Bone className="h-3.5 w-3/5 rounded-md" />
          </div>
        </div>
      )
    const text = (
      <div className="min-w-0 flex-1 space-y-2">
        <Bone className="h-3.5 w-2/3 rounded-md" />
        <Bone className="h-3 w-full rounded-md" />
        {shape === 'rows' && <Bone className="h-3 w-1/2 rounded-md" />}
      </div>
    )
    if (shape === 'card')
      return (
        <div key={i} className="skeleton-card overflow-hidden rounded-[14px]">
          <Bone className="h-28 w-full" />
          <div className="p-4">{text}</div>
        </div>
      )
    return (
      <div key={i} className="skeleton-card rounded-[14px] p-4">
        <div className="flex items-center gap-3">
          <Bone className={`size-11 shrink-0 ${shape === 'post' ? 'rounded-full' : 'rounded-[12px]'}`} />
          {text}
        </div>
        {shape === 'post' && <Bone className="mt-3 h-40 w-full rounded-[12px]" />}
      </div>
    )
  }
  return (
    <>
      <div className={shape === 'card' ? 'grid gap-3 py-4 sm:grid-cols-2 xl:grid-cols-3' : 'space-y-3 px-1 py-4'} role="status" aria-busy="true">
        <span className="sr-only">{label}</span>
        {Array.from({ length: rows }, (_, i) => one(i))}
      </div>
      <Slow />
    </>
  )
}

/** While a page itself is being downloaded: its header in the section's colour, then the shape of its content. */
export function PageLoading() {
  const path = useLocation().pathname
  if (path === '/') return <div className="page-wide px-4"><Spinner shape="post" rows={2} /></div>
  if (/^\/(messages|events)\/(?!new)/.test(path)) return <div className="w-full p-4"><Spinner shape="chat" rows={7} /></div>
  const titled = !/^\/(me|admin|welcome)$/.test(path) && /^\/[^/]+$|^\/games\/(new|mine|daily)$|^\/events\/new$/.test(path)
  const place = placeOf(path)
  return (
    <div className="page-wide px-4 md:px-6">
      {titled && (
        <header className={`page-head -mx-4 md:-mx-6 ${place.sec}`}>
          <PetalBadge icon={place.icon} />
          <Bone className="h-6 w-40 rounded-md" />
        </header>
      )}
      <Spinner />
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

/** Something did not load: why, and a button to try again. */
export function LoadFailed({ error, again }: { error: string; again: () => void }) {
  return (
    <Notice>
      <p>{t(error)}</p>
      <button type="button" onClick={again} className="btn-glass mt-2 h-11 px-4 text-sm text-ink-950">{t('Try again')}</button>
    </Notice>
  )
}

/** After 15 seconds of waiting */
function Slow() {
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), 15_000)
    return () => clearTimeout(timer)
  }, [])
  return slow && <LoadFailed error="This takes longer than usual." again={() => location.reload()} />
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

/** The red number of unread things in the corner of an icon; the button's own label says it in words. */
export function Unread({ n, className = 'right-0 top-0' }: { n: number; className?: string }) {
  if (n < 1) return null
  return (
    <span aria-hidden className={`absolute ${className} flex h-4 min-w-4 items-center justify-center rounded-full bg-urgent px-1 text-[11px] font-semibold leading-none text-white tabular-nums`}>
      {n > 9 ? num('9+') : num(n)}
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

/** The one back button: one level up, not to the page before (lib/trail.ts). */
export function BackButton({ className = 'text-ink-700 hover:bg-ink-100' }: { className?: string }) {
  const up = useGoUp()
  return (
    <button
      type="button"
      aria-label={t('Back')}
      title={t('Back')}
      onClick={up}
      className={`grid size-11 shrink-0 place-items-center rounded-[12px] ${className}`}
    >
      <ArrowLeft size={20} strokeWidth={1.75} aria-hidden />
    </button>
  )
}

/** The top of a page: its title on a small wave in the section's colour, with the page's badge. The main button goes in `action`.
 *  Computers show a back button on every page. `back`: phones too (pages without the bars), or false for none. */
export function PageHeader({
  title,
  subtitle,
  action,
  icon,
  back,
}: {
  title: string
  subtitle?: string
  action?: ReactNode
  icon?: LucideIcon
  back?: boolean
}) {
  const place = placeOf(useLocation().pathname)
  return (
    <header className={`page-head ${place.sec}`}>
      <svg className="page-waves" viewBox="0 0 1000 40" preserveAspectRatio="none" aria-hidden>
        {['one', 'two', 'thread'].map((c) => (
          <path key={c} className={`page-wave-${c}`} d="M0 20C120 2 260 2 420 18S760 42 1000 14" />
        ))}
      </svg>
      {back !== false && <BackButton className={`page-back ${back ? '' : 'max-md:hidden!'}`} />}
      <PetalBadge icon={icon ?? place.icon} />
      <div className="page-title">
        <h1>{title}</h1>
        {subtitle?.trim() && <p>{subtitle}</p>}
      </div>
      {action && <div className="page-action">{action}</div>}
    </header>
  )
}
