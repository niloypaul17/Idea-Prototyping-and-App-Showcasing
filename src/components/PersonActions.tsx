// The buttons beside a person: Follow / Following / Requested, and Handshake (only when you share a community).
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { Check, HeartHandshake, MessageCircle, UserPlus } from 'lucide-react'
import { openDirect } from '../lib/chats'
import { errorText } from '../lib/supabase'
import { follow, removeShake, shake, unfollow, answerShake, type Relation } from '../lib/people'
import { t } from '../lib/i18n'

export function PersonActions({ id, relation, sameCommunity, onChange }: { id: string; relation: Relation; sameCommunity: boolean; onChange: (r: Relation) => void }) {
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function run(f: () => Promise<Relation | void>, next: Relation) {
    setBusy(true)
    setError('')
    try {
      const r = await f()
      onChange((r as Relation) || next)
    } catch (e) {
      setError(errorText(e))
    }
    setBusy(false)
  }
  if (relation === 'self') return null
  const btn = 'inline-flex h-10 items-center gap-1.5 rounded-[10px] px-3 text-[14px] font-medium disabled:opacity-50'
  const following = relation === 'following' || relation === 'handshake'
  return (
    <div className="flex flex-wrap items-center gap-2">
      {relation === 'handshake' && (
        <button type="button" disabled={busy} onClick={() => void run(async () => void navigate(`/messages/${await openDirect(id)}`), 'handshake')} className={`${btn} btn-primary`}>
          <MessageCircle size={16} aria-hidden /> {t('Message')}
        </button>
      )}
      {relation === 'handshake' ? (
        <button type="button" disabled={busy} onClick={() => window.confirm(t('Remove this handshake?')) && void run(() => removeShake(id).then(() => unfollow(id)), 'none')} className={`${btn} btn-glass`}>
          <Check size={16} aria-hidden /> {t('Handshake')}
        </button>
      ) : relation === 'handshake_incoming' ? (
        <button type="button" disabled={busy} onClick={() => void run(() => answerShake(id, true), 'handshake')} className={`${btn} btn-primary`}>
          <HeartHandshake size={16} aria-hidden /> {t('Accept handshake')}
        </button>
      ) : relation === 'handshake_sent' ? (
        <span className={`${btn} text-ink-700`}>{t('Handshake requested')}</span>
      ) : sameCommunity ? (
        <button type="button" disabled={busy} onClick={() => void run(() => shake(id) as Promise<Relation>, 'handshake_sent')} className={`${btn} btn-primary`}>
          <HeartHandshake size={16} aria-hidden /> {t('Handshake')}
        </button>
      ) : null}
      {relation !== 'handshake' &&
        (following ? (
          <button type="button" disabled={busy} onClick={() => void run(() => unfollow(id), 'none')} className={`${btn} btn-glass`}>{t('Following')}</button>
        ) : relation === 'follow_sent' ? (
          <button type="button" disabled={busy} onClick={() => void run(() => unfollow(id), 'none')} className={`${btn} btn-glass`}>{t('Requested')}</button>
        ) : (
          <button type="button" disabled={busy} onClick={() => void run(async () => ((await follow(id)) === 'pending' ? 'follow_sent' : 'following'), 'following')} className={`${btn} btn-glass`}>
            <UserPlus size={16} aria-hidden /> {t('Follow')}
          </button>
        ))}
      {error && <span role="alert" className="w-full text-xs text-urgent">{error}</span>}
    </div>
  )
}
