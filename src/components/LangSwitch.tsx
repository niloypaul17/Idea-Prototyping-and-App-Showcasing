// The two small switches found on every device: English / Bangla, and light / dark (the new theme spreads from it like ink).
// Used on the welcome page, in the laptop's top bar and in the phone's side bar.
import { useSyncExternalStore } from 'react'
import { Moon, Sun } from 'lucide-react'
import { setLang, t, useLang, type Lang } from '../lib/i18n'
import { setThemePref } from '../lib/theme'
import './switches.css'

const LANGS: { id: Lang; short: string; name: string }[] = [
  { id: 'en', short: 'EN', name: 'English' },
  { id: 'bn', short: 'বাং', name: 'বাংলা' },
]

export function LangSwitch({ className = '' }: { className?: string }) {
  const lang = useLang()
  return (
    <div role="radiogroup" aria-label={t('Language')} className={`lang-switch ${className}`} data-lang={lang}>
      {LANGS.map((l) => (
        <button
          key={l.id}
          type="button"
          role="radio"
          aria-checked={lang === l.id}
          aria-label={l.name}
          lang={l.id}
          onClick={() => void setLang(l.id).catch(() => {})}
        >
          {l.short}
        </button>
      ))}
    </div>
  )
}

const watchTheme = (changed: () => void) => {
  const o = new MutationObserver(changed)
  o.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
  return () => o.disconnect()
}

export function ThemeButton({ className = '' }: { className?: string }) {
  const dark = useSyncExternalStore(watchTheme, () => document.documentElement.dataset.theme === 'dark')
  return (
    <button
      type="button"
      className={`theme-button ${className}`}
      aria-label={dark ? t('Use light mode') : t('Use dark mode')}
      onClick={(e) => setThemePref(dark ? 'light' : 'dark', e.currentTarget)}
    >
      {dark ? <Sun size={19} aria-hidden /> : <Moon size={19} aria-hidden />}
    </button>
  )
}
