// Schülerlisten nach Vor- oder Nachname ordnen und nach Namen filtern.

import { normalisiert } from './importe'

export type NamensOrdnung = 'nachname' | 'vorname'
interface Name { vorname: string; nachname: string }

export function geordnet<T extends Name>(liste: T[], ordnung: NamensOrdnung): T[] {
  const voll = (s: Name) => (ordnung === 'vorname' ? `${s.vorname} ${s.nachname}` : `${s.nachname} ${s.vorname}`)
  return [...liste].sort((a, b) => voll(a).localeCompare(voll(b), 'de', { sensitivity: 'base' }))
}

/** Jedes gesuchte Wort muss am Anfang eines Vor- oder Nachnamens stehen: „an“ findet Anna und Lena-Anton, nicht Hanna. */
export function namePasst(s: Name, suche: string): boolean {
  const woerter = (t: string) => normalisiert(t).split(' ').filter(Boolean)
  const namen = woerter(`${s.vorname} ${s.nachname}`)
  return woerter(suche).every((w) => namen.some((n) => n.startsWith(w)))
}
