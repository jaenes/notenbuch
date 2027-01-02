import { describe, expect, it } from 'vitest'
import { grenzePunkte, mindestpunkte, rechnerischeGrenze, wertAusPunkten } from '../src/kern/schluessel'
import { FESTE_VORLAGEN, ausVorlage, passendeVorlage } from '../src/kern/vorlagen'
import { anzeige, standardRegeln } from '../src/kern/notenformat'

const v = (name: string) => FESTE_VORLAGEN.find((x) => x.name === name)!
const r16 = standardRegeln
const r15 = { ...standardRegeln, skala: 'punkte15' as const }

describe('Rundung der Punktgrenzen', () => {
  it('halbe Punkte: nächster halber Punkt, Gleichstand zugunsten der Schüler', () => {
    const g = (p: number) => grenzePunkte({ wert: 0, abProzent: p }, 31, 'halb')
    expect(g(95)).toBe(29.5) // 29,45
    expect(g(90)).toBe(28) // 27,9
    expect(g(75)).toBe(23) // 23,25 → Gleichstand → 23
    expect(g(50)).toBe(15.5)
    expect(g(33)).toBe(10) // 10,23
    expect(g(27)).toBe(8.5) // 8,37
  })
  it('ganze Punkte und exakt', () => {
    expect(grenzePunkte({ wert: 0, abProzent: 75 }, 31, 'ganz')).toBe(23)
    expect(grenzePunkte({ wert: 0, abProzent: 95 }, 31, 'exakt')).toBeCloseTo(29.45)
  })
  it('Grenze von Hand hat Vorrang', () => {
    expect(grenzePunkte({ wert: 0, abProzent: 85, abPunkte: 26 }, 31, 'halb')).toBe(26)
  })
})

describe('BGY bei 31 Punkten (wie die Tabelle)', () => {
  const s = ausVorlage(v('BBS · BGY'), r15)
  it('rechnerische Grenzen', () => {
    expect(s.map((x) => Math.round(rechnerischeGrenze(x, 31) * 100) / 100)).toEqual(
      [29.45, 27.9, 26.35, 24.8, 23.25, 21.7, 20.15, 18.6, 17.05, 15.5, 13.95, 12.4, 10.23, 8.37, 6.2, 0])
  })
  it('gerundete Grenzen (bis auf 13 Punkte identisch mit der Tabelle: dort 26 statt 26,5)', () => {
    expect(mindestpunkte(s, 31, 'halb').map((m) => m.abPunkte)).toEqual(
      [29.5, 28, 26.5, 25, 23, 21.5, 20, 18.5, 17, 15.5, 14, 12.5, 10, 8.5, 6, 0])
  })
  it('23 Punkte = 11, 22,5 = 10 (exakt wären 23 Punkte nur 10)', () => {
    expect(wertAusPunkten(s, 23, 31, 'halb')).toBe(11)
    expect(wertAusPunkten(s, 22.5, 31, 'halb')).toBe(10)
    expect(wertAusPunkten(s, 23, 31, 'exakt')).toBe(10)
  })
})

describe('BF und BS', () => {
  it('BF hat 1+ bis 5- und 6', () => {
    const s = ausVorlage(v('BBS · BF'), r16)
    expect(s.map((x) => anzeige(x.wert, r16))).toEqual(['1+', '1', '1-', '2+', '2', '2-', '3+', '3', '3-', '4+', '4', '4-', '5+', '5', '5-', '6'])
    expect(wertAusPunkten(s, 29.5, 31, 'halb')).toBe(0.75) // 1+
    expect(wertAusPunkten(s, 5.5, 31, 'halb')).toBe(6) // unter 5,89 → 6 (5- ab 6)
    expect(wertAusPunkten(s, 6, 31, 'halb')).toBe(5.25)
  })
  it('BS beginnt mit 1 bei 94 %', () => {
    const s = ausVorlage(v('BBS · BS'), r16)
    expect(s[0]).toEqual({ wert: 1, abProzent: 94 })
    expect(s.map((x) => Math.round(rechnerischeGrenze(x, 31) * 100) / 100)).toEqual(
      [29.14, 28.52, 27.59, 26.04, 25.11, 23.87, 22.01, 20.77, 19.22, 17.05, 15.5, 13.64, 11.47, 9.3, 0])
  })
  it('passende Vorlage wird erkannt, Tendenz-Abstand egal', () => {
    const r03 = { ...r16, tendenz: 0.3 }
    expect(passendeVorlage(ausVorlage(v('BBS · BS'), r03), 'halb', FESTE_VORLAGEN, r03)?.name).toBe('BBS · BS')
    expect(passendeVorlage(ausVorlage(v('BBS · BS'), r03), 'exakt', FESTE_VORLAGEN, r03)).toBeUndefined()
  })
})

// Abgeschrieben aus „Punktetabelle-3“ (79 bis 101 Punkte)
const GYM: Record<number, string> = {
  15: '76.5 77.5 78.5 79.5 80.5 81.5 82.5 83.5 84.5 85.5 86.5 87.5 88.5 89 90 91 92 93 94 95 96 97 98',
  14: '74.5 75 76 77 78 79 80 81 82 82.5 83.5 84.5 85.5 86.5 87.5 88.5 89.5 90 91 92 93 94 95',
  13: '71 72 73 74 74.5 75.5 76.5 77.5 78.5 79 80 81 82 83 83.5 84.5 85.5 86.5 87.5 88 89 90 91',
  12: '67 68 69 69.5 70.5 71.5 72.5 73 74 75 75.5 76.5 77.5 78 79 80 81 81.5 82.5 83.5 84 85 86',
  11: '63 64 65 65.5 66.5 67 68 69 69.5 70.5 71 72 73 73.5 74.5 75 76 77 77.5 78.5 79 80 81',
  10: '59.5 60 61 61.5 62.5 63 64 64.5 65.5 66 67 67.5 68.5 69 70 70.5 71.5 72 73 73.5 74.5 75 76',
  9: '55.5 56 56.5 57.5 58 59 59.5 60 61 61.5 62.5 63 63.5 64.5 65 66 66.5 67 68 68.5 69.5 70 70.5',
  8: '51.5 52 52.5 53.5 54 54.5 55.5 56 56.5 57 58 58.5 59 60 60.5 61 62 62.5 63 63.5 64.5 65 65.5',
  7: '47.5 48 48.5 49 50 50.5 51 51.5 52 53 53.5 54 54.5 55 56 56.5 57 57.5 58 59 59.5 60 60.5',
  6: '43.5 44 44.5 45 45.5 46 47 47.5 48 48.5 49 49.5 50 50.5 51 51.5 52.5 53 53.5 54 54.5 55 55.5',
  5: '39.5 40 40.5 41 41.5 42 42.5 43 43.5 44 44.5 45 45.5 46 46.5 47 47.5 48 48.5 49 49.5 50 50.5',
  4: '35.5 36 36.5 37 37.5 38 38.5 38.5 39 39.5 40 40.5 41 41.5 42 42.5 43 43 43.5 44 44.5 45 45.5',
  3: '30 30.5 31 31 31.5 32 32.5 32.5 33 33.5 34 34 34.5 35 35.5 35.5 36 36.5 37 37 37.5 38 38.5',
  2: '23 23 23.5 24 24 24.5 24.5 25 25 25.5 26 26 26.5 26.5 27 27.5 27.5 28 28 28.5 28.5 29 29.5',
  1: '16.5 17 17 17 17.5 17.5 18 18 18.5 18.5 18.5 19 19 19.5 19.5 19.5 20 20 20.5 20.5 21 21 21',
}

describe('Allgemein gymnasial', () => {
  const mss = FESTE_VORLAGEN.find((v) => v.id === 'fest-gym-mss')!, unter = FESTE_VORLAGEN.find((v) => v.id === 'fest-gym-unter')!
  it('ergibt in beiden Skalen genau die Grenzen der Punktetabelle', () => {
    for (const [p, zeile] of Object.entries(GYM)) {
      const soll = zeile.split(' ').map(Number)
      expect(soll).toHaveLength(23)
      for (const v of [mss, unter]) {
        const stufe = v.stufen.find((s) => s.abProzent === mss.stufen.find((x) => x.note === p)!.abProzent)
        if (!stufe) { expect(p).toBe('15'); continue }
        expect(soll.map((_, i) => grenzePunkte({ wert: 0, abProzent: stufe.abProzent }, 79 + i, v.rundung)), p).toEqual(soll)
      }
    }
  })
  it('vergibt an der Grenze die Note', () => {
    const r = { ...standardRegeln, skala: 'punkte15' as const }
    expect(wertAusPunkten(ausVorlage(mss, r), 38.5, 85, mss.rundung)).toBe(4)
    expect(wertAusPunkten(ausVorlage(mss, r), 38, 85, mss.rundung)).toBe(3)
    expect(wertAusPunkten(ausVorlage(unter, standardRegeln), 100, 100, unter.rundung)).toBe(1)
  })
})
