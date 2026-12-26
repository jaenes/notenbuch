import { describe, expect, it } from 'vitest'
import { anteile, ausMethodenbox, bereichProzentSetzen, gewichteAus, gewichtungGueltig, gleicheGewichte, offeneKriterien, rasterAusJson, rasterNote, textZuB64url, uebergabeLesen, uebergabeNote, type RasterDef } from '../src/kern/raster'

const r: RasterDef = {
  name: 'Test',
  bereiche: [{ id: 'fach', name: 'Fach', prozent: 75 }, { id: 'methode', name: 'Methode', prozent: 25 }],
  kriterien: [
    { id: 'a', titel: 'A', bereich: 'fach', gewicht: 2, stufen: [] },
    { id: 'b', titel: 'B', bereich: 'fach', gewicht: 1, stufen: [] },
    { id: 'c', titel: 'C', bereich: 'methode', gewicht: 1, stufen: [] },
  ],
}

describe('Raster-Note', () => {
  it('Anteile wie in der Methodenbox', () => {
    expect(anteile(r)).toEqual([50, 25, 25])
  })
  it('1–6: gewichteter Durchschnitt der Stufen', () => {
    expect(rasterNote(r, [0, 2, 3], 'note1bis6')).toBe(2.25) // 1·50 + 3·25 + 4·25 = 225 / 100
  })
  it('offene Kriterien werden herausgerechnet', () => {
    expect(rasterNote(r, [1, null, null], 'note1bis6')).toBe(2)
    expect(rasterNote(r, [null, null, null], 'note1bis6')).toBeUndefined()
  })
  it('Notenpunkte: Mitte der Stufe bzw. genaue Punkte, ganze Punkte', () => {
    expect(rasterNote(r, [0, 0, 0], 'punkte15')).toBe(14)
    expect(rasterNote(r, [0, 1, 5], 'punkte15', [15, null, null])).toBe(10) // 15·50 + 11·25 + 0 = 1025 → 10,25
  })
})

describe('Methodenbox-Raster', () => {
  it('löst Fachkompetenz-Bausteine auf und ergänzt Quellen', () => {
    const fach = [{ id: 'f-a', titel: 'Anwendung', stufen: ['1', '2', '3', '4', '5', '6'] }, { id: 'f-quellen', titel: 'Quellen', stufen: [] }]
    const d = ausMethodenbox({ id: 'podcast', titel: 'Podcast', icon: '🎙️', raster: { gewichte: { fach: 75, methode: 25 }, kriterien: [{ ref: 'f-a', gewicht: 1 }, { bereich: 'methode', titel: 'Technik', gewicht: 1, stufen: ['x'] }] } }, fach)!
    expect(d.name).toBe('🎙️ Podcast')
    expect(d.kriterien.map((k) => [k.titel, k.bereich])).toEqual([['Anwendung', 'fach'], ['Technik', 'methode'], ['Quellen', 'fach']])
    expect(d.kriterien[1].stufen).toEqual(['x', '', '', '', '', ''])
    expect(anteile(d)).toEqual([37.5, 25, 37.5])
  })
})

describe('JSON-Import', () => {
  it('liest KI-Antwort mit Text drumherum', () => {
    const e = rasterAusJson('Hier ist dein Raster:\n```json\n{"name":"Präsi","bereiche":[{"id":"fach","name":"Fachkompetenz","prozent":60},{"id":"methode","name":"Methodenkompetenz","prozent":40}],"kriterien":[{"titel":"Inhalt","bereich":"fach","gewicht":2,"stufen":["a","b","c","d","e","f"]},{"titel":"Vortrag","bereich":"Methodenkompetenz","stufen":["a"]}]}\n```\nViel Erfolg!')
    expect(e.ok).toBe(true)
    if (!e.ok) return
    expect(e.raster[0].kriterien[1].bereich).toBe('methode')
    expect(e.raster[0].kriterien[1].gewicht).toBe(1)
    expect(e.raster[0].kriterien[1].stufen).toHaveLength(6)
  })
  it('Methodenbox-Schreibweise mit gewichte', () => {
    const e = rasterAusJson('{"titel":"X","gewichte":{"fach":75,"methode":25},"kriterien":[{"titel":"A","bereich":"fach"},{"titel":"B","bereich":"methode"}]}')
    expect(e.ok && e.raster[0].bereiche.map((b) => b.name)).toEqual(['Fachkompetenz', 'Methodenkompetenz'])
  })
  it('verständliche Fehler', () => {
    expect(rasterAusJson('kein json')).toEqual({ ok: false, fehler: 'Kein JSON gefunden.' })
    const e = rasterAusJson('{"name":"X","bereiche":[{"id":"a","prozent":50}],"kriterien":[{"titel":"A","bereich":"a"}]}')
    expect(e.ok ? '' : e.fehler).toContain('50 % statt 100 %')
  })
})

describe('Übergabe aus der Methodenbox', () => {
  const daten = {
    v: 1, quelle: 'methodenbox', methode: 'Podcast', gruppe: '11b', skala: 'note',
    raster: { name: 'Podcast', bereiche: r.bereiche, kriterien: r.kriterien.map((k) => ({ ...k, stufen: ['', '', '', '', '', ''] })) },
    personen: [{ name: 'Anna Bauer', wahl: [0, 2, 3], note: 2.5 }, { name: 'Ben Celik', wahl: [1, 1, 9] }, { name: '' }],
  }
  const u = uebergabeLesen(textZuB64url(JSON.stringify(daten)))!
  it('liest Personen, verwirft ungültige Stufen und leere Namen', () => {
    expect(u.personen.map((p) => p.name)).toEqual(['Anna Bauer', 'Ben Celik'])
    expect(u.personen[1].wahl).toEqual([1, 1, null])
  })
  it('nimmt die Note der Methodenbox (Kolloquium), sonst aus den Stufen', () => {
    expect(uebergabeNote(u, u.personen[0], 'note1bis6')).toBe(2.5)
    expect(uebergabeNote(u, u.personen[1], 'note1bis6')).toBe(2)
    expect(uebergabeNote(u, u.personen[0], 'punkte15')).toBe(10) // andere Skala → neu gerechnet: 14·50 + 8·25 + 5·25 = 1025 → 10,25 → 10
  })
  it('kaputter Link → null', () => {
    expect(uebergabeLesen('%%%')).toBeNull()
  })
})

import { ebeneVon, wirksameWahl } from '../src/kern/raster'

describe('Teams', () => {
  const p: RasterDef = {
    name: 'Präsentation',
    bereiche: [{ id: 'fach', name: 'Fach', prozent: 50 }, { id: 'methode', name: 'Methode', prozent: 50 }],
    kriterien: [
      { id: 'i', titel: 'Inhalt', bereich: 'fach', gewicht: 1, stufen: [] },
      { id: 'g', titel: 'Gestaltung', bereich: 'methode', gewicht: 1, stufen: [] },
      { id: 'v', titel: 'Verbales Verhalten', bereich: 'methode', gewicht: 1, stufen: [] },
    ],
  }
  it('erkennt Einzelkriterien am Titel wie die Methodenbox', () => {
    expect(p.kriterien.map(ebeneVon)).toEqual(['gruppe', 'gruppe', 'einzeln'])
    expect(ebeneVon({ titel: 'Inhalt', ebene: 'einzeln' })).toBe('einzeln')
  })
  it('Teamwerte für Teamkriterien, eigene für Einzelkriterien', () => {
    const team = { wahl: [1, 0, 0], punkte: [] } // Teamwert bei „Verbal“ wird ignoriert
    const w = wirksameWahl(p, [null, null, 3], [], team)
    expect(w.wahl).toEqual([1, 0, 3])
    expect(w.art).toEqual(['team', 'team', 'eigen'])
    expect(rasterNote(p, w.wahl, 'note1bis6')).toBe(2.25) // 2·50 + 1·25 + 4·25 = 225
  })
  it('eigene Wahl bei Teamkriterium = Abweichung', () => {
    const w = wirksameWahl(p, [2, null, 1], [], { wahl: [1, 0, null], punkte: [] })
    expect(w.wahl).toEqual([2, 0, 1])
    expect(w.art).toEqual(['abweichend', 'team', 'eigen'])
  })
  it('ohne Team nur eigene Wahl', () => {
    expect(wirksameWahl(p, [0]).wahl).toEqual([0, null, null])
  })
})

describe('Gewichtung anpassen', () => {
  it('zwei Bereiche ergänzen sich auf 100, Werte bleiben zwischen 0 und 100', () => {
    expect(bereichProzentSetzen(r, 0, 60).bereiche.map((b) => b.prozent)).toEqual([60, 40])
    expect(bereichProzentSetzen(r, 1, 33.3).bereiche.map((b) => b.prozent)).toEqual([66.7, 33.3])
    expect(bereichProzentSetzen(r, 0, 120).bereiche.map((b) => b.prozent)).toEqual([100, 0])
    const drei = { ...r, bereiche: [...r.bereiche, { id: 'x', name: 'X', prozent: 0 }] }
    expect(gewichtungGueltig(bereichProzentSetzen(drei, 2, 10))).toBe(false)
  })
  it('Note folgt den neuen Gewichten auf beiden Ebenen', () => {
    expect(rasterNote(r, [0, 2, 4], 'note1bis6')).toBe(2.5)
    expect(rasterNote(bereichProzentSetzen(r, 0, 50), [0, 2, 4], 'note1bis6')).toBe(3.33)
    const gleich = { ...r, kriterien: r.kriterien.map((k) => ({ ...k, gewicht: 1 })) }
    expect(rasterNote(gleich, [0, 2, 4], 'note1bis6')).toBe(2.75)
  })
  it('Gewicht 0 zählt nicht und gilt nicht als offen', () => {
    const ohneB = { ...r, kriterien: r.kriterien.map((k) => (k.id === 'b' ? { ...k, gewicht: 0 } : k)) }
    expect(anteile(ohneB)).toEqual([75, 0, 25])
    expect(offeneKriterien(ohneB, [0, null, 4])).toBe(0)
    expect(offeneKriterien(r, [0, null, 4])).toBe(1)
    expect(gewichtungGueltig({ ...r, kriterien: r.kriterien.map((k) => ({ ...k, gewicht: 0 })) })).toBe(false)
  })
  it('Vorlagengewichte nur bei gleichem Aufbau', () => {
    const anders = bereichProzentSetzen(r, 0, 40)
    expect(gleicheGewichte(anders, r)).toBe(false)
    expect(gleicheGewichte(gewichteAus(anders, r)!, r)).toBe(true)
    expect(gewichteAus(anders, { ...r, kriterien: r.kriterien.slice(1) })).toBeUndefined()
  })
})
