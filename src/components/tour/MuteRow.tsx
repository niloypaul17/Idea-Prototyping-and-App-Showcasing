// "Mute this chat": no notifications and no badge from it. Only I know. Same row in event chats and private chats.
import { useEffect, useState } from 'react'
import { BellOff } from 'lucide-react'
import { myChats, setChatPrefs } from '../../lib/chats'
import { t } from '../../lib/i18n'

export function MuteRow({ id }: { id: string }) {
  const [on, setOn] = useState(false)
  useEffect(() => {
    myChats(id).then((r) => setOn(Boolean(r[0]?.muted)), () => {})
  }, [id])
  return (
    <div className="flex min-h-[52px] items-center gap-2 rounded-2xl border border-ink-100 bg-surface px-4">
      <span className="chat-setting-ico"><BellOff size={18} strokeWidth={1.9} aria-hidden /></span>
      <span className="min-w-0 flex-1 py-2">
        <span className="block text-sm text-ink-950">{t('Mute this chat')}</span>
        <span className="block text-xs leading-4 text-ink-700">{t('No notifications from here. Nobody is told.')}</span>
      </span>
      <button type="button" role="switch" aria-checked={on} aria-label={t('Mute this chat')} className={`switch ${on ? 'is-on' : ''}`} onClick={() => {
        setOn(!on)
        setChatPrefs(id, { muted: !on }).catch(() => setOn(on))
      }}>
        <span />
      </button>
    </div>
  )
}
