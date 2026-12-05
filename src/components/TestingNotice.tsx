// "Haatmilao is in testing": a popup on the welcome and sign-in pages (owner, 4 Dec).
// Says registration is closed, that this is a student prototype, and links to Terms and Privacy.
// Same glass sheet and motion as the rest of the app (Sheet). Shown once per visit to each page.
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { FlaskConical } from 'lucide-react'
import { Sheet } from './Sheet'
import { Button } from './ui'
import { TESTING, markNoticeSeen, noticeSeen } from '../lib/testing'

// page: which page shows it (welcome / signin); delay: wait for that page's entrance animation first
export function TestingNotice({ page, delay = 500 }: { page: string; delay?: number }) {
  const [open, setOpen] = useState(false)
  const [done, setDone] = useState(false)

  useEffect(() => {
    if (!TESTING || noticeSeen(page)) return
    const t = window.setTimeout(() => setOpen(true), delay)
    return () => window.clearTimeout(t)
  }, [page, delay])

  if (!open) return null
  return (
    <Sheet
      title="Haatmilao is in testing"
      subtitle="A student prototype for JARVIS 5.0 and ICRPSET 2026"
      dismiss={done}
      onClose={() => {
        markNoticeSeen(page)
        setOpen(false)
        setDone(false)
      }}
    >
      <div className="space-y-4">
        <div className="flex gap-3 rounded-[16px] bg-accent-tint p-3 text-accent-strong">
          <FlaskConical size={20} strokeWidth={1.6} className="mt-0.5 shrink-0" />
          <p className="text-[15px] leading-6">
            New accounts are closed for now, so you can't register. If the team gave you a demo
            account, sign in with it.
          </p>
        </div>
        <ul className="space-y-1.5 text-sm leading-5 text-ink-700">
          <li>This is a test version, not a public service. Things may change or break.</li>
          <li>Time credits are not money: they can't be bought, sold or cashed.</li>
          <li>The people and requests you see are demo data made up for the test.</li>
        </ul>
        <Button className="w-full" onClick={() => setDone(true)}>
          I understand
        </Button>
        <p className="text-center text-xs text-ink-500">
          Read the{' '}
          <Link to="/terms" className="font-medium text-accent-strong hover:underline">
            Terms
          </Link>{' '}
          and{' '}
          <Link to="/privacy" className="font-medium text-accent-strong hover:underline">
            Privacy
          </Link>
        </p>
      </div>
    </Sheet>
  )
}
