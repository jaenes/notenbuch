// Notenschlüssel-Vorlagen: mitgelieferte (BBS und allgemein gymnasial) und eigene.

import { anzeige, parseNote, type Notenskala, type Rechenregeln } from './notenformat'
import type { Notenschluessel, Rundung } from './schluessel'

export interface VorlageStufe {
  /** Note als Text, z. B. „2+“ oder „11“ – unabhängig vom Tendenz-Abstand der Lerngruppe */
  note: string
  abProzent: number
}

export interface Vorlage {
  id: string
  name: string
  skala: Notenskala
  rundung: Rundung
  stufen: VorlageStufe[]
  /** mitgeliefert, nicht änderbar */
  fest?: boolean
}

const st = (paare: [string, number][]): VorlageStufe[] => paare.map(([note, abProzent]) => ({ note, abProzent }))

export const FESTE_VORLAGEN: Vorlage[] = [
  {
    id: 'fest-bf', name: 'BBS · BF', skala: 'note1bis6', rundung: 'halb', fest: true,
    stufen: st([['1+', 95], ['1', 90], ['1-', 85], ['2+', 80], ['2', 75], ['2-', 70], ['3+', 65], ['3', 60], ['3-', 55],
      ['4+', 50], ['4', 45], ['4-', 40], ['5+', 33], ['5', 26], ['5-', 19], ['6', 0]]),
  },
  {
    id: 'fest-bgy', name: 'BBS · BGY', skala: 'punkte15', rundung: 'halb', fest: true,
    stufen: st([['15', 95], ['14', 90], ['13', 85], ['12', 80], ['11', 75], ['10', 70], ['9', 65], ['8', 60], ['7', 55],
      ['6', 50], ['5', 45], ['4', 40], ['3', 33], ['2', 27], ['1', 20], ['0', 0]]),
  },
  {
    id: 'fest-bs', name: 'BBS · BS', skala: 'note1bis6', rundung: 'halb', fest: true,
    stufen: st([['1', 94], ['1-', 92], ['2+', 89], ['2', 84], ['2-', 81], ['3+', 77], ['3', 71], ['3-', 67],
      ['4+', 62], ['4', 55], ['4-', 50], ['5+', 44], ['5', 37], ['5-', 30], ['6', 0]]),
  },
  {
    id: 'fest-gym-mss', name: 'Allgemein gymnasial (MSS)', skala: 'punkte15', rundung: 'halbAuf', fest: true,
    stufen: st([['15', 97], ['14', 94], ['13', 90], ['12', 85], ['11', 80], ['10', 75], ['9', 70], ['8', 65], ['7', 60],
      ['6', 55], ['5', 50], ['4', 45], ['3', 38], ['2', 29], ['1', 21], ['0', 0]]),
  },
  {
    // 15 und 14 Punkte sind beide eine glatte 1
    id: 'fest-gym-unter', name: 'Allgemein gymnasial (Unter- und Mittelstufe)', skala: 'note1bis6', rundung: 'halbAuf', fest: true,
    stufen: st([['1', 94], ['1-', 90], ['2+', 85], ['2', 80], ['2-', 75], ['3+', 70], ['3', 65], ['3-', 60],
      ['4+', 55], ['4', 50], ['4-', 45], ['5+', 38], ['5', 29], ['5-', 21], ['6', 0]]),
  },
]

/** Vorlage in einen Schlüssel der Lerngruppe übersetzen (Tendenz-Abstand der Lerngruppe). */
export function ausVorlage(v: Vorlage, regeln: Rechenregeln): Notenschluessel {
  return v.stufen
    .map((s) => ({ wert: parseNote(s.note, regeln), abProzent: s.abProzent }))
    .filter((s): s is { wert: number; abProzent: number } => s.wert != null)
}

/** Schlüssel einer Lerngruppe/Leistung als Vorlagen-Stufen (z. B. zum Speichern als eigene Vorlage). */
export function alsVorlagenStufen(s: Notenschluessel, regeln: Rechenregeln): VorlageStufe[] {
  return s.map((x) => ({ note: anzeige(x.wert, regeln), abProzent: x.abProzent }))
}

/** Passt ein Schlüssel (ohne Hand-Grenzen) genau zu einer Vorlage? */
export function passendeVorlage(s: Notenschluessel, rundung: Rundung, vorlagen: Vorlage[], regeln: Rechenregeln): Vorlage | undefined {
  const norm = (x: { wert: number; abProzent: number }[]) =>
    [...x].sort((a, b) => b.abProzent - a.abProzent).map((y) => `${y.wert.toFixed(4)}@${y.abProzent}`).join('|')
  const ziel = norm(s)
  return vorlagen.find((v) => v.skala === regeln.skala && v.rundung === rundung && norm(ausVorlage(v, regeln)) === ziel)
}
