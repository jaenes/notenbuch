import { describe, expect, it } from 'vitest'
import { kiLesen } from '../src/kern/ki'
import { kiDatensaetze, kiPlanen, kiPrompt, kiUebersicht, schuelerFinden } from '../src/daten/ki'
import { Abfragen } from '../src/daten/abfragen'
import { standardRegeln } from '../src/kern/notenformat'
import { standardSchluessel } from '../src/kern/schluessel'
import type { Datensatz, Eintrag } from '../src/daten/modell'

const b = { geaendert: 1 }
const L = { ...b, typ: 'leistung', lerngruppeId: 'g', halbjahr: 1, gewicht: 1, geplant: false, quelle: '', notiz: '', maxPunkte: 0, datum: '2026-11-01' }
const daten = (extra: object[] = []) => new Abfragen([
  { ...b, typ: 'schuljahr', id: 'j', name: '26/27', beginn: '2026-08-01', notenschlussHJ1: '2099-01-20' },
  { ...b, typ: 'lerngruppe', id: 'g', schuljahrId: 'j', name: '7b', fach: 'Mathe', farbe: 'blau', ...standardRegeln, jahresnoteAusBeidenHalbjahren: false },
  { ...b, typ: 'kategorie', id: 'ka', lerngruppeId: 'g', name: 'Klassenarbeiten', gewicht: 50, sortierung: 0 },
  { ...b, typ: 'kategorie', id: 'so', lerngruppeId: 'g', name: 'Sonstige Leistungen', gewicht: 50, sortierung: 1 },
  ...[['s1', 'Anna', 'Bauer'], ['s2', 'Clara', 'Diaz'], ['s3', 'Clara', 'Engel'], ['s4', 'Jürgen', 'Groß']].map(([id, vorname, nachname]) => ({ ...b, typ: 'schueler', id, lerngruppeId: 'g', vorname, nachname, notiz: '' })),
  { ...L, id: 'n', titel: 'Mündlich', art: 'note', kategorieId: 'so' },
  { ...L, id: 'p', titel: '1. Klassenarbeit', art: 'punkte', maxPunkte: 50, kategorieId: 'ka', schluessel: standardSchluessel(standardRegeln) },
  { ...L, id: 'h', titel: 'Brüche', art: 'help', kategorieId: 'so' },
  { ...L, id: 'r', titel: 'Vortrag', art: 'raster', kategorieId: 'so', raster: { name: 'R', bereiche: [{ id: 'f', name: 'F', prozent: 100 }], kriterien: [{ id: 'k1', titel: 'Inhalt', bereich: 'f', gewicht: 1, stufen: [] }, { id: 'k2', titel: 'Sprache', bereich: 'f', gewicht: 1, stufen: [] }] } },
  ...extra,
] as unknown as Datensatz[], 1)
const E = (leistungId: string, schuelerId: string, x: object) => ({ ...b, typ: 'eintrag', id: `e-${leistungId}-${schuelerId}`, leistungId, schuelerId, status: 'gewertet', kommentar: '', ...x })
const plan = (titel: string | object, eintraege: object[], q = daten()) => {
  const r = kiLesen(JSON.stringify({ lerngruppe: '7b', leistung: typeof titel === 'string' ? { titel } : titel, eintraege }))
  if (!r.ok) throw new Error(r.fehler)
  return kiPlanen(r.auftraege[0], q)
}

describe('KI-Schnittstelle', () => {
  it('liest JSON mit Text drumherum und meldet Unbrauchbares', () => {
    const r = kiLesen('Gern!\n```json\n{"lerngruppe":"7b","leistung":{"titel":"X"},"eintraege":[{"schueler":"Anna","note":2}]}\n```\nFertig.')
    expect(r.ok && r.auftraege[0].eintraege[0]).toEqual({ schueler: 'Anna', note: '2' })
    expect(kiLesen('nichts').ok).toBe(false)
    expect(kiLesen('{"leistung":{"titel":"X"},"eintraege":[]}').ok).toBe(false)
    expect(kiLesen('{"leistung":{"titel":"X","datum":"2026-02-31"},"eintraege":[{"schueler":"A","note":1}]}').ok).toBe(false)
  })
  it('ordnet nur eindeutige Namen zu', () => {
    const s = daten().schueler('g')
    const f = (n: string) => schuelerFinden(n, s)?.id
    expect([f('Anna'), f('Clara D.'), f('Engel, Clara'), f('C. Engel'), f('Juergen'), f('jurgen gross'), f('Nr. 2'), f('2')]).toEqual(['s1', 's2', 's3', 's3', undefined, 's4', 's2', 's2'])
    expect([f('Clara'), f('C'), f('Ann'), f('99'), f('')]).toEqual([undefined, undefined, undefined, undefined, undefined])
  })
  it('Noten, Fehlen, Nachtermin und Überschreiben', () => {
    const q = daten([E('n', 's1', { wert: 3 }), E('n', 's2', { status: 'fehlt' }), E('n', 's3', { wert: 2 })])
    const p = plan('mündlich', [{ schueler: 'Anna', note: '2+' }, { schueler: 'Clara D', note: '4' }, { schueler: 'Clara E', note: '2' }, { schueler: 'Jürgen', status: 'entschuldigt' }], q)
    expect(p.zeilen.map((z) => z.art)).toEqual(['ersetzt', 'neu', 'gleich', 'neu'])
    expect(p.zeilen[1].neu).toMatchObject({ status: 'gewertet', wert: 4, nachtermin: true })
    expect(kiDatensaetze(p, false, q).schreiben.map((d) => (d as Eintrag).schuelerId)).toEqual(['s2', 's4'])
    const m = kiDatensaetze(p, true, q)
    expect(m.schreiben[0]).toMatchObject({ id: 'e-n-s1', wert: 1.75 })
    expect(m.vorher.map((d) => d.id)).toEqual(['e-n-s1', 'e-n-s2'])
    expect(m.neueIds).toHaveLength(1)
  })
  it('passt die Angabe nicht zur Leistung, wird nichts übernommen', () => {
    expect(plan('1. Klassenarbeit', [{ schueler: 'Anna', note: '2' }, { schueler: 'Nr. 2', punkte: 51 }, { schueler: 'Nr. 3', punkte: '41,5' }]).zeilen.map((z) => z.art)).toEqual(['fehler', 'fehler', 'neu'])
    expect(plan('Mündlich', [{ schueler: 'Anna', note: '7' }, { schueler: 'Anna', note: '2', punkte: 3 }, { schueler: 'Nr. 2', note: '1' }, { schueler: 'Clara Diaz', note: '2' }]).zeilen.map((z) => z.art)).toEqual(['fehler', 'fehler', 'neu', 'fehler'])
  })
  it('HeLP-Plan hält sich an die Regeln', () => {
    const q = daten([E('h', 's1', { versuche: [{ niveau: 'C', datum: '2026-11-01', ergebnis: 'nicht' }] }), E('h', 's2', { versuche: [{ niveau: 'B', datum: '2026-11-01', ergebnis: 'offen' }] })])
    const p = plan('Brüche', [{ schueler: 'Anna', versuch: { niveau: 'B', ergebnis: 'bestanden' } }, { schueler: 'Nr. 2', versuch: { niveau: 'B', ergebnis: 'bestanden' }, zusaetze: ['Heft', 'Übungsplattform'] }, { schueler: 'Nr. 3', note: '2' }], q)
    expect(p.zeilen.map((z) => z.art)).toEqual(['fehler', 'neu', 'fehler'])
    expect(p.zeilen[1].neu!.versuche).toEqual([{ niveau: 'B', datum: '2026-11-01', ergebnis: 'bestanden' }])
    expect(p.zeilen[1].textNeu).toContain('2-')
    expect(plan('Brüche', [{ schueler: 'Anna', versuch: { niveau: 'C', ergebnis: 'nicht', datum: '2026-11-01' } }], q).zeilen[0].art).toBe('gleich')
  })
  it('Könnensnachweis ohne Datum bekommt kein erfundenes', () => {
    const p = plan('Brüche', [{ schueler: 'Anna', versuche: [{ niveau: 'B', ergebnis: 'nicht', datum: '11.12.2026' }, { niveau: 'A', ergebnis: 'nicht', datum: 'unbekannt' }] }])
    expect(p.zeilen[0].neu!.versuche!.map((v) => v.datum)).toEqual(['2026-12-11', ''])
  })
  it('Raster', () => {
    const p = plan('Vortrag', [{ schueler: 'Anna', raster: { inhalt: 2, Sprache: 'befriedigend' } }, { schueler: 'Nr. 2', raster: { Tempo: 1 } }])
    expect(p.zeilen[0].neu).toMatchObject({ rasterWahl: [1, 2], wert: 2.5 })
    expect(p.zeilen[1].art).toBe('fehler')
  })
  it('legt neue Leistungen nur auf Ansage an', () => {
    expect(plan('Test 5', [{ schueler: 'Anna', note: '2' }]).fehler).toContain('gibt es in 7b nicht')
    const p = plan({ titel: '2. Klassenarbeit', neu: true, maxPunkte: 40 }, [{ schueler: 'Anna', punkte: 40 }])
    expect(p.kategorie?.id).toBe('ka')
    const d = kiDatensaetze(p, false, daten()).schreiben
    expect(d).toHaveLength(2)
    expect((d[1] as Eintrag).leistungId).toBe(d[0].id)
    expect(d[0].id).not.toBe('neu')
  })
  it('gibt der KI keine Schülernamen', () => {
    const q = daten([E('n', 's1', { wert: 3, kommentar: 'geheim' })])
    const t = JSON.stringify(kiUebersicht(q)) + kiPrompt(q, q.get('g'))
    for (const s of ['Anna', 'Bauer', 'Diaz', 'Engel', 'Jürgen', 'geheim']) expect(t).not.toContain(s)
  })
})
