import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import './stil.css'
import { App } from './App'
import { store } from './daten/store'
import { verbindungStarten } from './daten/verbindung'

registerSW({ immediate: true })

// Browser bitten, die Daten nicht automatisch zu löschen (wichtig auf iPhone/iPad).
void navigator.storage?.persist?.()

store.laden().then(() => {
  void verbindungStarten()
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
})
