// Appearance: Light / Dark / System, as a Mac-style segmented control. Logic in src/lib/theme.ts.
import { Monitor, Moon, Sun } from 'lucide-react'
import { useTheme, type ThemePref } from '../lib/theme'
import { Card } from './ui'
import { t } from '../lib/i18n'

const OPTIONS: { value: ThemePref; label: string; icon: typeof Sun }[] = [
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
  { value: 'system', label: 'System', icon: Monitor },
]

export function AppearancePicker() {
  const { pref, setPref } = useTheme()
  return (
    <Card className="p-4">
      <p className="text-sm font-medium text-ink-900">{t('Appearance')}</p>
      <p className="mt-0.5 text-xs text-ink-500">{t('System follows your phone or computer.')}</p>
      <div
        role="radiogroup"
        aria-label={t('Appearance')}
        className="mt-3 grid grid-cols-3 gap-1 rounded-[12px] bg-ink-100/70 p-1"
      >
        {OPTIONS.map(({ value, label, icon: Icon }) => (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={pref === value}
            onClick={(e) => setPref(value, e.currentTarget)}
            className={`flex h-10 items-center justify-center gap-1.5 rounded-[8px] text-[13px] font-medium transition-colors ${
              pref === value
                ? 'bg-surface text-ink-950 shadow-[0_1px_3px_rgb(0_0_0/0.15)]'
                : 'text-ink-500 hover:text-ink-900'
            }`}
          >
            <Icon size={16} strokeWidth={1.75} />
            {t(label)}
          </button>
        ))}
      </div>
    </Card>
  )
}
