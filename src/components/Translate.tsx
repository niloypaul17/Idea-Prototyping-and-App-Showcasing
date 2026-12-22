// "Translate" under a chat line from the other person (English <-> Bangla). It starts only when you tap it,
// sends just that one line, and shows the result right under it.
import { useState } from 'react'
import { aiTask } from '../lib/aiTask'
import { t as tr } from '../lib/i18n'

const hasBangla = (t: string) => /[ঀ-৿]/.test(t)

export function Translate({ text }: { text: string }) {
  const [out, setOut] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  if (text.length < 3 || text.length > 400) return null

  async function go() {
    setBusy(true)
    setError('')
    const r = await aiTask<{ text: string }>('translate', { text, to: hasBangla(text) ? 'en' : 'bn' })
    setBusy(false)
    if (r.ok) setOut(r.data.text)
    else setError(r.message)
  }

  if (out) return <span className="mt-1 block border-t border-ink-900/10 pt-1 text-[13px] opacity-90">{out}</span>
  return (
    <>
      <button type="button" onClick={() => void go()} disabled={busy} className="mt-1 block text-[12px] underline opacity-70">
        {busy ? tr('Translating…') : tr('Translate')}
      </button>
      {error && <span className="block text-[12px] opacity-70">{error}</span>}
    </>
  )
}
