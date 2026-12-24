// "Report": a small button that opens a sheet to report a request, message, listing, tour, question or
// person. The database copies only the reported words into the report (report_content), so admins
// act on that and never open anyone's chat. Optionally blocks the person too (block_user).
import { useState } from 'react'
import { Check, Flag } from 'lucide-react'
import { supabase, errorText } from '../lib/supabase'
import { useSession } from '../hooks/useSession'
import {
  NOTE_MAX,
  REPORT_REASONS,
  kindLabel,
  noteError,
  type ReportKind,
  type ReportReason,
} from '../lib/moderation'
import { Sheet } from './Sheet'
import { Button, Notice, inputClass } from './ui'
import { t } from '../lib/i18n'

export function ReportButton({
  kind,
  target,
  targetUser,
  targetName,
  look = 'text',
  className = '',
  onBlocked,
}: {
  kind: ReportKind
  target: string
  targetUser?: string | null // whose it is: offers "Also block" and hides the button on my own things
  targetName?: string
  // text: "⚑ Report"; bar: a 44 px icon button like Back/Share in a page header; icon: tiny, in a chat bubble;
  // line: beside "Delete" under a comment, in the colour of the text around it
  look?: 'text' | 'bar' | 'icon' | 'line'
  className?: string
  onBlocked?: () => void
}) {
  const { session } = useSession()
  const [open, setOpen] = useState(false)
  const me = session?.user.id
  if (!me || (targetUser && targetUser === me)) return null // nothing to report on my own

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`${LOOKS[look]} ${className}`}
        aria-label={t('Report this {v1}', { v1: t(kindLabel(kind)) })}
      >
        <Flag size={look === 'bar' ? 18 : look === 'icon' ? 12 : look === 'line' ? 13 : 14} strokeWidth={look === 'bar' ? 1.5 : 1.75} />
        {(look === 'text' || look === 'line') && t('Report')}
      </button>
      {open && (
        <ReportSheet
          kind={kind}
          target={target}
          targetUser={targetUser ?? undefined}
          targetName={targetName}
          onClose={() => setOpen(false)}
          onBlocked={onBlocked}
        />
      )}
    </>
  )
}

const LOOKS = {
  text: 'inline-flex h-8 items-center gap-1.5 rounded-[10px] px-2 text-sm font-medium text-ink-500 transition-colors hover:bg-ink-100 hover:text-ink-900',
  bar: 'flex size-11 items-center justify-center rounded-[10px] text-ink-700 transition-colors hover:bg-ink-100',
  line: 'inline-flex min-h-11 items-center gap-1 text-xs hover:underline',
  icon: 'inline-flex size-6 items-center justify-center rounded-md text-ink-500 transition-colors hover:text-ink-900',
}

function ReportSheet({
  kind,
  target,
  targetUser,
  targetName,
  onClose,
  onBlocked,
}: {
  kind: ReportKind
  target: string
  targetUser?: string
  targetName?: string
  onClose: () => void
  onBlocked?: () => void
}) {
  const [reason, setReason] = useState<ReportReason | null>(null)
  const [note, setNote] = useState('')
  const [block, setBlock] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [sent, setSent] = useState(false)
  const first = targetName?.split(' ')[0] ?? 'this person'
  const tooLong = noteError(note)

  async function send() {
    if (!reason) return setError(t('Pick a reason'))
    if (tooLong) return setError(tooLong)
    setBusy(true)
    setError('')
    const { error } = await supabase.rpc('report_content', {
      p_kind: kind,
      p_target: target,
      p_reason: reason,
      p_note: note.trim(),
    })
    if (error) {
      setBusy(false)
      return setError(errorText(error))
    }
    if (block && targetUser) {
      const b = await supabase.rpc('block_user', { p_user: targetUser })
      if (b.error) {
        setBusy(false)
        return setError(errorText(b.error))
      }
    }
    setBusy(false)
    setSent(true)
  }

  function done() {
    onClose()
    if (block) onBlocked?.()
  }

  if (sent) {
    return (
      <Sheet title={t('Thanks for telling us')} onClose={done}>
        <div className="rise-in space-y-4">
          <p className="text-base leading-6 text-ink-700">
            {kind === 'user' || kind === 'tour' || kind === 'listing' || kind === 'hub_comment'
              ? t('Haatmilao\'s admins will look at it.')
              : t('The community\'s admins will look at it.')}{' '}
            {t('They see only what you reported, never your chats.')}
            {block && t(' You won\'t see {first}\'s posts any more.', { first })}
          </p>
          <Button className="w-full" onClick={done}>
            {t('Done')}
          </Button>
        </div>
      </Sheet>
    )
  }

  return (
    <Sheet
      title={t('Report this {v1}', { v1: t(kindLabel(kind)) })}
      subtitle={t('Admins see what you reported, not who sent it or your chats.')}
      onClose={onClose}
    >
      <div className="space-y-4">
        <fieldset>
          <legend className="mb-1.5 text-sm font-medium text-ink-700">{t('What\'s wrong?')}</legend>
          <div className="space-y-1.5">
            {REPORT_REASONS.map((r) => {
              const on = reason === r.value
              return (
                <button
                  key={r.value}
                  type="button"
                  onClick={() => setReason(r.value)}
                  aria-pressed={on}
                  className={`flex min-h-11 w-full items-center justify-between gap-3 rounded-[12px] px-3 py-2 text-left text-[15px] leading-5 transition-colors ${on ? 'bg-accent-tint text-accent-strong' : 'glass-lite text-ink-900'}`}
                >
                  {t(r.label)}
                  {on && <Check size={16} strokeWidth={2} className="shrink-0" />}
                </button>
              )
            })}
          </div>
        </fieldset>

        <label className="block">
          <span className="mb-1.5 block text-sm font-medium text-ink-700">
            {t('Anything to add?')} <span className="font-normal text-ink-500">{t('(optional)')}</span>
          </span>
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={3}
            className={`${inputClass} h-auto py-2.5`}
            placeholder={t('What happened')}
          />
          <span className={`tabular-nums mt-1 block text-right text-xs ${tooLong ? 'text-urgent' : 'text-ink-500'}`}>
            {note.length}/{NOTE_MAX}
          </span>
        </label>

        {targetUser && (
          <label className="flex min-h-11 cursor-pointer items-center gap-3 text-[15px] text-ink-900">
            <input
              type="checkbox"
              checked={block}
              onChange={(e) => setBlock(e.target.checked)}
              className="size-5 accent-[var(--color-accent-strong)]"
            />
            {t('Also block')} {first}
          </label>
        )}

        {error && <Notice>{error}</Notice>}
        <Button className="w-full" busy={busy} onClick={send}>
          {t('Send report')}
        </Button>
      </div>
    </Sheet>
  )
}
