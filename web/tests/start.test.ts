import { describe, expect, it } from 'vitest'
import { MOTIVATION, SARKASMUS, spruchListe, waehleSpruch } from '../src/kern/sprueche'

describe('Startspruch', () => {
  it('wählt aus der eingestellten Sorte', () => {
    for (const z of [0, 0.5, 0.999999, 1]) {
      expect(MOTIVATION).toContain(waehleSpruch('motivation', null, () => z))
      expect(SARKASMUS).toContain(waehleSpruch('sarkasmus', null, () => z))
    }
    expect(spruchListe('gemischt')).toHaveLength(MOTIVATION.length + SARKASMUS.length)
    expect(waehleSpruch('aus')).toBeUndefined()
  })
  it('wiederholt den letzten Spruch nicht', () => {
    for (let i = 0; i < SARKASMUS.length; i++) expect(waehleSpruch('sarkasmus', SARKASMUS[i], () => i / SARKASMUS.length)).not.toBe(SARKASMUS[i])
  })
  it('hat keine doppelten Sprüche', () => {
    expect(new Set(spruchListe('gemischt')).size).toBe(spruchListe('gemischt').length)
  })
})
