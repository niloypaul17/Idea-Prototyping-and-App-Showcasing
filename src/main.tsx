import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import './index.css'
import App from './App'
import { SessionProvider } from './hooks/useSession'
import { startPwa } from './lib/pwa'
import { watchSystemTheme } from './lib/theme'

// index.html shows an "update your browser" message on browsers that cannot draw the styles; keep it.
const modernBrowser = window.CSS?.supports?.('color', 'color-mix(in srgb, red, blue)')

if (modernBrowser)
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <BrowserRouter>
        <SessionProvider>
          <App />
        </SessionProvider>
      </BrowserRouter>
    </StrictMode>,
  )

if (modernBrowser) {
  startPwa()
  watchSystemTheme()
}
