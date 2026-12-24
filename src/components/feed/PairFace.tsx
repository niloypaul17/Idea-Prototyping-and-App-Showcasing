// The author and the first person tagged, side by side: when they come into view the two pictures move together, and
// people who really shook hands in the app get the clasped hands between them.
import { Handshake } from 'lucide-react'
import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { Link } from 'react-router'
import type { Tagged } from '../../lib/extras'
import { num, t } from '../../lib/i18n'
import { Avatar } from '../ui'
import './looks.css'

type Who = { name: string; photo?: string | null }
export function PairFace({ author, tagged = [], size }: { author: Who; tagged?: Tagged[]; size: number }) {
  const box = useRef<HTMLSpanElement>(null)
  const [met, setMet] = useState(false)
  const other = tagged[0]
  useEffect(() => {
    if (!box.current) return
    const see = new IntersectionObserver(([e]) => setMet(e.isIntersecting), { threshold: 1 })
    see.observe(box.current)
    return () => see.disconnect()
  }, [other?.id])
  if (!other) return <Avatar name={author.name} photo={author.photo} size={size} />
  return (
    <span ref={box} className={`pair ${met ? 'is-met' : ''}`} style={{ '--size': `${size}px` } as CSSProperties}>
      <span className="pair-a inline-flex"><Avatar name={author.name} photo={author.photo} size={size} /></span>
      <span className="pair-b"><Avatar name={other.name} photo={other.avatar} size={size} /></span>
      {other.shook && <span className="pair-hand"><Handshake size={size * 0.3} strokeWidth={2.2} aria-hidden /></span>}
    </span>
  )
}

/** "Mitu with Rafi +2" */
export function PairNames({ author, tagged = [], link = true }: { author: string; tagged?: Tagged[]; link?: boolean }) {
  const other = tagged[0]
  return (
    <>
      {author}
      {other && (
        <>
          <span className="font-normal opacity-80"> {t('with')} </span>
          {link ? <Link to={`/u/${other.id}`}>{other.name}</Link> : other.name}
          {tagged.length > 1 && <span className="font-normal opacity-80"> +{num(tagged.length - 1)}</span>}
        </>
      )}
    </>
  )
}
