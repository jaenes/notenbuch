import { describe, expect, it } from 'vitest'
import { IQB_SPRACHE, artAusName, bandbreiteHinweise, inhaltArten, inhaltTeile, rasterQuellen, teilAendern, kursarbeitRaster, teilnotenFehler } from '../src/kern/kursarbeit'
import { anteile, gewichtEinheiten, gewichtSetzen, kurzTitel, mitTeilnoten, rasterNote, stufeVon, teilSpalten, teilWert, teilnotenGesamt, vollstaendig, type RasterDef } from '../src/kern/raster'

const r = kursarbeitRaster('Englisch')
const inhalt = (...p: (number | null)[]) => [...Array(6).fill(null), ...p]
const stufen = (sprache: number[], p: (number | null)[], skala: 'punkte15' | 'note1bis6' = 'punkte15') => [...sprache, ...p.map((x) => (x == null ? null : stufeVon(x, skala)))]

describe('Kursarbeit Sprache + Inhalt', () => {
  it('Aufbau: 60 : 40, die drei IQB-Kategorien gleich, Fach bestimmt die Namen', () => {
    const a = anteile(r)
    expect([0, 2, 4].map((i) => Math.round(a[i] + a[i + 1]))).toEqual([20, 20, 20])
    expect(a.slice(6).reduce((x, y) => x + y)).toBeCloseTo(40)
    expect(kursarbeitRaster('Französisch').kriterien.slice(6).map((k) => k.titel)).toEqual(['Résumé', 'Analyse', 'Commentaire'])
    expect(IQB_SPRACHE.kriterien.every((k) => k.stufen.length === 6 && k.stufen.every(Boolean))).toBe(true)
  })
  it('rechnet mit ungerundeten Teilnoten', () => {
    // Sprache 11, Inhalt (9 + 6 + 13) / 3 = 9,33 → 10,33
    const w = stufen([1, 1, 1, 1, 1, 1], [9, 6, 13])
    const g = teilnotenGesamt(r, w, 'punkte15', inhalt(9, 6, 13))
    expect(g.teile.map((t) => Math.round(t.wert! * 100) / 100)).toEqual([11, 9.33])
    expect(g.note).toBe(10)
    expect(vollstaendig(r, w)).toBe(true)
    const gew: RasterDef = { ...r, kriterien: r.kriterien.map((k) => (k.titel === 'Comment' ? { ...k, gewicht: 2 } : k)) }
    expect(teilnotenGesamt(gew, w, 'punkte15', inhalt(9, 6, 13)).teile[1].wert).toBe(10.25)
  })
  it('genau ,5 wird aufgerundet, auch bei Rechenungenauigkeit', () => {
    // 0,6 · 8 + 0,4 · 9,25 = 8,5
    const vier: RasterDef = { ...r, kriterien: [...r.kriterien, { ...r.kriterien[6], id: 'x', titel: 'X' }] }
    expect(rasterNote(vier, stufen([2, 2, 2, 2, 2, 2], [9, 9, 9, 10]), 'punkte15', inhalt(9, 9, 9, 10))).toBe(9)
  })
  it('fehlende Teilnoten verschieben das Verhältnis 60 : 40 nicht', () => {
    const g = teilnotenGesamt(r, stufen([1, 1, 1, 1, 1, 1], [1, null, null]), 'punkte15', inhalt(1, null, null))
    expect(g.note).toBe(7) // 0,6 · 11 + 0,4 · 1
    expect(g.teile[1].offen).toBe(2)
    expect(rasterNote(r, [], 'punkte15')).toBeUndefined()
  })
  it('Sperrklausel: 0 Punkte in einem Bereich, erst wenn er fertig bewertet ist, und abschaltbar', () => {
    const s = [0, 0, 0, 0, 0, 0]
    expect(teilnotenGesamt(r, stufen(s, [0, 0, 0]), 'punkte15', inhalt(0, 0, 0))).toMatchObject({ note: 3, gekappt: true })
    expect(teilnotenGesamt(r, stufen(s, [0, null, null]), 'punkte15', inhalt(0))).toMatchObject({ note: 8, gekappt: false })
    expect(teilnotenGesamt({ ...r, sperrklausel: false }, stufen(s, [0, 0, 0]), 'punkte15', inhalt(0, 0, 0)).note).toBe(8)
  })
  it('Noten 1–6 mit Tendenz', () => {
    expect(rasterNote(r, stufen([1, 1, 1, 1, 1, 1], [1.75, 2.25, 3.5], 'note1bis6'), 'note1bis6', inhalt(1.75, 2.25, 3.5))).toBe(2.2)
  })
  it('Stufe aus der Teilnote', () => {
    expect([15, 13, 12, 7, 4, 1, 0].map((p) => stufeVon(p, 'punkte15'))).toEqual([0, 0, 1, 2, 3, 4, 5])
    expect([0.75, 2, 2.25, 6].map((p) => stufeVon(p, 'note1bis6'))).toEqual([0, 1, 1, 5])
  })
  it('Hinweis zur Bandbreite und Prüfung der Namen', () => {
    expect(bandbreiteHinweise(r, [4, 1, 2, 1, 0, 0])).toHaveLength(1)
    expect(bandbreiteHinweise(r, [4, 4, 2, 1])).toHaveLength(0)
    expect(teilnotenFehler(r)).toBeUndefined()
    expect(teilnotenFehler({ ...r, kriterien: r.kriterien.map((k) => (k.frei ? { ...k, titel: 'A' } : k)) })).toMatch(/gleich/)
  })
  it('Spalten zum Vergleichen: Bereiche, IQB-Kategorien und Teilnoten', () => {
    const sp = teilSpalten(r)
    expect(sp.map((x) => `${x.titel} ${Math.round(x.anteil)}`)).toEqual(['Sprache 60', 'Lexik 20', 'Grammatik 20', 'Textgestaltung 20', 'Inhalt 40', 'Summary 13', 'Analysis 13', 'Comment 13'])
    const w = stufen([0, 1, 2, 2, 1, 1], [9, null, 13])
    const wert = (i: number) => teilWert(r, sp[i].kriterien, w, 'punkte15', inhalt(9, null, 13))
    expect(wert(1)).toEqual({ wert: 12.5, offen: 0 })
    expect(wert(4)).toEqual({ wert: 11, offen: 1 })
    expect(wert(6)).toEqual({ wert: undefined, offen: 1 })
    expect(teilSpalten({ ...r, kriterien: r.kriterien.map((k) => (k.titel === 'Summary' ? { ...k, gewicht: 0 } : k)) }).some((x) => x.titel === 'Summary')).toBe(false)
  })
  describe('Inhaltsraster', () => {
    const ids = inhaltTeile(r).map((x) => x.id)
    const mit = (arten: (Parameters<typeof teilAendern>[2]['art'])[], basis = r) => arten.reduce((x, art, i) => teilAendern(x, ids[i], { art }), basis)
    it('passendes Raster zum Namen', () => {
      expect(['Summary', 'Analysis', 'Comment', 'Discussion', 'Mediation', 'Creative Writing', 'Résumé', 'Commentaire', 'Listening Comprehension', 'Compréhension orale', 'Vokabeln'].map(artAusName))
        .toEqual(['verstehen', 'analyse', 'stellung', 'stellung', 'mediation', 'kreativ', 'verstehen', 'stellung', undefined, undefined, undefined])
    })
    it('jede Art hat vollständige Stufen, die Teilnote behält Platz und Gewicht', () => {
      for (const [art] of inhaltArten('Englisch')) {
        const x = teilAendern(teilAendern(r, ids[1], { gewicht: 2 }), ids[1], { art })
        expect(x.kriterien.every((k) => k.frei || (k.stufen.length === 6 && k.stufen.every(Boolean)))).toBe(true)
        expect(inhaltTeile(x).map((t) => [t.name, t.gewicht])).toEqual([['Summary', 1], ['Analysis', 2], ['Comment', 1]])
        expect(teilSpalten(x).slice(4).map((s) => `${s.titel} ${Math.round(s.anteil)}`)).toEqual(['Inhalt 40', 'Summary 10', 'Analysis 20', 'Comment 10'])
        expect(new Set(x.kriterien.map((k) => k.id)).size).toBe(x.kriterien.length)
        expect(teilAendern(x, ids[1], { art: undefined }).kriterien.map((k) => [k.id, k.titel, k.gewicht])).toEqual(teilAendern(r, ids[1], { gewicht: 2 }).kriterien.map((k) => [k.id, k.titel, k.gewicht]))
      }
    })
    it('rechnet die Teilnote aus den Kriterien, eine Lücke verschiebt die Gewichte der Teilnoten nicht', () => {
      const x = mit(['verstehen', 'analyse', 'stellung'])
      expect(mitTeilnoten(x)).toBe(true)
      expect(x.kriterien).toHaveLength(6 + 3 + 4 + 4)
      const s = [1, 1, 1, 1, 1, 1] // 11 Punkte
      const voll = teilnotenGesamt(x, [...s, 1, 1, 1, 2, 2, 2, 2, 0, 0, 0, 0], 'punkte15')
      expect(voll.teile[1].wert).toBeCloseTo((11 + 8 + 14) / 3)
      const luecke = teilnotenGesamt(x, [...s, 1, 1, 1, 2, null, null, null, 0, 0, 0, 0], 'punkte15')
      expect(luecke.teile[1].wert).toBeCloseTo((11 + 8 + 14) / 3)
      expect(luecke.teile[1].offen).toBe(3)
      const nix = teilnotenGesamt(x, [...s, 1, 1, 1, null, null, null, null, 0, 0, 0, 0], 'punkte15')
      expect(nix.teile[1].wert).toBeCloseTo((11 + 14) / 2)
      expect(rasterNote(x, [...s, 1, 1, 1, 2, 2, 2, 2, 0, 0, 0, 0], 'note1bis6')).toBe(2)
    })
    it('mischt Raster und direkt eingetragene Noten', () => {
      const x = mit([undefined, 'analyse'])
      const w = [1, 1, 1, 1, 1, 1, stufeVon(9, 'punkte15'), 1, 1, 1, 1, stufeVon(13, 'punkte15')]
      expect(teilnotenGesamt(x, w, 'punkte15', [...Array(6).fill(null), 9, 12, 12, 10, 10, 13]).teile[1].wert).toBeCloseTo((9 + 11 + 13) / 3)
    })
    it('Umbenennen zieht die Titel mit, Discussion verlangt Pro und Contra', () => {
      const x = teilAendern(mit([undefined, undefined, 'stellung']), ids[2], { name: 'Discussion' })
      expect(x.kriterien[8]).toMatchObject({ titel: 'Discussion: Aufgabenerfüllung (Pro und Contra abgewogen)' })
      expect(kurzTitel(x.kriterien[9])).toBe('Argumentation')
      expect(mit([undefined, undefined, 'stellung']).kriterien[8].titel).toBe('Comment: Aufgabenerfüllung')
      expect(teilnotenFehler(teilAendern(x, ids[2], { name: 'summary' }))).toMatch(/gleich/)
      expect(teilnotenFehler(teilAendern(x, ids[2], { name: ' ' }))).toMatch(/benennen/)
    })
    it('Gewichtung: Kriterien einer Teilnote nur zusammen', () => {
      const x = mit(['verstehen'])
      const e = gewichtEinheiten(x, 'inhalt')
      expect(e.map((y) => [y.titel, y.gewicht])).toEqual([['Summary', 1], ['Analysis', 1], ['Comment', 1]])
      expect(gewichtEinheiten(gewichtSetzen(x, e[0].stellen, 2), 'inhalt')[0].gewicht).toBe(2)
      expect(gewichtEinheiten(gewichtSetzen(gewichtSetzen(x, e[0].stellen, 0), e[0].stellen, 1), 'inhalt')[0].gewicht).toBe(1)
    })
    it('nennt die Quellen, auch nach dem Umbenennen von Kriterien', () => {
      expect(rasterQuellen(r).map((q) => [q.zeichen, q.bereiche])).toEqual([['¹', ['sprache']]])
      expect(rasterQuellen(mit(['verstehen'])).map((q) => [q.zeichen, q.bereiche, /inhaltlichen/.test(q.text)])).toEqual([['¹', ['sprache'], false], ['²', ['inhalt'], true]])
      expect(rasterQuellen({ ...IQB_SPRACHE, name: 'Meins', kriterien: IQB_SPRACHE.kriterien.map((k) => ({ ...k, titel: 'X' })) })).toHaveLength(1)
      expect(rasterQuellen({ name: 'A', bereiche: [], kriterien: [{ id: 'k1', titel: 'A', bereich: 'b', gewicht: 1, stufen: [] }] })).toEqual([])
    })
  })
})
