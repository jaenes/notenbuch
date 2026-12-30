import { describe, expect, it } from 'vitest'
import { leseGeburtsdatum, naechsterGeburtstag } from '../src/kern/geburtstag'
import { alsNamenliste, leseTabelle, namenAusTabelle } from '../src/kern/tabellenimport'
import { namenLesen, personAendern, schuelerAnlegen } from '../src/daten/klasse'
import { Abfragen } from '../src/daten/abfragen'
import type { Datensatz } from '../src/daten/modell'

const H = '2026-12-30'
describe('Geburtstage', () => {
  it('liest Datumsangaben', () => {
    for (const t of ['01.02.2008', '1.2.08', '2008-02-01', '20080201', '2008-02-01T00:00:00']) expect(leseGeburtsdatum(t, H)).toBe('2008-02-01')
    expect(leseGeburtsdatum('1.2.75', H)).toBe('1975-02-01')
    for (const t of ['', undefined, '31.02.2008', '29.02.2007', '01.01.2027', 'abc', '10460']) expect(leseGeburtsdatum(t, H)).toBeUndefined()
  })
  it('nächster Geburtstag über den Jahreswechsel und am 29.2.', () => {
    expect(naechsterGeburtstag('2008-12-30', H)).toEqual({ datum: H, tage: 0, alter: 18 })
    expect(naechsterGeburtstag('2008-01-02', H)).toEqual({ datum: '2027-01-02', tage: 3, alter: 19 })
    expect(naechsterGeburtstag('2008-12-29', H).tage).toBe(364)
    expect(naechsterGeburtstag('2008-02-29', '2027-02-28')).toEqual({ datum: '2027-03-01', tage: 1, alter: 19 })
    expect(naechsterGeburtstag('2008-02-29', '2028-02-28').datum).toBe('2028-02-29')
  })
  it('Untis-Datei samt Umweg über das Textfeld; Eintrittsdatum ist kein Geburtsdatum', () => {
    const t = leseTabelle('name\tlongName\tforeName\tgender\tbirthDate\tklasse.name\tentryDate\nBauAnn\tBauer\tAnna Lena\tw\t01.02.2008\t25a\t26.08.2024\nCelBen\tCelik\tBen\tm\t\t25a\t26.08.2024\n')
    expect(namenLesen(alsNamenliste(namenAusTabelle(t)))).toEqual([
      { vorname: 'Anna Lena', nachname: 'Bauer', klasse: '25a', geburtsdatum: '2008-02-01' }, { vorname: 'Ben', nachname: 'Celik', klasse: '25a' }])
    expect(leseTabelle('Langname\tVorname\tKlasse\tGeschlecht\tEintrittsdatum\nBauer\tAnna\t25a\tw\t18.08.2025\n').spalten.geburtsdatum).toBeUndefined()
    expect(namenLesen('Anna Bauer *1.2.2008')).toEqual([{ vorname: 'Anna', nachname: 'Bauer', klasse: undefined, geburtsdatum: '2008-02-01' }])
  })
  it('jede Person einmal, auch in mehreren Fächern', () => {
    const lg = (id: string, name: string) => ({ typ: 'lerngruppe', id, geaendert: 0, schuljahrId: 'j', name, fach: id, skala: 'note1bis6' }) as unknown as Datensatz
    const basis = [{ typ: 'schuljahr', id: 'j', geaendert: 0, name: 'x', beginn: '2026-08-01' } as unknown as Datensatz, lg('a', '25a'), lg('b', '25a')]
    const [s] = schuelerAnlegen([{ vorname: 'Anna', nachname: 'Bauer' }], new Abfragen(basis, 1), { id: 'a', schuljahrId: 'j', name: '25a' }, true)
    const q1 = new Abfragen([...basis, s], 1)
    const [s2] = schuelerAnlegen([{ vorname: 'Anna', nachname: 'Bauer', geburtsdatum: '2008-01-02' }], q1, { id: 'b', schuljahrId: 'j', name: '25a' }, true)
    const q2 = new Abfragen([...basis, s, s2], 1)
    expect(q2.geburtsdatum(s)).toBe('2008-01-02')
    expect(q2.geburtstage('j', 7, H)).toMatchObject([{ tage: 3, alter: 19, klassen: ['25a'] }])
    expect(q2.geburtstage('j', 2, H)).toEqual([])
    expect(personAendern(q2, s2, { geburtsdatum: undefined }).length).toBe(2)
  })
})
