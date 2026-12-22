// Home card: after a Google sign-in (or for an older account) the mobile number is still missing.
// It asks once, gently; "Later" hides it for 7 days on this device. Details are added in Settings.
import { useState } from 'react'
import { Link } from 'react-router'
import { Smartphone, X } from 'lucide-react'
import { useSession } from '../hooks/useSession'
import { t } from '../lib/i18n'

const SNOOZE = 'hm-details-later'

export function FinishDetails() {
  const { privateProfile } = useSession()
  const [hidden, setHidden] = useState(() => Number(localStorage.getItem(SNOOZE) ?? 0) > Date.now())
  if (!privateProfile || privateProfile.phone || hidden) return null
  const missing = [!privateProfile.phone && 'mobile number', !privateProfile.city && 'city'].filter(Boolean).join(' and ')
  return (
    <div className="glass rise-in mb-4 flex items-center gap-3 rounded-[18px] p-3.5">
      <span className="grid size-10 shrink-0 place-items-center rounded-[12px] bg-accent-tint text-accent-strong">
        <Smartphone size={19} strokeWidth={1.8} aria-hidden />
      </span>
      <Link to="/settings#private" className="min-w-0 flex-1">
        <span className="block text-sm font-medium text-ink-950">{t('Add your')} {missing}</span>
        <span className="block text-xs leading-4 text-ink-500">
          {t('So the people you help can reach you. Only you see it.')}
        </span>
      </Link>
      <button
        type="button"
        aria-label={t('Later')}
        title={t('Later')}
        className="grid size-11 shrink-0 place-items-center rounded-full text-ink-500 hover:bg-ink-100/60"
        onClick={() => {
          localStorage.setItem(SNOOZE, String(Date.now() + 7 * 86400e3))
          setHidden(true)
        }}
      >
        <X size={17} strokeWidth={1.8} />
      </button>
    </div>
  )
}
