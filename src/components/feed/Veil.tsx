// A post or story the AI marked is never stopped: it is blurred, says why, and opens with a tap.
import { useState, type ReactNode } from 'react'
import { EyeOff } from 'lucide-react'
import { blurWhy } from '../../lib/extras'
import { t } from '../../lib/i18n'

export function VeilButton({ why, onOpen }: { why: string; onOpen: () => void }) {
  return (
    <button type="button" onClick={onOpen} className="relative flex min-h-24 flex-col items-center justify-center gap-1 rounded-2xl bg-black/70 px-6 py-4 text-center text-white">
      <EyeOff size={22} aria-hidden />
      <span className="text-sm font-semibold leading-5">{t(blurWhy(why))}</span>
      <span className="text-sm leading-5">{t('Tap to see it')}</span>
    </button>
  )
}

export function Veil({ why, children }: { why?: string; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  if (!why || open) return children
  return (
    <div className="relative mt-2 grid min-h-32 place-items-center overflow-hidden rounded-2xl">
      <div inert className="pointer-events-none col-start-1 row-start-1 max-h-96 w-full self-start overflow-hidden blur-2xl select-none">{children}</div>
      <div className="col-start-1 row-start-1"><VeilButton why={why} onOpen={() => setOpen(true)} /></div>
    </div>
  )
}
