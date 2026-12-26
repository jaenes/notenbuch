import { describe, expect, it } from 'vitest'
import { HELP_TENDENZ, helpStand, type HelpVersuch } from '../src/kern/help'
import { anzeige, standardRegeln } from '../src/kern/notenformat'
import { Abfragen } from '../src/daten/abfragen'
import type { Datensatz, Leistung, Lerngruppe, Schueler } from '../src/daten/modell'

const v = (...t: string[]): HelpVersuch[] => t.map((x) => ({ niveau: x[0] as 'A', datum: '2026-12-01', ergebnis: x[1] === '+' ? 'bestanden' : x[1] === '-' ? 'nicht' : 'offen' }))
const note = (t: string[], x = {}, zu = false) => helpStand({ versuche: v(...t), ...x }, zu).wert

describe('Mathe-HeLP', () => {
  it('Niveaus und Bonus', () => {
    expect([note(['A+']), note(['B+']), note(['C+'])]).toEqual([4, 3, 2])
    const z = { heft: true, reflexion: true, handlungsprodukt: true, lernpartner: true, konsolidierung: true, uebungsplattform: true }
    expect(note(['A+'], { heft: true })).toBe(3.7)
    expect(note(['A+'], { uebungsplattform: true })).toBe(3.7)
    expect(note(['C-'], { uebungsplattform: true })).toBe(5)
    expect(note(['A+'], { lernpartner: true, konsolidierung: true })).toBe(3.3)
    expect(note(['A+'], { heft: true, reflexion: true, handlungsprodukt: true })).toBe(3)
    expect([note(['A+'], z), note(['B+'], z), note(['C+'], z)]).toEqual([3, 2, 1]) // höchstens eine Notenstufe
    const h = { ...standardRegeln, tendenz: HELP_TENDENZ }
    expect([4, 3.7, 3.3, 3, 2.7, 2.3, 1.7, 1.3].map((w) => anzeige(w, h))).toEqual(['4', '4+', '3-', '3', '3+', '2-', '2+', '1-'])
  })
  it('nicht bestanden = 5 ohne Bonus, nie angetreten = 6 erst nach Abschluss', () => {
    expect(note(['C-'], { heft: true, reflexion: true })).toBe(5)
    expect(note([])).toBeUndefined()
    expect(note([], { heft: true }, true)).toBe(6)
    expect(note(['B?'], {}, true)).toBeUndefined()
  })
  it('erlaubte Niveaus', () => {
    const e = (...t: string[]) => helpStand({ versuche: v(...t) }).erlaubt.join('')
    expect(e()).toBe('ABC')
    expect(e('C-')).toBe('A')
    expect(e('C-', 'A-')).toBe('A')
    expect(e('C-', 'A+')).toBe('BC')
    expect(e('B+', 'C-')).toBe('C')
    expect(e('B?')).toBe('')
    expect(e('C+')).toBe('')
    expect(note(['B+', 'C-'])).toBe(3)
  })
  it('abgeschlossener Plan zählt auch für Schüler ohne Eintrag', () => {
    const bau = (zu: boolean) => new Abfragen([
      { id: 'g', typ: 'lerngruppe', skala: 'note1bis6', tendenz: 0.25, rundungsgrenze: 0.5, leereKategorienUmverteilen: true, name: '', fach: '' },
      { id: 'k', typ: 'kategorie', lerngruppeId: 'g', name: 'S', gewicht: 1, sortierung: 0 },
      ...['a', 'b', 'c'].map((id) => ({ id, typ: 'schueler', lerngruppeId: 'g', vorname: id, nachname: id })),
      { id: 'l', typ: 'leistung', lerngruppeId: 'g', kategorieId: 'k', titel: 'Brüche', datum: '2026-12-01', halbjahr: 1, art: 'help', gewicht: 1, geplant: false, helpAbgeschlossen: zu },
      { id: 'e', typ: 'eintrag', leistungId: 'l', schuelerId: 'a', status: 'gewertet', versuche: v('B+') },
      { id: 'f', typ: 'eintrag', leistungId: 'l', schuelerId: 'c', status: 'nichtGewertet' },
    ] as unknown as Datensatz[], 1)
    const wert = (q: Abfragen, s: string) => q.ergebnis(q.get<Lerngruppe>('g')!, q.get<Schueler>(s)!, 1).zeugnisnote
    const offen = bau(false), zu = bau(true)
    expect([wert(offen, 'a'), wert(offen, 'b'), wert(offen, 'c')]).toEqual([3, undefined, undefined])
    expect([wert(zu, 'a'), wert(zu, 'b'), wert(zu, 'c')]).toEqual([3, 6, undefined])
    expect(zu.klassenschnitt(zu.get<Leistung>('l')!, zu.get<Lerngruppe>('g')!)).toBe(4.5)
    expect(zu.notenAnzahl(zu.get<Lerngruppe>('g')!, zu.get<Schueler>('b')!, 1)).toBe(1)
  })
})
