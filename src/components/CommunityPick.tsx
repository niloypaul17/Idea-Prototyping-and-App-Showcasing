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

/** Under an empty list: it may only be empty because one community is chosen at the top. */
export function ShowAll() {
  const { chosen, setCircleId } = useSession()
  if (!chosen) return null
  return (
    <button type="button" onClick={() => setCircleId('all')} className="btn-glass mx-auto mt-3 h-11 px-4 text-sm">
      {t('Look in all communities')}
    </button>
  )
}
