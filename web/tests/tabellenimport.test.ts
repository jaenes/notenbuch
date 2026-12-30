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
      { vorname: 'Anna Lena', nachname: 'Bauer', geburtsdatum: '2008-02-01', klasse: 'BF1 WV 26c' }, { vorname: 'Phillip', nachname: 'de Schutter', geburtsdatum: '2008-02-01', klasse: 'BF1 WV 26d' }])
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
  it('erkennt Kopfzeile, Notenspalten und Datum; Punkte, Prozent und Text bleiben draußen', () => {
    expect(t.kopf).toBe(2)
    expect(sp.map((s) => [s.titel, s.aktiv, s.keineNoten, s.datum])).toEqual([
      ['Vokabeltest', true, false, '2026-10-01'], ['KA 1 (/50)', false, true, undefined], ['Mitarbeit', true, false, undefined], ['Mitarbeit (2)', true, false, undefined],
      ['Quote', false, true, undefined], ['Bemerkung', false, true, undefined], ['Durchschnitt', false, false, undefined]])
  })
  it('leere Zellen bleiben offen, Unlesbares wird gemeldet', () => {
    const n = namenAusTabelle(t)
    expect(n).toHaveLength(2)
    expect(spalteLesen(t, sp[0], n, standardRegeln).bewertung.eintraege).toHaveLength(1)
    expect(spalteLesen(t, sp[2], n, standardRegeln).unlesbar).toEqual(['Ben Celik: „krank“ (Mitarbeit)'])
    expect(spalteLesen(t, sp[3], n, standardRegeln).bewertung.eintraege.map((e) => e.wert)).toEqual([{ art: 'note', text: '2-' }, { art: 'note', text: '3-' }])
  })
  it('Notenpunkte 0–15 sind Noten, größere Zahlen nicht', () => {
    const x = notenSpalten(leseTabelle('Name;Referat;Test\nAnna Bauer;13;38\nBen Celik;0;22\n'), { ...standardRegeln, skala: 'punkte15' })
    expect(x.map((s) => s.aktiv)).toEqual([true, false])
  })
})

describe('echter iDoceo-Export (Namen und Werte erfunden)', () => {
  const t = leseTabelle(`"","Jahresnote","2. HJ","Präsentation","Mitarbeit","","2. Klassenarbeit","1. HJ","1. Klassenarbeit","Stationen","2. Klassenarbeit","",
"Anna Lena Bauer","3- (3.3)","2- (2.3)","","19/36","","2+ (1.7)","4- (4.3)","3- (3.3) ❌","0/21","3+(2.7)","",
"Ben Celik","4 (4.0)","4 (4.0)","12/45","28.80/36","1+ (0.7)","6 (6.0)","3 (3.0)","","17.85/21","1- (1.3)","",
"","","","","","","","","","","","",
`)
  const n = namenAusTabelle(t)
  const sp = notenSpalten(t, standardRegeln)
  const werte = (i: number) => spalteLesen(t, sp.find((s) => s.index === i)!, n, standardRegeln).bewertung.eintraege.map((e) => e.wert!.art === 'note' && e.wert!.text)
  it('Namen ohne Überschrift, Ordner als Halbjahre, Raster ausgelassen', () => {
    expect(t).toMatchObject({ kopf: 0, spalten: { name: 0 } })
    expect(n.map((x) => [x.vorname, x.nachname])).toEqual([['Anna Lena', 'Bauer'], ['Ben', 'Celik']])
    expect(sp.filter((s) => s.aktiv).map((s) => [s.titel, s.halbjahr])).toEqual([
      ['Ohne Titel (Spalte 6)', 2], ['2. Klassenarbeit', 2], ['1. Klassenarbeit', 1], ['2. Klassenarbeit', 1]])
    expect(sp.filter((s) => s.keineNoten).map((s) => s.titel)).toEqual(['Präsentation', 'Mitarbeit', 'Stationen'])
    expect(sp.filter((s) => !s.aktiv && !s.keineNoten).map((s) => s.titel)).toEqual(['Jahresnote', '2. HJ', '1. HJ'])
  })
  it('Noten mit Zahlenwert und Symbol', () => {
    expect(werte(6)).toEqual(['2+', '6'])
    expect(werte(10)).toEqual(['3+', '1-'])
    expect(spalteLesen(t, sp.find((s) => s.index === 8)!, n, standardRegeln).bewertung.eintraege[0]).toMatchObject({ wert: { text: '3-' }, kommentar: 'iDoceo-Markierung: ❌' })
  })
})
