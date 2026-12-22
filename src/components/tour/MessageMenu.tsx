// Hold a message (or right-click it on a computer) to get this menu: Reply, Copy, Pin or Unpin,
// Save the file, Delete. Anyone in the tour can reply, copy and pin; deleting is for the author,
// the admin and moderators (the database checks it again).
import { Copy, Download, Pin, PinOff, Reply, Trash2 } from 'lucide-react'
import { Sheet } from '../Sheet'
import { t } from '../../lib/i18n'

export type MenuAction = 'reply' | 'copy' | 'pin' | 'unpin' | 'save' | 'delete'

export function MessageMenu({
  preview,
  pinned,
  canCopy,
  canSave,
  canDelete,
  onAction,
  onClose,
}: {
  preview: string
  pinned: boolean
  canCopy: boolean
  canSave: boolean
  canDelete: boolean
  onAction: (a: MenuAction) => void
  onClose: () => void
}) {
  const rows: { id: MenuAction; label: string; icon: typeof Reply; show: boolean; danger?: boolean }[] = [
    { id: 'reply', label: 'Reply', icon: Reply, show: true },
    { id: 'copy', label: 'Copy text', icon: Copy, show: canCopy },
    { id: pinned ? 'unpin' : 'pin', label: pinned ? 'Unpin' : 'Pin for everyone', icon: pinned ? PinOff : Pin, show: true },
    { id: 'save', label: 'Save the file', icon: Download, show: canSave },
    { id: 'delete', label: 'Delete for everyone', icon: Trash2, show: canDelete, danger: true },
  ]
  return (
    <Sheet title={t('Message')} subtitle={preview || undefined} onClose={onClose}>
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
