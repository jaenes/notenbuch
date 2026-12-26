// Notenbuch als App mit eigenem Icon (Dock, Launchpad, Home-Bildschirm)

import { WerkzeugBild } from './symbol'
import { useSyncExternalStore } from 'react'
import { Blatt, Gruppe, useBlatt, zeigeHinweis } from './basis'

interface InstallEreignis extends Event { prompt: () => Promise<unknown>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> }
let ereignis: InstallEreignis | null = null
const hoerer = new Set<() => void>()
const setze = (e: InstallEreignis | null) => { ereignis = e; hoerer.forEach((h) => h()) }

/** Früh aufrufen: Chrome und Edge melden sich nur einmal, wenn die App installierbar ist. */
export function installationVorbereiten() {
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); setze(e as InstallEreignis) })
  window.addEventListener('appinstalled', () => { setze(null); zeigeHinweis('Notenbuch ist jetzt als App installiert') })
}

const laeuftAlsApp = () => window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true

export function InstallierenKnopf() {
  const { oeffnen } = useBlatt()
  const e = useSyncExternalStore((h) => { hoerer.add(h); return () => { hoerer.delete(h) } }, () => ereignis)
  if (laeuftAlsApp()) return null
  const klick = async () => {
    if (!e) { oeffnen(<InstallHilfe />); return }
    await e.prompt()
    await e.userChoice
    setze(null) // das Ereignis lässt sich nur einmal verwenden
  }
  return <button className="sl-eintrag" onClick={klick}><WerkzeugBild art="laden" /> Als App installieren</button>
}

function InstallHilfe() {
  return (
    <Blatt titel="Als App installieren">
      <Gruppe unter="Die App aus Safari hat einen eigenen Speicher: Dort einmal anmelden und das Notenbuch-Passwort eingeben, dann kommen die Daten über den Sync.">
        <div className="zeile"><span><strong>Mac, Chrome oder Edge</strong><br />Menü ⋮ → „Streamen, speichern und teilen“ → „Seite als App installieren“. Steht dort „In Notenbuch öffnen“, ist die App schon da.</span></div>
        <div className="zeile"><span><strong>Mac, Safari</strong><br />Ablage → „Zum Dock hinzufügen“</span></div>
        <div className="zeile"><span><strong>iPad und iPhone</strong><br />Teilen → „Zum Home-Bildschirm“</span></div>
      </Gruppe>
    </Blatt>
  )
}
