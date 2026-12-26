import { describe, expect, it } from 'vitest'
import { geordnet, namePasst } from '../src/kern/namen'

const n = (vorname: string, nachname: string) => ({ vorname, nachname })
const liste = [n('Zoe', 'Adler'), n('Ömer', 'Yıldız'), n('Anna', 'Weber'), n('Lena-Marie', 'Berg'), n('Anna', 'Çelik')]

describe('Namen', () => {
  it('ordnet nach Vorname, bei Gleichheit nach Nachname, ohne die Liste zu verändern', () => {
    const vorher = [...liste]
    expect(geordnet(liste, 'vorname').map((s) => `${s.vorname} ${s.nachname}`)).toEqual(['Anna Çelik', 'Anna Weber', 'Lena-Marie Berg', 'Ömer Yıldız', 'Zoe Adler'])
    expect(geordnet(liste, 'nachname').map((s) => s.nachname)).toEqual(['Adler', 'Berg', 'Çelik', 'Weber', 'Yıldız'])
    expect(liste).toEqual(vorher)
  })
  it('filtert am Wortanfang von Vor- und Nachname', () => {
    const f = (t: string) => liste.filter((s) => namePasst(s, t)).map((s) => s.nachname)
    expect(f('')).toHaveLength(5)
    expect(f(' anna ')).toEqual(['Weber', 'Çelik'])
    expect(f('marie')).toEqual(['Berg'])
    expect(f('anna w')).toEqual(['Weber'])
    expect(f('nna')).toEqual([])
    expect(f('ö')).toEqual(['Yıldız'])
    expect(f('cel')).toEqual(['Çelik'])
  })
})
