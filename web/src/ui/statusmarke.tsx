import type { Eintrag } from '../daten/modell'
import type { Rechenregeln } from '../kern/notenformat'
import { statusKurz } from '../kern/rechner'

/** Kleine Marke für Einträge ohne normale Note bzw. mit Nachtermin-Note. */
export function StatusMarke({ e, regeln, gross }: { e: Eintrag; regeln: Rechenregeln; gross?: boolean }) {
  const cls = gross ? 'status-marke gross' : 'status-marke'
  switch (e.status) {
    case 'fehlt':
      return <span className={cls + ' entsch'} title="Entschuldigt – Nachtermin offen">entsch.</span>
    case 'nichtGewertet':
      return <span className={cls + ' nf'} title="Nicht feststellbar – zählt nicht">NF</span>
    case 'unentschuldigt':
      return <span className={cls + ' nf6'} title="Unentschuldigt – zählt als schlechteste Note">{statusKurz(e.status, regeln.skala)}</span>
    default:
      return e.nachtermin ? <span className="nt-marke" title="Note aus dem Nachtermin">NT</span> : null
  }
}
