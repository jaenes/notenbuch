import { describe, expect, it, vi } from 'vitest'
import { readFileSync, writeFileSync } from 'node:fs'
import { Abfragen } from '../src/daten/abfragen'
import { dateiname, druckbar, hatRaster, klassenliste, notenblatt, rasterblatt } from '../src/daten/notenblatt'
import type { Datensatz, Leistung, Lerngruppe, Schueler } from '../src/daten/modell'

const e = (id: string, l: string, s: string, x: object) => ({ typ: 'eintrag', id, geaendert: 1, leistungId: l, schuelerId: s, status: 'gewertet', kommentar: '', ...x })
const l = (id: string, titel: string, datum: string, x: object) => ({ typ: 'leistung', id, geaendert: 1, lerngruppeId: 'g', kategorieId: 'k', titel, datum, halbjahr: 1, art: 'punkte', maxPunkte: 100, gewicht: 1, geplant: false, quelle: '', notiz: '', ...x })
const s = (id: string, vorname: string, nachname: string) => ({ typ: 'schueler', id, geaendert: 1, lerngruppeId: 'g', vorname, nachname, notiz: 'GEHEIM' })
const raster = { name: 'R', bereiche: [{ id: 'fach', name: 'Fach', prozent: 100 }], kriterien: [{ id: 'a', titel: 'Inhalt', bereich: 'fach', gewicht: 1, stufen: [] }] }
const daten = [
  { typ: 'schuljahr', id: 'j', geaendert: 1, name: '2026/27', beginn: '2026-08-01', notenschlussHJ1: '2027-01-08' },
  { typ: 'lerngruppe', id: 'g', geaendert: 1, schuljahrId: 'j', name: 'HBF', fach: 'MINT', farbe: 'blau', skala: 'note1bis6', tendenz: 0.25, rundungsgrenze: 0.5, leereKategorienUmverteilen: true, jahresnoteAusBeidenHalbjahren: true },
  { typ: 'kategorie', id: 'k', geaendert: 1, lerngruppeId: 'g', name: 'Sonstige Leistungen', gewicht: 1, sortierung: 0 },
  s('a', 'Anna', 'Bauer'), s('b', 'Çağla', 'Yıldız'),
  l('1', 'Lernaufgabe 1', '2026-08-24', {}), l('2', '🎙️ Podcast', '2026-09-14', { art: 'raster', raster, gewicht: 2 }), l('3', 'Geplant', '2026-12-30', { geplant: true }),
  e('e1', '1', 'a', { punkte: 93.75, kommentar: 'Inhalt 4/4\nSehr gut 👍' }), e('e2', '1', 'b', { status: 'unentschuldigt', kommentar: 'Keine Abgabe' }),
  e('e3', '2', 'a', { wert: 2, rasterWahl: [1] }), e('e4', '2', 'b', { status: 'fehlt' }),
]
const q = new Abfragen(daten as unknown as Datensatz[], 1)
const lg = q.get<Lerngruppe>('g')!
const [anna, cagla] = ['a', 'b'].map((i) => q.get<Schueler>(i)!)
const alles = { begruendungen: true, gesamt: true }

describe('PDF-Export', () => {
  it('Notenblatt mit Punkten, Stufen und Kommentar, ohne private Notiz und Geplantes', () => {
    const b = notenblatt(q, lg, anna, 1, alles, '2026-12-27')
    expect(b).toMatchObject({ name: 'Anna Bauer', untertitel: 'HBF · MINT · 1. Halbjahr · 2026/27', stand: '27.12.2026', zwischenstand: true })
    expect(b.kategorien[0].zeilen).toMatchObject([
      { datum: '24.08.2026', titel: 'Lernaufgabe 1', ergebnis: '93,75 von 100 P.', details: ['Inhalt 4/4\nSehr gut'] },
      { titel: 'Podcast', gewicht: 'zählt ×2', ergebnis: '', note: { text: '2' }, details: ['Inhalt: Gut'] }])
    expect(b.noten.at(-1)).toMatchObject({ titel: 'Note 1. Halbjahr', note: { wert: q.ergebnis(lg, anna, 1).zeugnisnote } })
    expect(JSON.stringify(b)).not.toContain('GEHEIM')
  })
  it('NF6 zählt, entschuldigt zählt nicht, Schalter lassen Texte und Gesamtnote weg', () => {
    const z = notenblatt(q, lg, cagla, 1, alles, '2027-02-01')
    expect(z.zwischenstand).toBe(false)
    expect(z.kategorien[0].zeilen.map((x) => x.note)).toEqual([{ text: 'NF6', wert: 6 }, { text: 'entsch.', wert: undefined }])
    const ohne = notenblatt(q, lg, cagla, 1, { begruendungen: false, gesamt: false })
    expect(ohne.noten).toEqual([])
    expect(JSON.stringify(ohne)).not.toContain('Keine Abgabe')
  })
  it('Klassenliste: Spalten je Kategorie, Schnitt und Note', () => {
    const k = klassenliste(q, lg, [anna, cagla], 1, '2026-12-27')
    expect(k.spalten.map((x) => x.titel)).toEqual(['Lernaufgabe 1', 'Podcast', 'Schnitt Sonstige Leistungen', 'Schnitt gesamt', 'Note 1. Halbjahr'])
    expect(k.zeilen[1]).toMatchObject({ name: 'Yıldız, Çağla', noten: [{ text: 'NF6' }, { text: 'entsch.' }, { text: '6,00' }, { text: '6,00' }, { text: '6' }] })
    expect(klassenliste(q, lg, [anna], 2).spalten.map((x) => x.titel)).toEqual(['Note 1. Halbjahr', 'Schnitt gesamt', 'Jahresnote'])
  })
  it('ausgefülltes Raster: gewählte Stufe, Teamwerte, abweichende Note, nur für Bewertete', () => {
    const l2 = q.get<Leistung>('2')!
    expect([anna, cagla].map((s) => hatRaster(q, l2, s))).toEqual([true, false])
    const b = rasterblatt(q, lg, l2, anna, { note: true, kommentar: true })
    expect(b).toMatchObject({ name: 'Anna Bauer', leistung: 'Podcast', untertitel: 'HBF · MINT · 14.09.2026', note: { text: '2' }, hinweise: [] })
    expect(b.bereiche[0].kriterien[0]).toMatchObject({ titel: 'Inhalt', anteil: '100,0 %', gewaehlt: 1 })
    expect(rasterblatt(q, lg, l2, anna, { note: false, kommentar: false }).note).toBeUndefined()
    const mitTeam = { ...l2, teams: [{ id: 't', name: 'Team 1', mitglieder: ['a', 'b'], rasterNr: 0, wahl: [4], punkte: [] }] }
    const q2 = new Abfragen([...daten.filter((d) => d.id !== '2' && d.id !== 'e4' && d.id !== 'e3'), mitTeam, e('e4', '2', 'b', { wert: 4, kommentar: 'mit Kolloquium' })] as unknown as Datensatz[], 1)
    const c = rasterblatt(q2, lg, mitTeam, cagla, { note: true, kommentar: true })
    expect(c.bereiche[0].kriterien[0].gewaehlt).toBe(4)
    expect(c.hinweise).toEqual(['Aus den Stufen berechnet: 5. Die Note wurde abweichend davon festgelegt.'])
    expect(c.kommentar).toBe('mit Kolloquium')
    expect(JSON.stringify(c)).not.toContain('Anna')
  })
  it('Zeichen und Dateinamen', () => {
    expect(druckbar('Quellen: „SAP“ – 27,25 € ✓')).toBe('Quellen: „SAP“ – 27,25 €')
    expect(dateiname('Notenblatt', '7b/8', 'Çağla Yıldız')).toBe('Notenblatt 7b 8 Çağla Yıldız.pdf')
  })
  it('zeichnet gültige PDFs, auch mit vielen Schülern und Spalten', async () => {
    vi.stubGlobal('fetch', async (u: string) => new Response(readFileSync(new URL('..' + u, import.meta.url))))
    const pdf = await import('../src/ui/pdf')
    const viele = Array.from({ length: 28 }, (_, i) => ({ ...(i % 2 ? anna : cagla) }))
    const blatt = notenblatt(q, lg, anna, 1, alles)
    blatt.kategorien[0].zeilen = Array.from({ length: 22 }, (_, i) => ({ ...blatt.kategorien[0].zeilen[i % 2], details: ['Alle Themen vollständig und klar, vier Branchen mit Beispielen. Fast fehlerfrei. Quellen: drei konkrete Links, aber alle von SAP.'] }))
    const liste = klassenliste(q, lg, viele, 1)
    const breit = { ...liste, spalten: Array.from({ length: 30 }, (_, i) => ({ ...liste.spalten[i % 5], titel: i % 5 ? liste.spalten[i % 5].titel : 'Lernaufgabe 1 Wirtschaftslexikon mit sehr langem Titel' })), zeilen: liste.zeilen.map((z) => ({ ...z, noten: Array.from({ length: 30 }, (_, i) => z.noten[i % 5]) })), schnitt: Array.from({ length: 30 }, (_, i) => liste.schnitt[i % 5]) }
    for (const [name, b, seiten] of [
      ['blatt', await pdf.notenblaetterPdf([blatt, notenblatt(q, lg, cagla, 1, alles)], 'note1bis6', '#0a84ff'), 3],
      ['liste', await pdf.klassenlistePdf(liste, 'note1bis6', '#0a84ff'), 1],
      ['breit', await pdf.klassenlistePdf(breit, 'note1bis6', '#0a84ff'), 2],
    ] as const) {
      const roh = Buffer.from(await b.arrayBuffer())
      if (process.env.PDF_ORDNER) writeFileSync(`${process.env.PDF_ORDNER}/${name}.pdf`, roh)
      expect(roh.subarray(0, 5).toString()).toBe('%PDF-')
      expect(roh.toString('latin1').match(/\/Type \/Page\b(?!s)/g)?.length).toBe(seiten)
    }
    // Raster: üblicher Umfang passt auf eine Seite, sehr lange laufen weiter
    const rb = rasterblatt(q, lg, q.get<Leistung>('2')!, anna, { note: true, kommentar: true })
    const satz = ['Alle Inhalte sind fachlich richtig, vollständig und mit eigenen Beispielen erklärt.', 'Die Inhalte sind richtig, kleine Lücken.', 'Im Wesentlichen richtig, einzelne Fehler oder Lücken.', 'Mehrere Fehler, Kern noch erkennbar.', 'Viele Fehler, Zusammenhang kaum erkennbar.', 'Keine verwertbare Leistung.']
    const gross = (n: number) => ({ ...rb, kommentar: 'Starker Vortrag, Quellen bitte genauer angeben.', bereiche: ['Fachkompetenz', 'Methodenkompetenz'].map((name) => ({ name, anteil: '50 %', kriterien: Array.from({ length: n }, (_, i) => ({ titel: `Kriterium ${i + 1} mit Namen`, anteil: '12,5 %', stufen: satz, gewaehlt: i % 6, punkte: '' })) })) })
    const seiten = async (b: Blob) => Buffer.from(await b.arrayBuffer()).toString('latin1').match(/\/Type \/Page\b(?!s)/g)?.length
    const zusammen = await pdf.rasterPdf([gross(4), gross(12), rb], 'note1bis6', '#0a84ff', false)
    expect(zusammen).toHaveLength(1)
    if (process.env.PDF_ORDNER) writeFileSync(`${process.env.PDF_ORDNER}/raster.pdf`, Buffer.from(await zusammen[0].arrayBuffer()))
    const je = await pdf.rasterPdf([gross(4), gross(12), rb], 'note1bis6', '#0a84ff', true)
    const [a, b, c] = await Promise.all(je.map(seiten))
    expect([a, c]).toEqual([1, 1])
    expect(b).toBeGreaterThan(1)
    const zip = Buffer.from(await (await pdf.alsZip([new File(['x'], 'A.pdf'), new File(['y'], 'A.pdf')])).arrayBuffer()).toString('latin1')
    expect(zip).toContain('A (2).pdf')
    vi.unstubAllGlobals()
  })
})
