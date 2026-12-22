import { useSession } from '../hooks/useSession'
import { Field, inputClass } from './ui'
import { t } from '../lib/i18n'

// "Post to": which community a game or listing goes under (or Everyone). Used by the upload forms.
export function PostTo({ value, onChange }: { value: string; onChange: (id: string) => void }) {
  const { circles } = useSession()
  return (
    <Field label={t('Post to')} hint={t('Everyone can still see it. Your community\'s members find it under their community.')}>
      <select className={inputClass} value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">{t('Everyone (no community)')}</option>
        {circles.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </select>
    </Field>
  )
}

// A row of chips to show everything or only what one of my communities made.
export function CommunityChips({ value, onChange }: { value: string; onChange: (id: string) => void }) {
  const { circles } = useSession()
  if (circles.length === 0) return null
  const chips = [{ id: '', name: t('All') }, ...circles.map((c) => ({ id: c.id, name: t('Made in {name}', { name: c.name }) }))]
  return (
    <div className="no-scrollbar flex gap-1.5 overflow-x-auto" role="group" aria-label={t('Community')}>
      {chips.map((c) => (
        <button
          key={c.id}
          type="button"
          aria-pressed={value === c.id}
          onClick={() => onChange(c.id)}
          className={`h-11 shrink-0 rounded-[10px] px-3 text-sm font-medium transition-colors ${
            value === c.id ? 'bg-ink-900 text-paper' : 'glass-lite text-ink-700 hover:text-ink-950'
          }`}
        >
          {c.name}
        </button>
      ))}
    </div>
  )
}
