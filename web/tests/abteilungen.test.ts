import { describe, expect, it } from 'vitest'
import { Abfragen, aktuellesHalbjahrAus } from '../src/daten/abfragen'
import type { Datensatz, Lerngruppe } from '../src/daten/modell'

const b = { geaendert: 0 }
const lgBasis = { ...b, typ: 'lerngruppe', schuljahrId: 'sj', fach: '', farbe: 'blau', skala: 'note1bis6', tendenz: 0.25, rundungsgrenze: 0.5, leereKategorienUmverteilen: true, jahresnoteAusBeidenHalbjahren: false }
const daten = [
  { ...b, id: 'sj', typ: 'schuljahr', name: '26/27', beginn: '2026-08-01', notenschlussHJ1: '2027-01-20', notenschlussHJ2: '2027-06-10', bundesland: 'HE', ferien: [],
    abteilungen: [
      { id: 'a1', name: 'Abteilung 1', notenschlussHJ1: '2027-01-08' },          // HJ2 fehlt → Standard
      { id: 'a2', name: 'Abteilung 2', notenschlussHJ1: '2027-01-15', notenschlussHJ2: '2027-05-28' },
      { id: 'a3', name: 'Abteilung 3' },                                         // ohne Lerngruppen
    ] },
  { ...lgBasis, id: 'x', name: '7b', abteilungId: 'a1' },
  { ...lgBasis, id: 'y', name: '10a', abteilungId: 'a2' },
  { ...lgBasis, id: 'z', name: 'Q1' },
  { ...lgBasis, id: 'w', name: 'alt', abteilungId: 'geloeschte-abteilung' },
] as unknown as Datensatz[]
const q = new Abfragen(daten, 1)
const lg = (id: string) => q.get<Lerngruppe>(id)!

describe('Abteilungen', () => {
  it('Notenschluss je Lerngruppe mit Rückfall auf das Schuljahr', () => {
    expect(q.notenschluss(lg('x'), 1)).toBe('2027-01-08')
    expect(q.notenschluss(lg('x'), 2)).toBe('2027-06-10')
    expect(q.notenschluss(lg('y'), 2)).toBe('2027-05-28')
    expect(q.notenschluss(lg('z'), 1)).toBe('2027-01-20')
    expect(q.notenschluss(lg('w'), 1)).toBe('2027-01-20') // Abteilung gelöscht
  })
  it('Halbjahr richtet sich nach dem eigenen Termin', () => {
    // 25.01.: Abteilung 1 (08.01.) ist 17 Tage vorbei → 2. HJ; die anderen noch im 1.
    expect(q.halbjahrVon(lg('x'), '2027-01-25')).toBe(2)
    expect(q.halbjahrVon(lg('y'), '2027-01-25')).toBe(1)
    expect(aktuellesHalbjahrAus(undefined, '2027-03-01')).toBe(2)
  })
  it('Termine für den Startbildschirm: Abteilungen mit Lerngruppen, dann ohne Abteilung', () => {
    const t = q.termine(q.get('sj')!, '2027-01-04')
    expect(t.map((x) => [x.titel, x.datum, x.lerngruppen.map((l) => l.name)])).toEqual([
      ['Abteilung 1', '2027-01-08', ['7b']],
      ['Abteilung 2', '2027-01-15', ['10a']],
      ['Ohne Abteilung', '2027-01-20', ['alt', 'Q1']],
    ])
  })
  it('ohne Abteilungen: ein Termin ohne Titel', () => {
    const q2 = new Abfragen([{ ...b, id: 'sj', typ: 'schuljahr', name: 'x', beginn: '2026-08-01', notenschlussHJ1: '2027-01-20' }, { ...lgBasis, id: 'z', name: 'Q1' }] as unknown as Datensatz[], 1)
    expect(q2.termine(q2.get('sj')!, '2027-01-04')).toMatchObject([{ titel: undefined, datum: '2027-01-20', hj: 1 }])
  })
})
