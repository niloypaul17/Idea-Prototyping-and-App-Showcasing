// Go to another page with a view transition, so elements that share a view-transition-name morph
// from the old page into the new one (welcome feature cards <-> sign-in ring icons, see auth.css).
// React Router only does this itself with its "data router"; this app uses <BrowserRouter>, so we
// start the transition here and render the new page inside it (flushSync).
// No view transitions (older browsers): a plain page change. "Reduce motion" does not skip it (owner's
// choice: their computer has it on and the welcome motion is meant to play, welcome.css).
import { flushSync } from 'react-dom'
import type { NavigateFunction } from 'react-router'

export function morphTo(navigate: NavigateFunction, to: string, state?: unknown) {
  const doc = document as Document & { startViewTransition?: (cb: () => void) => unknown }
  if (!doc.startViewTransition) {
    navigate(to, { state })
    return
  }
  doc.startViewTransition(() => flushSync(() => navigate(to, { state })))
}
