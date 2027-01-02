// Hinweis zu Verschlüsselung, Verantwortung und Haftung: einmal je Gerät bestätigen, später in den App-Einstellungen nachlesbar.

import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Blatt, Zeile, useBlatt } from './basis'

const SCHLUESSEL = 'hinweis.gelesen'
/** Erhöhen, wenn sich der Inhalt so ändert, dass ihn alle noch einmal lesen sollen */
const FASSUNG = '1'

const gelesen = () => { try { return localStorage.getItem(SCHLUESSEL) === FASSUNG } catch { return false } }

function HinweisText() {
  return (
    <div className="erst-text">
      <section><h3>🔒 Verschlüsselung</h3>
        <p>Deine Daten bleiben auf diesem Gerät, solange du kein Konto für den Sync anlegst. Mit Sync gehen sie über einen Server von Supabase in Deutschland. Beim Synchronisieren und in Sicherungsdateien sind deine Daten verschlüsselt, mit einem Passwort, das nur du kennst. Auf dem Gerät selbst und in PDFs sind sie nicht extra verschlüsselt. Schütze dein Gerät deshalb mit einer Sperre.</p></section>
      <section><h3>👤 Deine Verantwortung</h3>
        <p>Als Lehrkraft bist du selbst dafür verantwortlich, ob und wie du Schülerdaten digital verarbeitest. Informiere dich vorher, welche Regeln für dich gelten, zum Beispiel bei deiner Schulleitung oder den Datenschutzbeauftragten deiner Schule.</p></section>
      <section><h3>🎁 Kostenlos und freiwillig</h3>
        <p>Notenbuch ist ein kostenloses und freiwilliges Angebot. Es wird keine Haftung übernommen, soweit das gesetzlich zulässig ist, zum Beispiel für falsche Berechnungen oder verlorene Daten. Prüfe deine Noten und sichere deine Daten regelmäßig.</p></section>
    </div>
  )
}

export function ErsterHinweis() {
  const [offen, setOffen] = useState(() => !gelesen())
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => { if (offen && !dialog.current?.open) dialog.current?.showModal() }, [offen])
  if (!offen) return null
  return createPortal(
    <dialog ref={dialog} className="erst" aria-labelledby="erst-titel" onCancel={(e) => e.preventDefault()} onClose={() => dialog.current?.showModal()}>
      <h2 id="erst-titel" tabIndex={-1} autoFocus>Bevor du loslegst</h2>
      <HinweisText />
      <button className="knopf primaer" onClick={() => {
        try { localStorage.setItem(SCHLUESSEL, FASSUNG) } catch { /* privat */ }
        setOffen(false)
      }}>Gelesen und verstanden</button>
    </dialog>,
    document.body,
  )
}

export function HinweisZeile() {
  const { oeffnen } = useBlatt()
  return <Zeile label="Datenschutz und Haftung" onClick={() => oeffnen(<Blatt titel="Datenschutz und Haftung"><HinweisText /></Blatt>)}><span className="klein">›</span></Zeile>
}
