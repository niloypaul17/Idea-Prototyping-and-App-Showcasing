// Small pieces shared by the panels of an event (plan, checklist, costs, guests, food, tasks, links).
import type { FormEvent, ReactNode } from 'react'
import { Plus, X } from 'lucide-react'
import { foldAway } from '../Motion'
import { Card, inputClass } from '../ui'
import { t } from '../../lib/i18n'
import type { Tour, TourItem, TourMember } from '../../types'

/** Run a change, then reload; the page shows the database's message if it refuses. */
export type Act = (run: () => PromiseLike<{ error: unknown }>) => Promise<void>

/** What every list panel gets. `remove` deletes an item and offers Undo. */
export type PanelProps = {
  tour: Tour
  items: TourItem[]
  members: TourMember[]
  names: Record<string, string>
  me: string
  act: Act
  remove: (i: TourItem) => void
  reorder: (ids: string[]) => void
}

export function Row({ children }: { children: ReactNode }) {
  return <div data-row className="flex min-h-13 items-center gap-3 px-4 py-2">{children}</div>
}

export function RemoveButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={(e) => void foldAway(e.currentTarget).then(onClick)}
      aria-label={label}
      className="-mr-2 grid size-11 shrink-0 place-items-center rounded-lg text-ink-500 hover:bg-ink-100 hover:text-ink-900"
    >
      <X size={17} strokeWidth={2} />
    </button>
  )
}

export function AddForm({ onSubmit, label, children }: { onSubmit: (e: FormEvent) => void; label: string; children: ReactNode }) {
  return (
    <form onSubmit={onSubmit}>
      <Card className="space-y-2 p-3">
        <p className="px-1 text-sm font-medium text-ink-700">{label}</p>
        {children}
        <button type="submit" className="btn-primary h-11 w-full text-sm">
          <Plus size={16} strokeWidth={2} /> {t('Add')}
        </button>
      </Card>
    </form>
  )
}

/** Who does it: everyone in the group, or nobody chosen yet. */
export function WhoSelect({ value, onChange, members, names, label, none }: { value: string; onChange: (id: string) => void; members: TourMember[]; names: Record<string, string>; label: string; none: string }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} aria-label={label} className={`${inputClass} h-11!`}>
      <option value="">{none}</option>
      {members.map((m) => (
        <option key={m.user_id} value={m.user_id}>
          {names[m.user_id]}
        </option>
      ))}
    </select>
  )
}

export const WhoTag = ({ name }: { name: string }) => (
  <span className="shrink-0 rounded-md bg-accent-tint px-2 py-0.5 text-xs font-medium text-accent-strong">{name}</span>
)
