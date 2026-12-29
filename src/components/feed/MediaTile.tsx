// One chosen photo or video while a post is written or changed: a tap opens the editor, the cross takes it out.
import type { ReactNode } from 'react'
import { Clapperboard, Pencil, X } from 'lucide-react'
import { filterCss } from '../../lib/extras'
import { num, t } from '../../lib/i18n'
import type { Shown } from './MediaLook'

export function MediaTile({ media: m, n, filter, marked, onEdit, onRemove, children }: { media: Shown; n: number; filter?: string; marked?: boolean; onEdit?: () => void; onRemove: () => void; children?: ReactNode }) {
  const still = m.kind === 'photo' ? m.url : m.small
  const dressed = Boolean(m.dress?.filter || m.dress?.overlays?.length)
  return (
    <li className={`relative aspect-square overflow-hidden rounded-xl bg-ink-100 ${marked ? 'ring-2 ring-accent-strong' : ''}`}>
      <button type="button" disabled={!onEdit || !m.url} onClick={onEdit} aria-label={m.kind === 'video' ? t('Edit video {n}', { n: num(n) }) : t('Edit photo {n}', { n: num(n) })} className="block size-full">
        {still ? <img src={still} alt="" className="size-full object-cover" style={{ filter: filterCss(m.dress?.filter) ?? filter }} /> : <span className="grid size-full place-items-center text-ink-700"><Clapperboard size={26} aria-label={t('Video')} /></span>}
        {onEdit && <span className={`absolute right-1 bottom-1 grid size-7 place-items-center rounded-full ${dressed ? 'bg-accent text-on-accent' : 'bg-ink-950/70 text-paper'}`}><Pencil size={14} aria-hidden /></span>}
      </button>
      <button type="button" aria-label={t('Remove this file')} onClick={onRemove} className="absolute top-0 right-0 grid size-11 place-items-start justify-end p-1 text-paper">
        <span className="grid size-6 place-items-center rounded-full bg-ink-950/70"><X size={14} aria-hidden /></span>
      </button>
      {children}
    </li>
  )
}
