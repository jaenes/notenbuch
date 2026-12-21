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
  const s = ausVorlage(v('BGY'), r15)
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
    const s = ausVorlage(v('BF'), r16)
    expect(s.map((x) => anzeige(x.wert, r16))).toEqual(['1+', '1', '1-', '2+', '2', '2-', '3+', '3', '3-', '4+', '4', '4-', '5+', '5', '5-', '6'])
    expect(wertAusPunkten(s, 29.5, 31, 'halb')).toBe(0.75) // 1+
    expect(wertAusPunkten(s, 5.5, 31, 'halb')).toBe(6) // unter 5,89 → 6 (5- ab 6)
    expect(wertAusPunkten(s, 6, 31, 'halb')).toBe(5.25)
  })
  it('BS beginnt mit 1 bei 94 %', () => {
    const s = ausVorlage(v('BS'), r16)
    expect(s[0]).toEqual({ wert: 1, abProzent: 94 })
    expect(s.map((x) => Math.round(rechnerischeGrenze(x, 31) * 100) / 100)).toEqual(
      [29.14, 28.52, 27.59, 26.04, 25.11, 23.87, 22.01, 20.77, 19.22, 17.05, 15.5, 13.64, 11.47, 9.3, 0])
  })
  it('passende Vorlage wird erkannt, Tendenz-Abstand egal', () => {
    const r03 = { ...r16, tendenz: 0.3 }
    expect(passendeVorlage(ausVorlage(v('BS'), r03), 'halb', FESTE_VORLAGEN, r03)?.name).toBe('BS')
    expect(passendeVorlage(ausVorlage(v('BS'), r03), 'exakt', FESTE_VORLAGEN, r03)).toBeUndefined()
  })
})
