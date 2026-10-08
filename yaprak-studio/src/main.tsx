import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { Direction } from 'radix-ui'
import App from './App.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {/* Radix controls (toggle groups, tabs, selects, sliders) default to left-to-right unless told otherwise */}
    <Direction.Provider dir="rtl">
      <App />
    </Direction.Provider>
  </StrictMode>,
)
