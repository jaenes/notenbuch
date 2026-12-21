import { EPSILON, type Rechenregeln } from './notenformat'

export interface Stufe {
  /** Wert in der Skala der Lerngruppe (z. B. 1,75 für 2+ oder 11 Punkte). */
  wert: number
  /** Ab diesem Prozentsatz (einschließlich). */
  abProzent: number
}

export type Notenschluessel = Stufe[]

export function sortiert(s: Notenschluessel): Stufe[] {
  return [...s].sort((a, b) => b.abProzent - a.abProzent)
}

/**
 * Rechnet erreichte Punkte in eine Note um.
 * Exakter Vergleich (erreicht·100 ≥ Grenze·Gesamt), damit 42,5 von 50 bei 85 % wirklich 85 % sind.
 */
export function wertAusPunkten(s: Notenschluessel, erreicht: number, gesamt: number): number | undefined {
  if (!(gesamt > 0) || erreicht < 0) return undefined
  const e = Math.min(erreicht, gesamt)
  const liste = sortiert(s)
  for (const stufe of liste) {
    if (e * 100 + EPSILON >= stufe.abProzent * gesamt) return stufe.wert
  }
  return liste[liste.length - 1]?.wert
}

/** Mindestpunktzahl je Stufe (auf halbe Punkte aufgerundet). */
export function mindestpunkte(s: Notenschluessel, gesamt: number, schritt = 0.5) {
  return sortiert(s).map((stufe) => {
    const exakt = (stufe.abProzent * gesamt) / 100
    return { wert: stufe.wert, abPunkte: Math.max(0, Math.ceil(exakt / schritt - EPSILON) * schritt) }
  })
}

export function standardSchluessel(regeln: Rechenregeln, mitTendenzen = true): Notenschluessel {
  if (regeln.skala === 'punkte15') {
    const grenzen = [95, 90, 85, 80, 75, 70, 65, 60, 55, 50, 45, 40, 33, 27, 20, 0]
    return grenzen.map((p, i) => ({ wert: 15 - i, abProzent: p }))
  }
  const ganz: [number, number, number][] = [[1, 85, 100], [2, 70, 85], [3, 55, 70], [4, 40, 55], [5, 20, 40]]
  const stufen: Stufe[] = []
  for (const [note, von, bis] of ganz) {
    if (mitTendenzen) {
      const drittel = (bis - von) / 3
      stufen.push({ wert: note - regeln.tendenz, abProzent: Math.round(von + 2 * drittel) })
      stufen.push({ wert: note, abProzent: Math.round(von + drittel) })
      stufen.push({ wert: note + regeln.tendenz, abProzent: von })
    } else {
      stufen.push({ wert: note, abProzent: von })
    }
  }
  stufen.push({ wert: 6, abProzent: 0 })
  return stufen
}

export function strengerSchluessel(): Notenschluessel {
  return [
    { wert: 1, abProzent: 92 }, { wert: 2, abProzent: 81 }, { wert: 3, abProzent: 67 },
    { wert: 4, abProzent: 50 }, { wert: 5, abProzent: 30 }, { wert: 6, abProzent: 0 },
  ]
}
