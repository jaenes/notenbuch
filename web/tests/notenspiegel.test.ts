import { describe, expect, it } from 'vitest'
import { ganzeNote, notenspiegel } from '../src/kern/notenspiegel'

describe('Notenspiegel', () => {
  it('ganze Noten: Tendenzen gehen zur nächsten Note, x,5 zur schlechteren Note', () => {
    expect(ganzeNote(1.75)).toBe(2) // 2+
    expect(ganzeNote(2.25)).toBe(2) // 2-
    expect(ganzeNote(2.75)).toBe(3) // 3+
    expect(ganzeNote(2.5)).toBe(3)
    expect(ganzeNote(1)).toBe(1)
    expect(ganzeNote(6)).toBe(6)
  })
  it('1–6 mit Anteilen und beiden Durchschnitten', () => {
    const s = notenspiegel([1, 1.75, 2.25, 2.75, 3, 5, 6, 4.25], 'note1bis6')
    expect(s.stufen.map((x) => x.anzahl)).toEqual([1, 2, 2, 1, 1, 1])
    expect(s.anzahl).toBe(8)
    expect(s.schnitt).toBeCloseTo(26 / 8)
    expect(s.schnittGanz).toBeCloseTo((1 + 2 + 2 + 3 + 3 + 5 + 6 + 4) / 8)
    expect(s.schwach).toBe(2)
    expect(s.schwachAnteil).toBe(25)
    expect(s.stufen[1].anteil).toBe(25)
  })
  it('leer', () => {
    const s = notenspiegel([], 'note1bis6')
    expect(s.schnitt).toBeUndefined()
    expect(s.stufen.every((x) => x.anzahl === 0 && x.anteil === 0)).toBe(true)
  })
  it('Notenpunkte: 16 Zeilen, Wortlaut und unter 5 Punkten', () => {
    const s = notenspiegel([15, 13, 12, 7, 4, 0], 'punkte15')
    expect(s.stufen).toHaveLength(16)
    expect(s.stufen[0]).toMatchObject({ label: '15', wort: 'sehr gut', anzahl: 1 })
    expect(s.stufen.find((x) => x.label === '13')!.wort).toBe('sehr gut')
    expect(s.stufen.find((x) => x.label === '12')!.wort).toBe('gut')
    expect(s.stufen.find((x) => x.label === '4')!.wort).toBe('ausreichend')
    expect(s.stufen.find((x) => x.label === '3')!.wort).toBe('mangelhaft')
    expect(s.stufen.find((x) => x.label === '0')!.wort).toBe('ungenügend')
    expect(s.schwach).toBe(2)
    expect(s.schnittGanz).toBeUndefined()
    expect(s.schnitt).toBeCloseTo(51 / 6)
  })
})
