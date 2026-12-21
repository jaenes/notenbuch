// Notenskalen, Rechenregeln und Notenformat – 1:1 aus dem Swift-Kern übernommen.

export type Notenskala = 'note1bis6' | 'punkte15'

export const skalaName: Record<Notenskala, string> = {
  note1bis6: 'Noten 1–6',
  punkte15: 'Punkte 0–15',
}

export interface Rechenregeln {
  skala: Notenskala
  /** Abstand einer Tendenz: 0,25 → 2+ = 1,75 und 2- = 2,25 */
  tendenz: number
  /** Ab welchem Nachkommaanteil zur schlechteren ganzen Note gerundet wird (nur 1–6). */
  rundungsgrenze: number
  /** Gewicht leerer Kategorien auf die übrigen verteilen. */
  leereKategorienUmverteilen: boolean
}

export const standardRegeln: Rechenregeln = {
  skala: 'note1bis6',
  tendenz: 0.25,
  rundungsgrenze: 0.5,
  leereKategorienUmverteilen: true,
}

/** Toleranz gegen Gleitkomma-Rauschen (2,4999999 soll als 2,5 gelten). */
export const EPSILON = 1e-9

const deZahl = (stellen: number) =>
  new Intl.NumberFormat('de-DE', { minimumFractionDigits: stellen, maximumFractionDigits: stellen })

export function dezimal(wert: number, stellen = 2): string {
  return deZahl(stellen).format(wert)
}

/** Zahl kompakt: 50 statt 50,00, 40,5 bleibt 40,5. */
export function zahlText(wert: number | undefined | null): string {
  if (wert == null || Number.isNaN(wert)) return ''
  if (Math.abs(wert - Math.round(wert)) < EPSILON) return String(Math.round(wert))
  const eineStelle = Math.abs(wert * 10 - Math.round(wert * 10)) < EPSILON
  return dezimal(wert, eineStelle ? 1 : 2)
}

/** Liest eine Dezimalzahl mit Komma oder Punkt. */
export function leseZahl(text: string): number | undefined {
  const t = text.trim().replace(',', '.')
  if (t === '' || !/^-?\d*(\.\d*)?$/.test(t) || t === '.' || t === '-') return undefined
  const v = Number(t)
  return Number.isFinite(v) ? v : undefined
}

/** Wandelt Eingaben wie "2+", "2-", "2", "2,3", "1-2" bzw. "12" in einen Wert um. */
export function parseNote(text: string, regeln: Rechenregeln): number | undefined {
  const t = text.trim().replace(',', '.')
  if (t === '') return undefined
  if (regeln.skala === 'punkte15') {
    const v = leseZahl(t)
    return v != null && v >= 0 && v <= 15 ? v : undefined
  }
  const zwischen = /^([1-5])-([2-6])$/.exec(t)
  if (zwischen && Number(zwischen[2]) === Number(zwischen[1]) + 1) return Number(zwischen[1]) + 0.5
  const plus = /^([1-6])\+$/.exec(t)
  if (plus) return Number(plus[1]) - regeln.tendenz
  const minus = /^([1-6])-$/.exec(t)
  if (minus) return Number(minus[1]) + regeln.tendenz
  const v = leseZahl(t)
  if (v == null) return undefined
  return v >= 1 - regeln.tendenz - EPSILON && v <= 6 + EPSILON ? v : undefined
}

/** Einzelwert anzeigen: entspricht er einer Tendenznote, als "2+", sonst dezimal. */
export function anzeige(wert: number, regeln: Rechenregeln): string {
  if (regeln.skala === 'punkte15') {
    return Math.abs(wert - Math.round(wert)) < EPSILON ? String(Math.round(wert)) : dezimal(wert)
  }
  const ganz = Math.round(wert)
  if (Math.abs(wert - ganz) < EPSILON) return String(ganz)
  if (Math.abs(wert - (ganz - regeln.tendenz)) < 1e-6) return `${ganz}+`
  if (Math.abs(wert - (ganz + regeln.tendenz)) < 1e-6) return `${ganz}-`
  const unten = Math.floor(wert)
  if (Math.abs(wert - (unten + 0.5)) < EPSILON) return `${unten}-${unten + 1}`
  return dezimal(wert)
}

/** Werte für die Schnelleingabe-Knöpfe. */
export function schnellwerte(regeln: Rechenregeln): number[] {
  if (regeln.skala === 'punkte15') return Array.from({ length: 16 }, (_, i) => 15 - i)
  const werte: number[] = []
  for (let g = 1; g <= 5; g++) werte.push(g - regeln.tendenz, g, g + regeln.tendenz)
  werte.push(6)
  return werte
}

/** 1 = sehr gut … 0 = schwach – für Farben, unabhängig von der Skala. */
export function guete(wert: number, skala: Notenskala): number {
  return skala === 'note1bis6' ? (6 - wert) / 5 : wert / 15
}
