import { describe, expect, it } from 'vitest'
import { Schulkalender, feiertage, ferienAusOpenHolidays, ostersonntag } from '../src/kern/schultage'
import { uebersicht } from '../src/kern/notenschluss'

describe('Feiertage', () => {
  it('Ostersonntag', () => {
    expect(ostersonntag(2026)).toBe('2026-04-05')
    expect(ostersonntag(2027)).toBe('2027-03-28')
    expect(ostersonntag(2024)).toBe('2024-03-31')
  })
  it('Hessen 2027: Fronleichnam ja, Reformationstag nein', () => {
    const f = feiertage(2027, 'HE')
    expect(f.get('2027-03-26')).toBe('Karfreitag')
    expect(f.get('2027-05-06')).toBe('Christi Himmelfahrt')
    expect(f.get('2027-05-27')).toBe('Fronleichnam')
    expect(f.has('2027-10-31')).toBe(false)
  })
  it('Sachsen: Buß- und Bettag', () => {
    expect(feiertage(2026, 'SN').get('2026-11-18')).toBe('Buß- und Bettag')
    expect(feiertage(2027, 'SN').get('2027-11-17')).toBe('Buß- und Bettag')
  })
})

describe('Schultage', () => {
  // Hessen 2026/27 laut OpenHolidays
  const kal = new Schulkalender('HE', [
    { name: 'Weihnachtsferien', von: '2026-12-23', bis: '2027-01-12' },
    { name: 'Osterferien', von: '2027-03-22', bis: '2027-04-02' },
  ])
  it('eine normale Woche: Mo–Fr = 5', () => {
    expect(kal.schultageBis('2026-11-30', '2026-12-06')).toBe(5)
  })
  it('heute zählt mit, Ziel auch', () => {
    expect(kal.schultageBis('2026-12-01', '2026-12-01')).toBe(1)
    expect(kal.schultageBis('2026-12-05', '2026-12-05')).toBe(0) // Samstag
  })
  it('über Weihnachten: nur 21./22.12. und ab 13.1.', () => {
    // 21.12. (Mo), 22.12. (Di) | Ferien | 13.1. (Mi) – 29.1. (Fr) = 13 Tage
    expect(kal.schultageBis('2026-12-21', '2027-01-29')).toBe(2 + 13)
    expect(kal.art('2027-01-01')).toEqual({ schultag: false, grund: 'Neujahr' })
    expect(kal.art('2027-01-04')).toEqual({ schultag: false, grund: 'Weihnachtsferien' })
  })
  it('vorbei = 0', () => {
    expect(kal.schultageBis('2027-02-01', '2027-01-29')).toBe(0)
  })
  it('Ferien in Reichweite', () => {
    expect(kal.ferienBis('2026-12-21', '2027-01-29').map((f) => f.name)).toEqual(['Weihnachtsferien'])
  })
})

describe('OpenHolidays-Format', () => {
  it('wird in Ferien umgewandelt', () => {
    const f = ferienAusOpenHolidays([
      { startDate: '2027-03-22', endDate: '2027-04-02', name: [{ language: 'DE', text: 'Osterferien' }] },
      { startDate: '2026-10-05', endDate: '2026-10-17', name: [{ language: 'DE', text: 'Herbstferien' }] },
    ])
    expect(f).toEqual([
      { name: 'Herbstferien', von: '2026-10-05', bis: '2026-10-17' },
      { name: 'Osterferien', von: '2027-03-22', bis: '2027-04-02' },
    ])
  })
})

describe('Mindestanzahl Noten', () => {
  it('erscheint in der Übersicht, sortiert nach Anzahl', () => {
    const p = uebersicht('2027-01-29', '2027-01-25', [], { a: 'Anna', b: 'Ben', c: 'Cem' }, [], {
      schultage: 5, mindest: 2, zuWenig: { b: 1, a: 0 },
    })
    expect(p[0].text).toBe('Noch 5 Schultage bis Notenschluss (4 Kalendertage).')
    expect(p[0].dringlichkeit).toBe(2)
    expect(p[1].text).toBe('Weniger als 2 Noten: Anna (0), Ben (1).')
    expect(p[1].dringlichkeit).toBe(2)
  })
  it('weit weg = nur Hinweis', () => {
    const p = uebersicht('2027-06-01', '2027-01-25', [], { a: 'Anna' }, [], { schultage: 60, mindest: 2, zuWenig: { a: 1 } })
    expect(p[0].dringlichkeit).toBe(0)
    expect(p[1].dringlichkeit).toBe(1)
  })
})

import { Abfragen } from '../src/daten/abfragen'
import type { Datensatz } from '../src/daten/modell'

describe('Noten zählen (Abfragen)', () => {
  const b = { geaendert: 0 }
  const daten = [
    { ...b, id: 'sj', typ: 'schuljahr', name: 'x', beginn: '2026-08-01', notenschlussHJ1: '2027-01-29', bundesland: 'HE', ferien: [] },
    { ...b, id: 'lg', typ: 'lerngruppe', schuljahrId: 'sj', name: '7b', fach: 'M', farbe: 'blau', skala: 'note1bis6', tendenz: 0.25, rundungsgrenze: 0.5, leereKategorienUmverteilen: true, jahresnoteAusBeidenHalbjahren: false },
    { ...b, id: 'k', typ: 'kategorie', lerngruppeId: 'lg', name: 'Noten', gewicht: 1, sortierung: 0 },
    { ...b, id: 'k0', typ: 'kategorie', lerngruppeId: 'lg', name: 'Zählt nicht', gewicht: 0, sortierung: 1 },
    ...['a', 'b', 'c'].map((id) => ({ ...b, id, typ: 'schueler', lerngruppeId: 'lg', vorname: id, nachname: id, notiz: '' })),
    ...[['l1', 'k', 1, false], ['l2', 'k', 1, false], ['l3', 'k', 0, false], ['l4', 'k0', 1, false], ['l5', 'k', 1, true]].map(([id, kat, g, geplant]) => ({
      ...b, id, typ: 'leistung', lerngruppeId: 'lg', kategorieId: kat, titel: String(id), datum: '2026-10-01', halbjahr: 1, art: 'note', maxPunkte: 0, gewicht: g, geplant, quelle: '', notiz: '',
    })),
    // a: l1 + l2 → 2 Noten. b: l1 + (l3 Gewicht 0, l4 Kategorie 0, l5 geplant) → 1. c: l1 fehlt, aber Zeugnisnote überschrieben
    ...[['a', 'l1'], ['a', 'l2'], ['b', 'l1'], ['b', 'l3'], ['b', 'l4'], ['b', 'l5']].map(([s, l]) => ({
      ...b, id: `${s}${l}`, typ: 'eintrag', leistungId: l, schuelerId: s, wert: 2, status: 'gewertet', kommentar: '',
    })),
    { ...b, id: 'cl1', typ: 'eintrag', leistungId: 'l1', schuelerId: 'c', status: 'fehlt', kommentar: '' },
    { ...b, id: 'u', typ: 'ueberschreibung', schuelerId: 'c', halbjahr: 1, wert: 3, begruendung: '' },
  ] as unknown as Datensatz[]
  const q = new Abfragen(daten, 1)
  const lg = q.get<import('../src/daten/modell').Lerngruppe>('lg')!

  it('zählt nur gewertete Noten mit Gewicht', () => {
    expect(q.notenAnzahl(lg, q.get('a')!, 1)).toBe(2)
    expect(q.notenAnzahl(lg, q.get('b')!, 1)).toBe(1)
  })
  it('Warnliste ohne Schüler mit überschriebener Zeugnisnote', () => {
    expect(q.zuWenigNoten(lg, 1)).toEqual({ b: 1 })
    expect(q.anstehend(lg, 1, '2027-01-25').some((p) => p.text === 'Weniger als 2 Noten: b b (1).')).toBe(true)
  })
  it('Mindestzahl 0 schaltet ab', () => {
    expect(q.zuWenigNoten({ ...lg, mindestNoten: 0 }, 1)).toEqual({})
  })
})
