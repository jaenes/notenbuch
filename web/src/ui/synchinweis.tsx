// Was beim Synchronisieren passiert: Daten verlassen das Gerät, wohin sie gehen und wie sie verschlüsselt sind.

import type { ReactNode } from 'react'

const SCHRITTE: [string, ReactNode][] = [
  ['Schlüssel erzeugen', 'Aus deinem Notenbuch-Passwort berechnet dein Gerät einen Schlüssel. Das Passwort und der Schlüssel werden nie an den Server geschickt.'],
  ['Verschlüsseln', 'Jeder Eintrag, also Namen, Noten und Kommentare, wird auf deinem Gerät mit diesem Schlüssel unlesbar gemacht.'],
  ['Übertragen und speichern', 'Erst danach gehen die Daten über eine gesicherte Verbindung (HTTPS) zum Server. Dort liegt nur der unlesbare Text.'],
  ['Entschlüsseln', 'Dein zweites Gerät holt die Daten ab. Lesbar werden sie dort erst, wenn du dasselbe Notenbuch-Passwort eingibst.'],
]

export function VerschluesselungErklaert({ offen }: { offen?: boolean }) {
  return (
    <details className="sync-erklaert" open={offen}>
      <summary>So läuft die Verschlüsselung</summary>
      <ol>{SCHRITTE.map(([t, x]) => <li key={t}><strong>{t}:</strong> {x}</li>)}</ol>
      <p><strong>Was der Server sehen kann:</strong> deine E-Mail-Adresse, technische Verbindungsdaten wie die IP-Adresse, wie viele Einträge du hast und wann sie geändert wurden. Dein Konto-Passwort dient nur zum Anmelden, es entschlüsselt nichts.</p>
      <p><strong>Was das für dich heißt:</strong> Ohne dein Notenbuch-Passwort kann niemand die Daten auf dem Server lesen, auch nicht Supabase oder der Betreiber der App. Der Schutz ist aber nur so gut wie dieses Passwort: Nimm ein langes, das du sonst nirgends benutzt. Vergisst du es, kann es niemand zurücksetzen. Ändern kannst du es nur auf einem Gerät, das schon entsperrt ist.</p>
      <p className="sehrklein">Technisch: AES-256-GCM, Schlüssel aus dem Passwort mit PBKDF2 (SHA-256, 310.000 Runden) und zufälligem Salz.</p>
    </details>
  )
}

/** Steht über der Anmeldung, bevor etwas übertragen wird */
export function SyncHinweis() {
  return (
    <section className="sync-hinweis" aria-labelledby="sync-hinweis-titel">
      <h3 id="sync-hinweis-titel">Mit Sync verlassen deine Daten dieses Gerät</h3>
      <p>Damit deine Geräte denselben Stand haben, werden alle Daten über einen Server übertragen und dort gespeichert, auch Namen und Noten deiner Schüler. Der Server wird von Supabase betrieben und steht in Deutschland (Frankfurt am Main). Die Firma Supabase hat ihren Sitz in Singapur.</p>
      <p>Die Daten werden vorher auf deinem Gerät verschlüsselt. Kläre trotzdem mit deiner Schulleitung oder den Datenschutzbeauftragten, ob du das nutzen darfst.</p>
      <p>Ohne Sync bleibt alles auf diesem Gerät. Dann brauchst du kein Konto, solltest aber regelmäßig eine Sicherung herunterladen.</p>
      <VerschluesselungErklaert />
    </section>
  )
}
