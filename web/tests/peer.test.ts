import { describe, expect, it } from 'vitest'
import { ausPunkten, inPunkte, peerRechenweg, peerStand, peerWert, type PeerRegel } from '../src/kern/peer'
import { noteVon } from '../src/daten/rasterbewertung'
import type { Eintrag, Leistung } from '../src/daten/modell'

const kopf: PeerRegel = { basis: 'kopf', prozent: 100 }, note: PeerRegel = { basis: 'note', prozent: 100 }
const team = (x: object) => ({ id: 't', name: 'Team 1', mitglieder: ['a', 'b', 'c'], rasterNr: 0, wahl: [], punkte: [], ...x })
const L = (x: object) => ({ typ: 'leistung', id: 'l', art: 'note', maxPunkte: 0, ...x }) as unknown as Leistung
const alle = (l: Leistung, skala: 'punkte15' | 'note1bis6' = 'punkte15') => ['a', 'b', 'c'].map((s) => noteVon(l, s, undefined, skala))

describe('Peer-Bewertung', () => {
  it('Beispiel Variante 1: 60 Punkte, Gruppennote 11', () => {
    expect([23, 18, 19].map((p) => +peerWert(11, p, 20, kopf, 'punkte15').toFixed(2))).toEqual([12.65, 9.9, 10.45])
    expect(alle(L({ peer: kopf, teams: [team({ gruppennote: 11, peer: { a: 23, b: 18, c: 19 } })] }))).toEqual([13, 10, 10])
  })
  it('Beispiel Variante 2: Gruppennote 10 ergibt 30 Punkte', () => {
    expect(peerStand(note, ['a', 'b', 'c'], { a: 10, b: 8, c: 12 }, 10, 'punkte15')).toMatchObject({ gesamt: 30, soll: 10, summe: 30, gilt: true })
    for (const p of [[10, 8, 12], [14, 8, 8], [10, 10, 10]]) expect(alle(L({ peer: note, teams: [team({ gruppennote: 10, peer: { a: p[0], b: p[1], c: p[2] } })] }))).toEqual(p)
  })
  it('beide Varianten ergeben dasselbe', () => {
    for (const p of [5, 10, 13]) expect(peerWert(10, p, 10, note, 'punkte15')).toBeCloseTo(peerWert(10, p * 2, 20, kopf, 'punkte15'))
  })
  it('zählt erst, wenn alle Punkte haben und nicht zu viel verteilt ist', () => {
    const l = (peer?: object) => L({ peer: kopf, teams: [team({ gruppennote: 11, peer })] })
    expect(alle(l())).toEqual([11, 11, 11])
    expect(alle(l({ a: 30, b: 10 }))).toEqual([11, 11, 11])
    expect(alle(l({ a: 30, b: 20, c: 20 }))).toEqual([11, 11, 11])
    expect(alle(l({ a: 20, b: 20, c: 10 }))).toEqual([11, 11, 6]) // weniger verteilen ist erlaubt, 5,5 → 6
    expect(alle(L({ peer: kopf, teams: [team({ peer: { a: 20, b: 20, c: 20 } })] }))).toEqual([undefined, undefined, undefined])
  })
  it('Anteil und Grenzen', () => {
    expect(peerWert(10, 30, 20, { ...kopf, prozent: 50 }, 'punkte15')).toBe(12.5)
    expect(peerWert(12, 40, 20, kopf, 'punkte15')).toBe(15)
    expect(peerWert(5, 0, 5, note, 'punkte15')).toBe(0)
  })
  it('Noten 1–6 über MSS-Punkte und zurück', () => {
    expect([1, 2, 3, 4, 5, 6].map((n) => inPunkte(n, 'note1bis6'))).toEqual([14, 11, 8, 5, 2, 0])
    for (const n of [0.75, 1, 1.75, 2.25, 4.6, 5, 5.25, 5.7, 6]) expect(ausPunkten(inPunkte(n, 'note1bis6'), 'note1bis6')).toBeCloseTo(n)
    expect(alle(L({ peer: kopf, teams: [team({ gruppennote: 2, peer: { a: 23, b: 18, c: 19 } })] }), 'note1bis6')).toEqual([1.45, 2.37, 2.18])
    for (const g of [0.75, 2.25, 6]) expect(alle(L({ peer: kopf, teams: [team({ gruppennote: g, peer: { a: 20, b: 20, c: 20 } })] }), 'note1bis6')).toEqual([g, g, g])
    expect(peerWert(2, 40, 20, kopf, 'note1bis6')).toBe(1)
  })
  it('im Raster nur auf die Teamkriterien', () => {
    const raster = { name: 'R', bereiche: [{ id: 'f', name: 'F', prozent: 100 }], kriterien: [{ id: '1', titel: 'Inhalt', bereich: 'f', gewicht: 1, stufen: [] }, { id: '2', titel: 'Vortrag', bereich: 'f', gewicht: 1, stufen: [] }] }
    const l = L({ art: 'raster', raster, peer: kopf, teams: [team({ wahl: [1, null], punkte: [10, null], peer: { a: 30, b: 20, c: 10 } })] })
    const e = (w: number) => ({ rasterWahl: [null, 2], rasterPunkte: [null, w] }) as unknown as Eintrag
    expect([noteVon(l, 'a', e(8), 'punkte15'), noteVon(l, 'b', e(8), 'punkte15'), noteVon(l, 'c', e(8), 'punkte15')]).toEqual([12, 9, 7]) // (15+8)/2, (10+8)/2, (5+8)/2
    expect(noteVon({ ...l, peer: undefined }, 'a', e(8), 'punkte15')).toBe(9)
  })
  it('zeigt den Rechenweg', () => {
    expect(peerRechenweg(10, 10, 20, { ...kopf, prozent: 50 }, 'punkte15', true)).toEqual(['Verteilung allein: 10 × 10 ÷ 20 = 5', '50 % Verteilung, 50 % Gruppennote: 7,5', 'Gerundet: 8'])
    expect(peerRechenweg(11, 19, 20, kopf, 'punkte15', true)).toEqual(['Verteilung allein: 11 × 19 ÷ 20 = 10,45', 'Gerundet: 10'])
    expect(peerRechenweg(10, 14, 10, note, 'punkte15', true)).toEqual(['Verteilung allein: 14'])
    expect(peerRechenweg(12, 40, 20, kopf, 'punkte15', true)).toEqual(['Verteilung allein: 12 × 40 ÷ 20 = 24', 'Ergibt 15 (mehr geht nicht)'])
    expect(peerRechenweg(2, 23, 20, kopf, 'note1bis6', true)).toEqual(['Gruppennote: Note 2 = 11 Punkte', 'Verteilung allein: 11 × 23 ÷ 20 = 12,65', 'Ergibt Note 1,45'])
  })
})
