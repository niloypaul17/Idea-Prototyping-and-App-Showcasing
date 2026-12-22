// A code that sorts itself out from random letters, once, when it is shown for the first time (invite code,
// recovery code). Never for normal words: those must be readable at once.
import { useEffect, useState } from 'react'

const MIX = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'

export function Decode({ text }: { text: string }) {
  const [shown, setShown] = useState(text)
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return setShown(text)
    const start = performance.now()
    let frame = 0
    const step = (now: number) => {
      const done = Math.floor(((now - start) / 700) * text.length)
      setShown([...text].map((c, i) => (i < done || !/[0-9A-Z]/.test(c) ? c : MIX[Math.floor(Math.random() * MIX.length)])).join(''))
      if (done < text.length) frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [text])
  return (
    <>
      <span aria-hidden>{shown}</span>
      <span className="sr-only">{text}</span>
    </>
  )
}
