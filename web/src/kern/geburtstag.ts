// Geburtsdaten lesen und die nächsten Geburtstage bestimmen. Datumsangaben immer als YYYY-MM-DD.

import { heuteISO, tageBis } from './notenschluss'

const p2 = (n: number) => String(n).padStart(2, '0')
const schaltjahr = (j: number) => (j % 4 === 0 && j % 100 !== 0) || j % 400 === 0

/** „01.02.2008“, „1.2.08“, „2008-02-01“, „20080201“; Unsinn und Zukunft ergeben undefined. */
export function leseGeburtsdatum(text: string | undefined, heute = heuteISO()): string | undefined {
  const t = (text ?? '').trim()
  let j: number, m: number, d: number
  let r = /^(\d{4})-?(\d{2})-?(\d{2})(?:[T ].*)?$/.exec(t)
  if (r) [j, m, d] = [Number(r[1]), Number(r[2]), Number(r[3])]
  else {
    r = /^(\d{1,2})[./](\d{1,2})[./](\d{4}|\d{2})(?:\s.*)?$/.exec(t)
    if (!r) return undefined
    ;[d, m, j] = [Number(r[1]), Number(r[2]), Number(r[3])]
    if (r[3].length === 2) j += j > Number(heute.slice(2, 4)) ? 1900 : 2000
  }
  const tage = [31, schaltjahr(j) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
  if (j < 1900 || m < 1 || m > 12 || d < 1 || d > tage[m - 1]) return undefined
  const iso = `${j}-${p2(m)}-${p2(d)}`
  return iso > heute ? undefined : iso
}

export const datumDeutsch = (iso: string) => iso.split('-').reverse().join('.')

export interface Geburtstag { datum: string; tage: number; alter: number }

/** Der nächste Geburtstag ab heute (heute = 0 Tage). Der 29.2. zählt in Nicht-Schaltjahren als 1.3. */
export function naechsterGeburtstag(geburtsdatum: string, heute = heuteISO()): Geburtstag {
  const [geburtsjahr] = geburtsdatum.split('-').map(Number)
  const im = (jahr: number) => (geburtsdatum.endsWith('-02-29') && !schaltjahr(jahr) ? `${jahr}-03-01` : `${jahr}${geburtsdatum.slice(4)}`)
  const jahr = Number(heute.slice(0, 4))
  const ziel = im(jahr) >= heute ? jahr : jahr + 1
  return { datum: im(ziel), tage: tageBis(im(ziel), heute), alter: ziel - geburtsjahr }
}
