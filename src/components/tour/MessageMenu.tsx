// Hold a message (or press its "…" button on a computer) to get this menu: the coloured reactions on top, then
// Reply, Copy, Edit, Forward, Pin, Save, Delete for me, Unsend. Unsending is for the author, and in event chats
// also for the admin and moderators (the database checks it again).
import { Copy, Download, EyeOff, Forward, Pencil, Pin, PinOff, Reply, Trash2 } from 'lucide-react'
import { Sheet } from '../Sheet'
import { ReactionFace } from '../feed/ReactionFace'
import { REACTIONS, type ReactionKind } from '../../lib/feed'
import { t } from '../../lib/i18n'

export type MenuAction = 'reply' | 'copy' | 'edit' | 'forward' | 'pin' | 'unpin' | 'save' | 'hide' | 'delete'

export function MessageMenu({
  preview,
  pinned,
  canCopy,
  canSave,
  canDelete,
  canEdit,
  canForward,
  canReact,
  mine,
  reacted,
  onReact,
  onAction,
  onClose,
}: {
  preview: string
  pinned: boolean
  canCopy: boolean
  canSave: boolean
  canDelete: boolean
  canEdit: boolean
  canForward: boolean
  canReact: boolean
  /** my own reaction to it */
  mine?: ReactionKind
  /** who reacted with what, by name */
  reacted: { name: string; kind: ReactionKind }[]
  onReact: (k: ReactionKind | '') => void
  onAction: (a: MenuAction) => void
  onClose: () => void
}) {
  const rows: { id: MenuAction; label: string; icon: typeof Reply; show: boolean; danger?: boolean }[] = [
    { id: 'reply', label: 'Reply', icon: Reply, show: true },
    { id: 'copy', label: 'Copy text', icon: Copy, show: canCopy },
    { id: 'edit', label: 'Edit', icon: Pencil, show: canEdit },
    { id: 'forward', label: 'Forward', icon: Forward, show: canForward },
    { id: pinned ? 'unpin' : 'pin', label: pinned ? 'Unpin' : 'Pin for everyone', icon: pinned ? PinOff : Pin, show: true },
    { id: 'save', label: 'Save the file', icon: Download, show: canSave },
    { id: 'hide', label: 'Delete for me', icon: EyeOff, show: true },
    { id: 'delete', label: 'Unsend for everyone', icon: Trash2, show: canDelete, danger: true },
  ]
  return (
    <Sheet title={t('Message')} subtitle={preview || undefined} onClose={onClose}>
      {canReact && (
        <div className="chat-react-row" role="group" aria-label={t('React')}>
          {REACTIONS.map((r) => (
            <button key={r.kind} type="button" aria-label={t(r.label)} aria-pressed={mine === r.kind} onClick={() => onReact(mine === r.kind ? '' : r.kind)}>
              <ReactionFace kind={r.kind} size={34} />
            </button>
          ))}
        </div>
      )}
      {reacted.length > 0 && (
        <ul className="mb-2 flex flex-wrap gap-x-4 gap-y-1 px-2 text-sm text-ink-700">
          {reacted.map((r) => (
            <li key={r.name} className="flex items-center gap-1.5"><ReactionFace kind={r.kind} size={18} /> {r.name}</li>
          ))}
        </ul>
      )}
      <ul className="chat-menu">
        {rows
          .filter((r) => r.show)
          .map(({ id, label, icon: Icon, danger }) => (
            <li key={id}>
              <button type="button" className={danger ? 'is-danger' : ''} onClick={() => onAction(id)}>
                <Icon size={19} strokeWidth={1.8} aria-hidden />
                {t(label)}
              </button>
            </li>
          ))}
      </ul>
    </Sheet>
  )
}
