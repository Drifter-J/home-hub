import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { isHomeAddress } from './shared/homeAddress'
import { ErrorGuard } from './shared/ErrorGuard'

/* The insecure address also answers on the host, so move straight to the secure one. */
if (location.protocol === 'http:' && !isHomeAddress(location.hostname))
  location.replace(location.href.replace(/^http:/, 'https:'))

const root = document.getElementById('root')
if (!root) throw new Error('index.html has no #root element')

createRoot(root).render(
  <StrictMode>
    <ErrorGuard>
      <App />
    </ErrorGuard>
  </StrictMode>,
)
