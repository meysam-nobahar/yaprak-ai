import './lib/legacyShims'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { Direction } from 'radix-ui'
import App from './App.tsx'
import { initPwa } from './lib/pwa'

initPwa()

// After a new release, a phone that still has the old page asks for code files that no longer exist. Reload once to
// pick up the new page (guarded, so a real outage does not turn into a reload loop).
window.addEventListener('vite:preloadError', (event) => {
  if (!navigator.onLine) return
  try {
    const last = Number(sessionStorage.getItem('yaprak-reloaded-at'))
    if (last && Date.now() - last < 30_000) return
    sessionStorage.setItem('yaprak-reloaded-at', String(Date.now()))
  } catch { return }
  event.preventDefault()
  window.location.reload()
})

// the app decides where a page starts; the browser must not bring back an old scroll position over a fixed room photo
if ('scrollRestoration' in history) history.scrollRestoration = 'manual'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {/* Radix controls (toggle groups, tabs, selects, sliders) default to left-to-right unless told otherwise */}
    <Direction.Provider dir="rtl">
      <App />
    </Direction.Provider>
  </StrictMode>,
)
