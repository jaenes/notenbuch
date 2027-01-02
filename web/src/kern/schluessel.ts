import { EPSILON, type Rechenregeln } from './notenformat'

export interface Stufe {
  /** Wert in der Skala der Lerngruppe (z. B. 1,75 für 2+ oder 11 Punkte). */
  wert: number
  /** Ab diesem Prozentsatz (einschließlich). */
  abProzent: number
  /** Von Hand gesetzte Punktgrenze (nur im Schlüssel einer einzelnen Leistung) – hat Vorrang vor dem Prozentsatz. */
  abPunkte?: number
}

/**
 * Wie aus dem Prozentsatz die Punktgrenze wird:
 * exakt – keine Rundung (42,5 von 50 = genau 85 %)
 * halb  – auf den nächsten halben Punkt (bei Gleichstand die niedrigere Grenze, zugunsten der Schüler)
 * halbAuf – auf den nächsten halben Punkt, bei Gleichstand die höhere Grenze (kaufmännisch)
 * ganz  – auf den nächsten ganzen Punkt (ebenso)
 */
export type Rundung = 'exakt' | 'halb' | 'halbAuf' | 'ganz'

export const RUNDUNG_NAME: Record<Rundung, string> = {
  exakt: 'exakt (keine Rundung)',
  halb: 'auf halbe Punkte',
  halbAuf: 'auf halbe Punkte, genau in der Mitte aufgerundet',
  ganz: 'auf ganze Punkte',
}

/** Rechnerische Grenze in Punkten (ohne Rundung). */
export const rechnerischeGrenze = (stufe: Stufe, gesamt: number) => (stufe.abProzent * gesamt) / 100

/** Punktgrenze, ab der die Stufe gilt. */
export function grenzePunkte(stufe: Stufe, gesamt: number, rundung: Rundung = 'exakt'): number {
  if (stufe.abPunkte != null) return stufe.abPunkte
  const exakt = rechnerischeGrenze(stufe, gesamt)
  if (rundung === 'exakt') return exakt
  if (rundung === 'halbAuf') return Math.floor(exakt / 0.5 + 0.5 + EPSILON) * 0.5
  const schritt = rundung === 'halb' ? 0.5 : 1
  return Math.max(0, Math.ceil(exakt / schritt - 0.5 - EPSILON) * schritt)
}

export type Notenschluessel = Stufe[]

export function sortiert(s: Notenschluessel): Stufe[] {
  return [...s].sort((a, b) => b.abProzent - a.abProzent)
}

/**
 * Rechnet erreichte Punkte in eine Note um.
 * Exakter Vergleich (erreicht·100 ≥ Grenze·Gesamt), damit 42,5 von 50 bei 85 % wirklich 85 % sind.
 */
export function wertAusPunkten(s: Notenschluessel, erreicht: number, gesamt: number, rundung: Rundung = 'exakt'): number | undefined {
  if (!(gesamt > 0) || erreicht < 0) return undefined
  const e = Math.min(erreicht, gesamt)
  const liste = sortiert(s)
  for (const stufe of liste) {
    const erreichtStufe = stufe.abPunkte == null && rundung === 'exakt'
      ? e * 100 + EPSILON >= stufe.abProzent * gesamt
      : e + EPSILON >= grenzePunkte(stufe, gesamt, rundung)
    if (erreichtStufe) return stufe.wert
  }
  return liste[liste.length - 1]?.wert
}

/**
 * Mindestpunktzahl je Stufe. Bei „exakt“ wird für die Anzeige auf halbe Punkte aufgerundet
 * (das ist die kleinste halbe Punktzahl, die die Stufe erreicht).
 */
export function mindestpunkte(s: Notenschluessel, gesamt: number, rundung: Rundung = 'exakt') {
  return sortiert(s).map((stufe) => {
    const rechnerisch = rechnerischeGrenze(stufe, gesamt)
    const ab = stufe.abPunkte ?? (rundung === 'exakt' ? Math.max(0, Math.ceil(rechnerisch / 0.5 - EPSILON) * 0.5) : grenzePunkte(stufe, gesamt, rundung))
    return { wert: stufe.wert, abPunkte: ab, rechnerisch, vonHand: stufe.abPunkte != null }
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
