import { describe, expect, it } from 'vitest'
import { berechne, statusKurz, type EintragDaten } from '../src/kern/rechner'
import { standardRegeln } from '../src/kern/notenformat'
import { Abfragen } from '../src/daten/abfragen'
import type { Datensatz, Lerngruppe } from '../src/daten/modell'

const kat = [{ id: 'k', name: 'Klassenarbeiten', gewicht: 1 }]
const E = (status: EintragDaten['status'], wert?: number, ueberschreibung?: number): EintragDaten =>
  ({ leistungTitel: 'KA', kategorieId: 'k', gewicht: 1, status, berechneterWert: wert, ueberschreibung })

describe('Fehlzeiten in der Rechnung', () => {
  it('NF6 zählt als 6, entschuldigt und NF zählen nicht', () => {
    const r = berechne(kat, [E('gewertet', 2), E('unentschuldigt', 6), E('fehlt'), E('nichtGewertet')], { kategorien: {} }, standardRegeln)
    expect(r.berechneterSchnitt).toBe(4)
    expect(r.kategorien[0].anzahlNoten).toBe(2)
    expect(r.rechenweg[0]).toContain('6,00 (NF6)')
  })
  it('eine alte Überschreibung wirkt bei NF6 nicht', () => {
    const r = berechne(kat, [E('unentschuldigt', 6, 2)], { kategorien: {} }, standardRegeln)
    expect(r.berechneterSchnitt).toBe(6)
  })
  it('Kürzel je Skala', () => {
    expect(statusKurz('unentschuldigt', 'note1bis6')).toBe('NF6')
    expect(statusKurz('unentschuldigt', 'punkte15')).toBe('NF00')
    expect(statusKurz('nichtGewertet', 'punkte15')).toBe('NF')
  })
})

describe('Fehlzeiten in den Abfragen', () => {
  const b = { geaendert: 0 }
  const daten = [
    { ...b, id: 'sj', typ: 'schuljahr', name: 'x', beginn: '2026-08-01', notenschlussHJ1: '2027-01-29' },
    { ...b, id: 'lg', typ: 'lerngruppe', schuljahrId: 'sj', name: 'Q1', fach: 'D', farbe: 'blau', skala: 'punkte15', tendenz: 0.25, rundungsgrenze: 0.5, leereKategorienUmverteilen: true, jahresnoteAusBeidenHalbjahren: false },
    { ...b, id: 'k', typ: 'kategorie', lerngruppeId: 'lg', name: 'Klausuren', gewicht: 1, sortierung: 0 },
    ...['a', 'b', 'c', 'd'].map((id) => ({ ...b, id, typ: 'schueler', lerngruppeId: 'lg', vorname: id, nachname: id, notiz: '' })),
    { ...b, id: 'l', typ: 'leistung', lerngruppeId: 'lg', kategorieId: 'k', titel: 'Klausur 1', datum: '2026-10-01', halbjahr: 1, art: 'note', maxPunkte: 0, gewicht: 1, geplant: false, quelle: '', notiz: '' },
    { ...b, id: 'ea', typ: 'eintrag', leistungId: 'l', schuelerId: 'a', status: 'gewertet', wert: 12, kommentar: '' },
    { ...b, id: 'eb', typ: 'eintrag', leistungId: 'l', schuelerId: 'b', status: 'unentschuldigt', wert: 9, kommentar: '' },
    { ...b, id: 'ec', typ: 'eintrag', leistungId: 'l', schuelerId: 'c', status: 'fehlt', kommentar: '' },
    { ...b, id: 'ed', typ: 'eintrag', leistungId: 'l', schuelerId: 'd', status: 'gewertet', wert: 9, nachtermin: true, kommentar: '' },
  ] as unknown as Datensatz[]
  const q = new Abfragen(daten, 1)
  const lg = q.get<Lerngruppe>('lg')!

  it('NF00 = 0 Punkte im Klassenschnitt, der alte Wert wird ignoriert', () => {
    expect(q.klassenschnitt(q.get('l')!, lg)).toBe(7) // (12 + 0 + 9) / 3
    expect(q.ergebnis(lg, q.get('b')!, 1).zeugnisnote).toBe(0)
  })
  it('Entschuldigte stehen als offener Nachtermin unter „Anstehend“', () => {
    expect(q.anstehend(lg, 1, '2027-01-04').some((p) => p.text === 'Nachtermin offen „Klausur 1“ (entschuldigt): c c.')).toBe(true)
  })
  it('NF00 zählt als Note für die Mindestanzahl, entschuldigt nicht', () => {
    expect(q.notenAnzahl(lg, q.get('b')!, 1)).toBe(1)
    expect(q.notenAnzahl(lg, q.get('c')!, 1)).toBe(0)
  })
})
