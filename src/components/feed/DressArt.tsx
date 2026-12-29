// The stickers, words and drawing on a photo or video of a post. They are kept beside the file, so they can be changed later.
import type { CSSProperties } from 'react'
import type { Dress } from '../../lib/extras'
import { placeOf } from './StoryLive'
import { OverlayArt } from './StoryStage'
import { PenArt } from './StoryTools'

/** `ratio`: width by height of the whole picture; `cover`: its edges are cut here, so the things are cut with them */
export function DressArt({ dress, ratio, cover }: { dress?: Dress; ratio?: number; cover?: boolean }) {
  if (!dress?.overlays?.length || !ratio) return null
  return (
    <span className="dress-room">
      <span className={`dress-box ${cover ? 'is-cover' : ''}`} style={{ '--r': ratio } as CSSProperties}>
        {dress.overlays.map((o, i) => (o.t === 'pen' ? <PenArt key={i} lines={o.p ?? []} /> : <span key={i} className="st-placed" style={placeOf(o)}><OverlayArt o={o} /></span>))}
      </span>
    </span>
  )
}
