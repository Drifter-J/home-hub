import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { ErrorGuard } from './shared/ErrorGuard'

/* The insecure address also answers on the host, so move straight to the secure one. Home Wi-Fi addresses are left alone. */
const isHome = /^(localhost$|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(location.hostname)
if (location.protocol === 'http:' && !isHome) location.replace(location.href.replace(/^http:/, 'https:'))

const root = document.getElementById('root')
if (!root) throw new Error('index.html has no #root element')

createRoot(root).render(
  <StrictMode>
    <ErrorGuard>
      <App />
    </ErrorGuard>
  </StrictMode>,
)
