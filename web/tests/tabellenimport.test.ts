import { describe, expect, it } from 'vitest'
import { alsNamenliste, dekodiere, leseTabelle, namenAusTabelle, notenSpalten, spalteLesen } from '../src/kern/tabellenimport'
import { leseCSV, leseZeilen, vorschlag, zuBewertung } from '../src/kern/importe'
import { standardRegeln } from '../src/kern/notenformat'
import { namenLesen } from '../src/daten/klasse'

const namen = (csv: string) => namenAusTabelle(leseTabelle(csv)).map(({ zeile: _, ...n }) => n)

describe('Schülerliste aus CSV', () => {
  it('Untis-Export: Kurzname ist nicht der Nachname', () => {
    const csv = 'name\tlongName\tforeName\tgender\tbirthDate\tklasse.name\tid\nBauAnn\tBauer\tAnna Lena\tw\t01.02.2008\tBF1 WV 26c\t123\nSchPhi\tde Schutter\tPhillip\tm\t01.02.2008\tBF1 WV 26d\t124\n'
    expect(namen(csv)).toEqual([
      { vorname: 'Anna Lena', nachname: 'Bauer', klasse: 'BF1 WV 26c' }, { vorname: 'Phillip', nachname: 'de Schutter', klasse: 'BF1 WV 26d' }])
  })
  it('„Name;Vorname“, voller Name und Umweg über das Textfeld', () => {
    expect(namen('Nr;Name;Vorname\n1;Bauer;Anna\n')).toEqual([{ vorname: 'Anna', nachname: 'Bauer', klasse: undefined }])
    expect(namen('Name\n"Bauer, Anna"\nBen Celik\n')).toMatchObject([{ vorname: 'Anna', nachname: 'Bauer' }, { vorname: 'Ben', nachname: 'Celik' }])
    const t = leseTabelle('Nachname;Vorname;Klasse\nde Schutter;Phillip;25b\n')
    expect(namenLesen(alsNamenliste(namenAusTabelle(t)))).toEqual([{ vorname: 'Phillip', nachname: 'de Schutter', klasse: '25b' }])
  })
  it('ohne Überschrift', () => {
    expect(leseTabelle('Bauer;Anna\nCelik;Ben\n')).toMatchObject({ kopf: -1, spalten: { nachname: 0, vorname: 1 } })
    expect(namen('Anna Bauer\nBen Celik\n')).toMatchObject([{ vorname: 'Anna' }, { nachname: 'Celik' }])
  })
  it('Zeichensätze', () => {
    expect(dekodiere(new Uint8Array([0x4d, 0xfc, 0x6c]).buffer)).toBe('Mül')
    expect(dekodiere(new TextEncoder().encode('Mül').buffer as ArrayBuffer)).toBe('Mül')
    expect(dekodiere(new Uint8Array([0xff, 0xfe, 0xfc, 0]).buffer)).toBe('ü')
  })
  it('Trennzeichen: Dezimalkommas und Namen mit Komma stören nicht', () => {
    expect(leseZeilen('sep=;\nName;A;B\nBauer, Anna;2,3;1,7\n')[1]).toEqual(['Bauer, Anna', '2,3', '1,7'])
    expect(leseZeilen('Name,A\n"Bauer, Anna","2,3"\n')[1]).toEqual(['Bauer, Anna', '2,3'])
  })
  it('Correcto-Import: „Name;Vorname;Punkte“ behält den Nachnamen', () => {
    const t = leseCSV('Name;Vorname;Punkte\nBauer;Anna;12\n')
    expect(zuBewertung(t, vorschlag(t.kopf), 'KA', 20).eintraege[0]).toMatchObject({ vorname: 'Anna', nachname: 'Bauer', wert: { art: 'punkte', wert: 12 } })
  })
})

describe('Notentabelle aus iDoceo', () => {
  const csv = `BF1 WV 26c;;;;;;;;
;;01.10.2026;;;;;;
Nachname;Vorname;Vokabeltest;KA 1 (/50);Mitarbeit;Mitarbeit;Quote;Bemerkung;Durchschnitt
Bauer;Anna;2+;41,5;1;2 -;80%;fleißig;1,9
Celik;Ben;;12;krank;3–;45%;oft zu spät;4,1
Durchschnitt;;2;26;1;2;60%;;3
`
  const t = leseTabelle(csv)
  const sp = notenSpalten(t, standardRegeln)
  it('erkennt Kopfzeile, Noten, Punkte, Prozent und lässt den Rest weg', () => {
    expect(t.kopf).toBe(2)
    expect(sp.map((s) => [s.titel, s.art, s.aktiv, s.maxPunkte, s.datum])).toEqual([
      ['Vokabeltest', 'note', true, undefined, '2026-10-01'], ['KA 1 (/50)', 'punkte', true, 50, undefined],
      ['Mitarbeit', 'note', true, undefined, undefined], ['Mitarbeit (2)', 'note', true, undefined, undefined],
      ['Quote', 'prozent', true, undefined, undefined], ['Bemerkung', 'note', false, undefined, undefined], ['Durchschnitt', 'note', false, undefined, undefined]])
  })
  it('leere Zellen bleiben offen, Unlesbares wird gemeldet', () => {
    const n = namenAusTabelle(t)
    expect(n).toHaveLength(2)
    expect(spalteLesen(t, sp[0], n, standardRegeln).bewertung.eintraege).toHaveLength(1)
    expect(spalteLesen(t, sp[1], n, standardRegeln).bewertung).toMatchObject({ maxPunkte: 50, eintraege: [{ wert: { art: 'punkte', wert: 41.5 } }, { wert: { wert: 12 } }] })
    expect(spalteLesen(t, sp[2], n, standardRegeln).unlesbar).toEqual(['Ben Celik: „krank“ (Mitarbeit)'])
    expect(spalteLesen(t, sp[3], n, standardRegeln).bewertung.eintraege.map((e) => e.wert)).toEqual([{ art: 'note', text: '2-' }, { art: 'note', text: '3-' }])
  })
  it('Notenpunkte 0–15 bleiben Noten, größere Zahlen werden Punkte ohne geratene Höchstzahl', () => {
    const r = { ...standardRegeln, skala: 'punkte15' as const }
    const x = notenSpalten(leseTabelle('Name;Referat;Test\nAnna Bauer;13;38\nBen Celik;0;22\n'), r)
    expect(x.map((s) => [s.art, s.maxPunkte])).toEqual([['note', undefined], ['punkte', undefined]])
  })
})
