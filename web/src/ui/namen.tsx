import { useSyncExternalStore } from 'react'
import type { NamensOrdnung } from '../kern/namen'
import { Segment } from './basis'

const SCHLUESSEL = 'namensOrdnung'
const hoerer = new Set<() => void>()
let ordnung: NamensOrdnung = 'nachname'
try { if (localStorage.getItem(SCHLUESSEL) === 'vorname') ordnung = 'vorname' } catch { /* privat */ }

export function setzeOrdnung(o: NamensOrdnung) {
  ordnung = o
  try { localStorage.setItem(SCHLUESSEL, o) } catch { /* privat */ }
  hoerer.forEach((f) => f())
}

/** Reihenfolge aller Schülerlisten – auf diesem Gerät gemerkt. */
export const useOrdnung = (): NamensOrdnung =>
  useSyncExternalStore((f) => { hoerer.add(f); return () => { hoerer.delete(f) } }, () => ordnung)

export function NamenLeiste({ suche, setze }: { suche: string; setze: (t: string) => void }) {
  const o = useOrdnung()
  return (
    <div className="namen-leiste">
      <span className="namen-suche">
        <input className="feld" type="text" value={suche} placeholder="Name filtern" aria-label="Schüler nach Namen filtern"
          autoComplete="off" autoCorrect="off" spellCheck={false} onChange={(e) => setze(e.target.value)}
          onKeyDown={(e) => e.key === 'Escape' && setze('')} />
        {suche && <button onClick={() => setze('')} aria-label="Filter löschen">✕</button>}
      </span>
      <span className="klein namen-nach">Sortieren</span>
      <Segment wert={o} setze={setzeOrdnung} werte={[['vorname', 'Vorname'], ['nachname', 'Nachname']]} />
    </div>
  )
}
