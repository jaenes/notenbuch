import { describe, expect, it } from 'vitest'
import { Abfragen } from '../src/daten/abfragen'
import { bekannte, klasseAendern, namenLesen, orgaHaken, personAendern, schuelerAnlegen, schuelerKopieren } from '../src/daten/klasse'
import type { Datensatz, Lerngruppe, OrgaSpalte, Schueler } from '../src/daten/modell'

const lg = (id: string, name: string, fach: string, x = {}) => ({ typ: 'lerngruppe', id, geaendert: 1, schuljahrId: 'j', name, fach, ...x })
const s = (id: string, g: string, vorname: string, nachname: string, x = {}) => ({ typ: 'schueler', id, geaendert: 1, lerngruppeId: g, vorname, nachname, notiz: '', ...x })
const basis = [
  { typ: 'schuljahr', id: 'j', geaendert: 1, name: '26/27', beginn: '2026-08-01' },
  lg('m', 'HBF W 25a', 'MINT', { klassenlehrer: true }), s('a', 'm', 'Anna', 'Bauer', { foto: 'x', notiz: 'privat' }), s('b', 'm', 'Ben', 'Celik'),
]
const Q = (...x: object[]) => new Abfragen([...basis, ...x] as Datensatz[], 1)
const mitL5 = () => {
  const q = Q()
  return Q(lg('l', 'HBF W 25a', 'L5', { klasseId: 'm' }), ...schuelerKopieren(q, q.get<Lerngruppe>('m')!, 'l').map((x, i) => ({ ...x, id: `l${i}` })))
}
const sp = { typ: 'orgaspalte', id: 'o', geaendert: 1, klasseId: 'm', titel: 'Kopiergeld', sortierung: 0 }

describe('Mehrere Fächer und gemischte Kurse', () => {
  it('liest Namen mit Klasse', () => {
    expect(namenLesen('Anna Bauer\n\nde Schutter, Phillip (HBF W 25b)')).toEqual([
      { vorname: 'Anna', nachname: 'Bauer', klasse: undefined }, { vorname: 'Phillip', nachname: 'de Schutter', klasse: 'HBF W 25b' }])
  })
  it('weiteres Fach: gleiche Personen, eigene Datensätze, keine Notiz', () => {
    const q = mitL5()
    expect(q.klasse(q.get<Lerngruppe>('l')!).map((x) => x.fach)).toEqual(['L5', 'MINT'])
    expect(q.istKlassenlehrer(q.get<Lerngruppe>('l')!)).toBe(true)
    expect(q.schueler('l').map((x) => [x.personId, x.notiz, x.foto])).toEqual([['a', '', 'x'], ['b', '', undefined]])
    expect(q.klassenliste(q.get<Lerngruppe>('l')!)).toHaveLength(2)
    expect(personAendern(q, q.get<Schueler>('l0')!, { nachname: 'Neu' }).map((x) => x.id).sort()).toEqual(['a', 'l0'])
    expect(klasseAendern(q, q.get<Lerngruppe>('m')!, { name: 'X' })).toHaveLength(2)
  })
  it('gemischter Kurs verknüpft nur eindeutige Treffer', () => {
    const n = namenLesen('Bauer, Anna (HBF W 25a)\nCelik, Ben (HBF W 25b)\nDiaz, Clara\nBen Celik')
    expect(bekannte(n, mitL5(), 'j').map((x) => x && (x.personId ?? x.id))).toEqual(['a', undefined, undefined, 'b'])
    const neu = schuelerAnlegen(n, mitL5(), { id: 'e', schuljahrId: 'j', name: 'HBF 25' }, true)
    expect(neu.map((x) => [x.personId, x.klasse])).toEqual([['a', 'HBF W 25a'], [undefined, 'HBF W 25b'], [undefined, undefined], ['b', 'HBF W 25a']])
    expect(schuelerAnlegen(n, mitL5(), { id: 'e', schuljahrId: 'j', name: 'HBF 25' }, false).every((x) => !x.personId)).toBe(true)
    expect(bekannte(namenLesen('Anna Bauer'), Q(lg('z', '9a', 'De'), s('z1', 'z', 'Anna', 'Bauer')), 'j')).toEqual([undefined]) // zwei Annas
  })
  it('Haken gelten für die ganze Klasse, der neuere gewinnt', () => {
    const q = mitL5()
    const neu = orgaHaken(q, sp as OrgaSpalte, ['a', 'b'], true)
    expect(neu).toHaveLength(2)
    const h = (id: string, geaendert: number, erledigt: boolean) => ({ typ: 'orgaeintrag', id, geaendert, spalteId: 'o', personId: 'a', erledigt })
    const q2 = Q(sp, h('h1', 5, false), h('h2', 3, true))
    expect(q2.orgaEintrag('o', 'a')?.erledigt).toBe(false)
    expect(orgaHaken(q2, sp as OrgaSpalte, ['a'], false)).toEqual([])
  })
  it('Löschen lässt Orga stehen, solange ein Fach übrig ist', () => {
    const l5 = ['l', 'l0', 'l1'].map((id) => mitL5().get(id)!)
    const h = { typ: 'orgaeintrag', id: 'h', geaendert: 1, spalteId: 'o', personId: 'a', erledigt: true }
    const beide = Q(...l5, sp, h)
    expect(beide.abhaengige('m').sort()).toEqual(['a', 'b'])
    expect(beide.abhaengige('a')).toEqual([])
    expect(beide.abhaengige('j')).toEqual(expect.arrayContaining(['o', 'h', 'l', 'm']))
    const eins = Q(sp, h)
    expect(eins.abhaengige('m').sort()).toEqual(['a', 'b', 'h', 'o'])
    expect(eins.abhaengige('a')).toEqual(['h'])
    expect(eins.abhaengige('o')).toEqual(['h'])
  })
})
