import { jahresnote } from '../src/kern/rechner'
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { parseNote, anzeige, standardRegeln as r } from '../src/kern/notenformat'
import { standardSchluessel, wertAusPunkten, mindestpunkte } from '../src/kern/schluessel'
import { berechne, runden, type EintragDaten } from '../src/kern/rechner'
import { leseHelpDesk, umrechnen, finde, leseCSV, vorschlag, zuBewertung } from '../src/kern/importe'
import { uebersicht } from '../src/kern/notenschluss'

const p15 = { ...r, skala: 'punkte15' as const }
const e = (kategorieId: string, w: number | undefined, x: Partial<EintragDaten> = {}): EintragDaten =>
  ({ leistungTitel: 'x', kategorieId, gewicht: 1, status: 'gewertet', berechneterWert: w, ...x })

describe('Notenformat', () => {
  it('Tendenzen', () => {
    expect(parseNote('2+', r)).toBe(1.75)
    expect(parseNote('2-', r)).toBe(2.25)
    expect(parseNote('2,3', r)).toBe(2.3)
    expect(parseNote('1-2', r)).toBe(1.5)
    expect(parseNote('1+', r)).toBe(0.75)
    expect(parseNote('7', r)).toBeUndefined()
    expect(parseNote('6+x', r)).toBeUndefined()
    expect(anzeige(1.75, r)).toBe('2+')
    expect(anzeige(2.25, r)).toBe('2-')
    expect(anzeige(2.5, r)).toBe('2-3')
    expect(anzeige(2.4, r)).toBe('2,40')
  })
  it('Drittel-Tendenz', () => {
    const r3 = { ...r, tendenz: 1 / 3 }
    expect(parseNote('2-', r3)!).toBeCloseTo(2.3333, 3)
    expect(anzeige(parseNote('3+', r3)!, r3)).toBe('3+')
  })
  it('Punkte 0–15', () => {
    expect(parseNote('11', p15)).toBe(11)
    expect(parseNote('16', p15)).toBeUndefined()
  })
})

describe('Notenschlüssel', () => {
  const ganz = standardSchluessel(r, false)
  it('ganze Noten mit exakten Grenzen', () => {
    expect(wertAusPunkten(ganz, 42.5, 50)).toBe(1)
    expect(wertAusPunkten(ganz, 42, 50)).toBe(2)
    expect(wertAusPunkten(ganz, 20, 50)).toBe(4)
    expect(wertAusPunkten(ganz, 19.5, 50)).toBe(5)
    expect(wertAusPunkten(ganz, 0, 50)).toBe(6)
    expect(wertAusPunkten(ganz, 60, 50)).toBe(1)
  })
  it('kein Gleitkomma-Rauschen an der Grenze', () => {
    expect(wertAusPunkten(ganz, 0.1 * 85, 10)).toBe(1)
    expect(wertAusPunkten(ganz, 28.9, 34)).toBe(1)
  })
  it('Tendenzen und Abitur', () => {
    const t = standardSchluessel(r)
    expect(wertAusPunkten(t, 95, 100)).toBe(0.75)
    expect(wertAusPunkten(t, 85, 100)).toBe(1.25)
    expect(wertAusPunkten(t, 84, 100)).toBe(1.75)
    expect(t.length).toBe(16)
    const a = standardSchluessel(p15)
    expect(wertAusPunkten(a, 95, 100)).toBe(15)
    expect(wertAusPunkten(a, 44.9, 100)).toBe(4)
    expect(wertAusPunkten(a, 19, 100)).toBe(0)
  })
  it('Mindestpunkte', () => {
    expect(mindestpunkte(ganz, 47)[0].abPunkte).toBe(40)
  })
})

describe('Rechner', () => {
  const ka = { id: 'ka', name: 'Klassenarbeiten', gewicht: 50 }
  const so = { id: 'so', name: 'Sonstige', gewicht: 50 }
  const ohne = { kategorien: {} }
  it('50/50', () => {
    const erg = berechne([ka, so], [e('ka', 2), e('ka', 3), e('so', 2)], ohne, r)
    expect(erg.kategorien[0].schnitt).toBe(2.5)
    expect(erg.berechneterSchnitt).toBe(2.25)
    expect(erg.berechneteZeugnisnote).toBe(2)
    expect(erg.rechenweg).toContain('Gesamt: (2,50×50 + 2,00×50) ÷ 100 = 2,25')
  })
  it('Rundungsgrenze', () => {
    expect(runden(2.5, r)).toBe(3)
    expect(runden(2.4999999999, r)).toBe(3)
    expect(runden(2.49, r)).toBe(2)
    expect(runden(2.5, { ...r, rundungsgrenze: 0.51 })).toBe(2)
    expect(runden(0.75, r)).toBe(1)
    expect(runden(10.5, p15)).toBe(11)
    expect(runden(10.49, p15)).toBe(10)
  })
  it('Drittel-Rauschen', () => {
    const k = { id: 'a', name: 'A', gewicht: 1 }
    expect(berechne([k], [2, 2.5, 3].map((w) => e('a', w)), ohne, r).berechneteZeugnisnote).toBe(3)
  })
  it('beliebige Gewichte und fehlt', () => {
    const erg = berechne([ka], [
      e('ka', 1, { gewicht: 2 }), e('ka', 4, { gewicht: 1 }), e('ka', 6, { gewicht: 2, status: 'fehlt' }),
    ], ohne, r)
    expect(erg.kategorien[0].schnitt).toBe(2)
    expect(erg.kategorien[0].anzahlNoten).toBe(2)
  })
  it('viele Noten mit Bruch-Gewichten', () => {
    const k = { id: 'n', name: 'Noten', gewicht: 1 }
    const erg = berechne([k], [e('n', 2, { gewicht: 0.5 }), e('n', 3, { gewicht: 1.5 }), e('n', 1, { gewicht: 3 }), e('n', 4, { gewicht: 1 })], ohne, r)
    // (1 + 4,5 + 3 + 4) / 6 = 2,0833
    expect(erg.berechneterSchnitt!).toBeCloseTo(12.5 / 6, 10)
  })
  it('leere Kategorie', () => {
    const mit = berechne([ka, so], [e('ka', 3)], ohne, r)
    expect(mit.berechneterSchnitt).toBe(3)
    expect(mit.kategorien[0].wirksamerAnteil).toBe(1)
    expect(mit.hinweise.length).toBe(1)
    expect(berechne([ka, so], [e('ka', 3)], ohne, { ...r, leereKategorienUmverteilen: false }).berechneterSchnitt).toBeUndefined()
  })
  it('Überschreibungen', () => {
    const daten = [e('ka', 4, { ueberschreibung: 3 }), e('so', 2)]
    expect(berechne([ka, so], daten, ohne, r).berechneterSchnitt).toBe(2.5)
    expect(berechne([ka, so], daten, { kategorien: { so: 1 } }, r).berechneterSchnitt).toBe(2)
    const z = berechne([ka, so], daten, { kategorien: { so: 1 }, zeugnisnote: 1 }, r)
    expect(z.berechneteZeugnisnote).toBe(2)
    expect(z.zeugnisnote).toBe(1)
  })
  it('Punkteskala', () => {
    const k = { id: 'k', name: 'Klausuren', gewicht: 1 }
    expect(berechne([k], [e('k', 11), e('k', 10)], ohne, p15).berechneteZeugnisnote).toBe(11)
  })
})

describe('Importe', () => {
  it('HeLP Desk Beispieldatei', () => {
    const p = leseHelpDesk(readFileSync(new URL('./beispiel-helpdesk.json', import.meta.url), 'utf8'))
    expect(p.bewertungen.length).toBe(2)
    expect(p.bewertungen[0].eintraege[0].wert).toEqual({ art: 'note', text: '2+' })
    expect(p.bewertungen[0].eintraege[2].fehlt).toBe(true)
    expect(p.bewertungen[1].gewicht).toBe(2)
    expect(p.bewertungen[1].eintraege[2].vorname).toBe('Clara')
    const s = standardSchluessel(r, false)
    expect(umrechnen({ art: 'prozent', wert: 72 }, undefined, s, r)).toBe(2)
  })
  it('falsches Format', () => {
    expect(() => leseHelpDesk('{"format":"x","bewertungen":[]}')).toThrow()
    expect(() => leseHelpDesk('kein json')).toThrow()
  })
  it('Namensabgleich', () => {
    const k = [{ id: 'a', vorname: 'Jörg', nachname: 'Weiß' }, { id: 'b', vorname: 'Anna-Lena', nachname: 'Meier' }]
    expect(finde('jorg', 'weiss', undefined, k)).toBe('a')
    expect(finde('Meier', 'Anna-Lena', undefined, k)).toBe('b')
    expect(finde('Tom', 'Meier', undefined, k)).toBeUndefined()
  })
  it('CSV aus Correcto', () => {
    const t = leseCSV('﻿Nachname;Vorname;Erreichte Punkte\r\nMüller;Anna;"38,5"\r\nSchulz;Ben;\r\n')
    expect(t.kopf).toEqual(['Nachname', 'Vorname', 'Erreichte Punkte'])
    const z = vorschlag(t.kopf)
    expect([z.nachname, z.vorname, z.punkte]).toEqual([0, 1, 2])
    const b = zuBewertung(t, z, 'KA', 50)
    expect(b.eintraege[0].wert).toEqual({ art: 'punkte', wert: 38.5 })
    expect(b.eintraege[1].fehlt).toBe(true)
  })
  it('CSV mit vollem Namen', () => {
    const t = leseCSV('Name,Score\n"Müller, Anna",12\nBen Schulz,9\n')
    const b = zuBewertung(t, vorschlag(t.kopf), 'T', 20)
    expect(b.eintraege[0].nachname).toBe('Müller')
    expect(b.eintraege[1].vorname).toBe('Ben')
  })
})

describe('Notenschluss', () => {
  it('Übersicht', () => {
    const p = uebersicht('2027-01-15', '2027-01-10', [{ titel: 'KA3', geplant: false, ohneEintrag: [], fehlend: ['a'] }], { a: 'Anna Müller' })
    expect(p[0].text).toBe('Noch 5 Tage bis Notenschluss.')
    expect(p[0].dringlichkeit).toBe(2)
    expect(p[1].text).toContain('Anna Müller')
  })
})

describe('Jahresnote aus beiden Halbjahren', () => {
  const r = { skala: 'note1bis6' as const, tendenz: 0.25, rundungsgrenze: 0.5, leereKategorienUmverteilen: true }
  const e = (schnitt?: number, hand?: number) => ({ kategorien: [], berechneterSchnitt: schnitt, ueberschriebeneZeugnisnote: hand, rechenweg: [], hinweise: [] })
  it('50/50 als Standard', () => {
    const j = jahresnote(e(2.0), e(3.0), 50, r)
    expect(j.berechneterSchnitt).toBeCloseTo(2.5)
    expect(j.zeugnisnote).toBe(3)
  })
  it('1/3 zu 2/3', () => {
    expect(jahresnote(e(1.0), e(4.0), 100 / 3, r).berechneterSchnitt).toBeCloseTo(3.0)
  })
  it('von Hand gesetzte Zeugnisnote im 1. HJ zählt, fehlendes HJ wird ausgelassen', () => {
    expect(jahresnote(e(2.4, 3), e(2.0), 50, r).berechneterSchnitt).toBeCloseTo(2.5)
    expect(jahresnote(e(2.4), e(undefined), 50, r).berechneterSchnitt).toBeCloseTo(2.4)
    expect(jahresnote(e(2.4), e(2.0), 50, r, 1).zeugnisnote).toBe(1)
  })
})
