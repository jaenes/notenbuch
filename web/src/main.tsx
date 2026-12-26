import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { updateStarten } from './ui/update'
import { uebernahmeAusAdresse } from './ui/uebernahme'
import { installationVorbereiten } from './ui/installieren'
import { designStarten } from './ui/design'
import './stil.css'
import { App } from './App'
import { store } from './daten/store'
import { authLinkAusAdresse, verbindungStarten } from './daten/verbindung'

designStarten()
authLinkAusAdresse()
uebernahmeAusAdresse()
updateStarten()
installationVorbereiten()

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
