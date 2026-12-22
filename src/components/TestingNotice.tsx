// "Haatmilao is in testing": a popup on the welcome and sign-in pages (owner, 15 Dec). Says new accounts are
// closed, that the app will be released soon, and links to Terms and Privacy. Same glass sheet as the rest
// of the app (Sheet). Shown once per visit to each page.
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { FlaskConical } from 'lucide-react'
import { Sheet } from './Sheet'
import { Button } from './ui'
import { TESTING, markNoticeSeen, noticeSeen } from '../lib/testing'
import { t as tr } from '../lib/i18n'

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
      title={tr('Haatmilao is in testing')}
      subtitle={tr('We will publish it soon')}
      dismiss={done}
      onClose={() => {
        markNoticeSeen(page)
        setOpen(false)
        setDone(false)
      }}
    >
      <div className="space-y-4">
        <div className="flex gap-3 rounded-[16px] bg-accent-tint p-3 text-accent-strong">
          <FlaskConical size={20} strokeWidth={1.6} className="mt-0.5 shrink-0" aria-hidden />
          <p className="text-[15px] leading-6">
            {tr('This app is being tested and will be released soon. New accounts are closed for now, so you can\'t register yet. If you already have an account, sign in as usual.')}
          </p>
        </div>
        <ul className="space-y-1.5 text-sm leading-5 text-ink-700">
          <li>{tr('This is a test version, not a public service yet. Things may change or break.')}</li>
          <li>{tr('Shabash points are not money: they can\'t be bought, sold or cashed.')}</li>
          <li>{tr('Some people and requests you see may be demo data made up for the test.')}</li>
        </ul>
        <Button className="w-full" onClick={() => setDone(true)}>
          {tr('I understand')}
        </Button>
        <p className="text-center text-xs text-ink-700">
          {tr('Read the')}{' '}
          <Link to="/terms" className="font-medium text-accent-strong hover:underline">
            {tr('Terms')}
          </Link>{' '}
          {tr('and')}{' '}
          <Link to="/privacy" className="font-medium text-accent-strong hover:underline">
            {tr('Privacy')}
          </Link>
        </p>
      </div>
    </Sheet>
  )
}
