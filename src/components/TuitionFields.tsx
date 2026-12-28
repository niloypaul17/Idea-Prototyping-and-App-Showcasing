// The part of a new ad that only tuition has: who is looking, class, subjects, medium, where, days, pay and which tutor.
import { useState } from 'react'
import { X } from 'lucide-react'
import { LEVELS, MEDIUMS, SUBJECTS, TEACH_WHERE, type Level, type Medium, type Side, type WorkMode } from '../lib/opportunities'
import { Field, inputClass } from './ui'
import { moneyLocale, t } from '../lib/i18n'

export type Tuition = { side: Side; level: Level; subjects: string[]; medium: Medium; work_mode: WorkMode; days: number; rent: string; for_whom: 'anyone' | 'female' | 'male' }
export const NEW_TUITION: Tuition = { side: 'wanted', level: 'ssc', subjects: [], medium: 'bangla', work_mode: 'onsite', days: 3, rent: '', for_whom: 'anyone' }
const TUTORS = { anyone: 'Anyone', female: 'A woman', male: 'A man' }

export function TuitionFields({ value: v, onChange }: { value: Tuition; onChange: (v: Tuition) => void }) {
  const [own, setOwn] = useState('')
  const set = (p: Partial<Tuition>) => onChange({ ...v, ...p })
  const add = (s: string) => {
    const name = s.replace(/[,{}"\\]/g, ' ').trim().slice(0, 24)
    if (name && v.subjects.length < 8 && !v.subjects.includes(name)) set({ subjects: [...v.subjects, name] })
    setOwn('')
  }
  const choose = <T extends string>(label: string, value: T, list: Record<T, string>, change: (x: T) => void) => (
    <Field label={t(label)}>
      <select value={value} onChange={(e) => change(e.target.value as T)} className={inputClass}>
        {(Object.entries(list) as [T, string][]).map(([k, name]) => <option key={k} value={k}>{t(name)}</option>)}
      </select>
    </Field>
  )
  const chip = 'inline-flex min-h-11 items-center gap-1.5 rounded-[10px] px-3 text-sm'
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        {choose('Class', v.level, LEVELS, (level) => set({ level }))}
        {choose('Medium', v.medium, MEDIUMS, (medium) => set({ medium }))}
      </div>
      <div>
        <p className="mb-1.5 text-sm font-medium text-ink-700">{t('Subjects')} <span className="font-normal">{t('· up to 8')}</span></p>
        <div className="flex flex-wrap gap-1.5">
          {v.subjects.map((s) => (
            <button key={s} type="button" aria-label={t('Remove {name}', { name: t(s) })} onClick={() => set({ subjects: v.subjects.filter((x) => x !== s) })} className={`${chip} bg-accent-tint font-medium text-accent-strong`}>
              {t(s)} <X size={14} aria-hidden />
            </button>
          ))}
          {v.subjects.length < 8 && SUBJECTS.filter((s) => !v.subjects.includes(s)).map((s) => <button key={s} type="button" onClick={() => add(s)} className={`${chip} glass-lite text-ink-900`}>{t(s)}</button>)}
        </div>
        {v.subjects.length < 8 && (
          <input value={own} maxLength={24} onChange={(e) => setOwn(e.target.value)} onBlur={() => add(own)} onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), add(own))} placeholder={t('Another subject')} aria-label={t('Another subject')} className={`${inputClass} mt-2`} />
        )}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        {choose('Where', v.work_mode, TEACH_WHERE, (work_mode) => set({ work_mode }))}
        <Field label={t('Days a week')}>
          <select value={v.days} onChange={(e) => set({ days: Number(e.target.value) })} className={inputClass}>
            {[1, 2, 3, 4, 5, 6, 7].map((n) => <option key={n} value={n}>{n.toLocaleString(moneyLocale())}</option>)}
          </select>
        </Field>
        <Field label={t('Pay per month (৳)')}>
          <input value={v.rent} onChange={(e) => set({ rent: e.target.value.replace(/\D/g, '').slice(0, 6) })} inputMode="numeric" placeholder="6000" className={inputClass} />
        </Field>
        {v.side === 'wanted' && choose('Tutor', v.for_whom, TUTORS, (for_whom) => set({ for_whom }))}
      </div>
    </>
  )
}

/** Said before writing an ad and before answering one. */
export function TuitionSafety() {
  return (
    <ul className="list-disc space-y-1 pl-5 text-sm leading-5 text-ink-700">
      <li>{t('Meet the first time in a public place, and take someone with you.')}</li>
      <li>{t('Never pay in advance, not even a "registration fee".')}</li>
      <li>{t('Do not write a child’s name, school or exact address.')}</li>
    </ul>
  )
}
