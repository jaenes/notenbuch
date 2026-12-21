// Notenspiegel: wie viele Noten je Stufe, Anteile und Durchschnitt.

import { EPSILON, type Notenskala } from './notenformat'

export interface Stufe {
  /** Anzeige, z. B. „2“ oder „11“ */
  label: string
  /** Wortlaut, z. B. „gut“ */
  wort: string
  anzahl: number
  /** 0–100 */
  anteil: number
  /** mangelhaft/ungenügend bzw. unter 5 Punkten */
  schwach: boolean
}

export interface Spiegel {
  stufen: Stufe[]
  anzahl: number
  /** Durchschnitt der genauen Werte (mit Tendenzen) */
  schnitt?: number
  /** Durchschnitt der ganzen Noten (wie auf dem klassischen Notenspiegel) – nur 1–6 */
  schnittGanz?: number
  schwach: number
  schwachAnteil: number
}

const WORTE = ['sehr gut', 'gut', 'befriedigend', 'ausreichend', 'mangelhaft', 'ungenügend']

/** Ganze Note für den Spiegel: 2- (2,25) → 2, 3+ (2,75) → 3, 2,5 → 3. */
export function ganzeNote(w: number): number {
  return Math.min(6, Math.max(1, Math.floor(w + 0.5 + EPSILON)))
}

/** Notenpunkte → Notenstufe 1–6 (15–13 → 1, …, 0 → 6). */
const punkteZuNote = (p: number) => (p <= 0 ? 6 : 6 - Math.ceil(p / 3))

export function notenspiegel(werte: number[], skala: Notenskala): Spiegel {
  const n = werte.length
  const anteil = (a: number) => (n ? (a / n) * 100 : 0)
  let stufen: Stufe[]
  if (skala === 'note1bis6') {
    const ganz = werte.map(ganzeNote)
    stufen = [1, 2, 3, 4, 5, 6].map((g) => {
      const a = ganz.filter((x) => x === g).length
      return { label: String(g), wort: WORTE[g - 1], anzahl: a, anteil: anteil(a), schwach: g >= 5 }
    })
    const schwach = ganz.filter((g) => g >= 5).length
    return {
      stufen, anzahl: n,
      schnitt: n ? werte.reduce((s, x) => s + x, 0) / n : undefined,
      schnittGanz: n ? ganz.reduce((s, x) => s + x, 0) / n : undefined,
      schwach, schwachAnteil: anteil(schwach),
    }
  }
  const ganz = werte.map((w) => Math.min(15, Math.max(0, Math.floor(w + 0.5 + EPSILON))))
  stufen = Array.from({ length: 16 }, (_, i) => 15 - i).map((p) => {
    const a = ganz.filter((x) => x === p).length
    return { label: String(p), wort: WORTE[punkteZuNote(p) - 1], anzahl: a, anteil: anteil(a), schwach: p < 5 }
  })
  const schwach = ganz.filter((p) => p < 5).length
  return {
    stufen, anzahl: n,
    schnitt: n ? werte.reduce((s, x) => s + x, 0) / n : undefined,
    schwach, schwachAnteil: anteil(schwach),
  }
}
