import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import './index.css'
import App from './App'
import { ErrorBoundary } from './components/ErrorBoundary'
import { SessionProvider } from './hooks/useSession'
import { savedLang, setLang } from './lib/i18n'
import { startPwa } from './lib/pwa'
import { feelPresses } from './lib/press'
import { startKeys } from './lib/keys'
import { watchSystemTheme } from './lib/theme'

// index.html shows an "update your browser" message on browsers that cannot draw the styles; keep it.
const modernBrowser = window.CSS?.supports?.('color', 'color-mix(in srgb, red, blue)')

function start() {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <ErrorBoundary>
        <BrowserRouter>
          <SessionProvider>
            <App />
          </SessionProvider>
        </BrowserRouter>
      </ErrorBoundary>
    </StrictMode>,
  )
}

// the language first, so a Bangla reader never sees the page in English (if the list can't load, English it is)
if (modernBrowser) void setLang(savedLang(), false).catch(() => {}).then(start)

if (modernBrowser) {
  startPwa()
  feelPresses()
  startKeys()
  watchSystemTheme()
}
