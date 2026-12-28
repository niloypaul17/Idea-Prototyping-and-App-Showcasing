// A friendly screen instead of a blank page when part of the app crashes.
// React only lets a class component catch errors from the screens below it.
// One special case: right after a new version is published, an old tab may ask for a code file
// that no longer exists ("Failed to fetch dynamically imported module"). Reloading once fixes it,
// so that error reloads the page by itself (at most once a minute, so it can never loop).
import { Component, type ReactNode } from 'react'
import { RefreshCw, Home } from 'lucide-react'
import { t } from '../lib/i18n'
import { LoadFailed } from './ui'

const RELOAD_KEY = 'hm-reloaded-for-update'

function isOldVersionError(error: unknown) {
  const text = String((error as Error)?.message ?? error)
  return /dynamically imported module|Importing a module script failed|Loading chunk|error loading dynamically/i.test(text)
}

/** With `part` (a page's address, a post's id) only this part shows the problem, and it is fresh again when `part` changes. */
export class ErrorBoundary extends Component<{ children: ReactNode; part?: string }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidUpdate(before: { part?: string }) {
    if (this.state.failed && before.part !== this.props.part) this.setState({ failed: false })
  }

  componentDidCatch(error: unknown) {
    console.error('Haatmilao screen error:', error)
    if (isOldVersionError(error)) {
      const last = Number(sessionStorage.getItem(RELOAD_KEY) ?? 0)
      if (Date.now() - last > 60_000) {
        sessionStorage.setItem(RELOAD_KEY, String(Date.now()))
        location.reload()
      }
    }
  }

  render() {
    if (!this.state.failed) return this.props.children
    if (this.props.part) return <div className="p-4"><LoadFailed error="This part could not be shown. The rest still works." again={() => this.setState({ failed: false })} /></div>
    return (
      <main className="mx-auto flex min-h-dvh w-full max-w-[520px] flex-col items-center justify-center px-6 text-center">
        <h1 className="text-[24px] font-semibold leading-8 tracking-tight text-ink-950">{t('Something went wrong on this screen')}</h1>
        <p className="mt-2 max-w-[34ch] text-base leading-6 text-ink-700">
          {t('Your account and data are safe. Reload to try again, or go back to Home.')}
        </p>
        <div className="mt-6 flex gap-3">
          <button type="button" className="btn-primary h-12 rounded-[12px] px-5" onClick={() => location.reload()}>
            <RefreshCw size={18} strokeWidth={1.8} /> {t('Reload')}
          </button>
          <a href="/" className="btn-glass h-12 rounded-[12px] px-5">
            <Home size={18} strokeWidth={1.8} /> {t('Home')}
          </a>
        </div>
      </main>
    )
  }
}
