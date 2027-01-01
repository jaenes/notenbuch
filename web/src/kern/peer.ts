// Peer-Bewertung: Die Gruppe verteilt Punkte unter sich, daraus wird aus der Gruppennote die Einzelnote.
// Gerechnet wird immer in MSS-Punkten (0–15), bei Noten 1–6 wird umgerechnet.

import { zahlText, type Notenskala } from './notenformat'

export interface PeerRegel {
  /** kopf = 20 Punkte je Mitglied, vor der Note verteilt; note = Gruppennote × Mitglieder, danach verteilt */
  basis: 'kopf' | 'note'
  /** Wie stark die Verteilung zählt: 100 = ganz, 0 = alle bekommen die Gruppennote */
  prozent: number
}
export type PeerPunkte = Record<string, number | undefined>

export const JE_KOPF = 20
const EPS = 1e-6
const klemme = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x))

/** Note → MSS-Punkte (1 = 14, 2 = 11 … 5 = 2, 6 = 0), Zwischenwerte anteilig */
export const inPunkte = (n: number, skala: Notenskala) => (skala === 'punkte15' ? n : klemme(n <= 5 ? 17 - 3 * n : 12 - 2 * n, 0, 15))
export const ausPunkten = (p: number, skala: Notenskala) => (skala === 'punkte15' ? p : p >= 2 ? (17 - p) / 3 : (12 - p) / 2)

export interface PeerStand {
  /** Punkte je Mitglied bei gleicher Verteilung */
  soll?: number
  gesamt?: number
  summe: number
  /** Mitglieder ohne Punkte */
  offen: number
  /** Nur dann wirkt die Verteilung auf die Noten */
  gilt: boolean
  zuviel: boolean
}

export function peerStand(regel: PeerRegel, mitglieder: string[], punkte: PeerPunkte = {}, gruppennote: number | undefined, skala: Notenskala): PeerStand {
  const soll = regel.basis === 'kopf' ? JE_KOPF : gruppennote == null ? undefined : Math.round(inPunkte(gruppennote, skala) + EPS)
  const gesamt = soll == null ? undefined : soll * mitglieder.length
  const summe = mitglieder.reduce((s, m) => s + (punkte[m] ?? 0), 0)
  const offen = mitglieder.filter((m) => punkte[m] == null).length
  const zuviel = gesamt != null && summe > gesamt + EPS
  return { soll, gesamt, summe, offen, zuviel, gilt: mitglieder.length > 0 && !offen && gesamt != null && !zuviel }
}

/** Gruppenwert eines Mitglieds nach der Verteilung, ungerundet und in der Skala der Lerngruppe */
export function peerWert(gruppenwert: number, eigene: number, soll: number, regel: PeerRegel, skala: Notenskala): number {
  const g = inPunkte(gruppenwert, skala)
  const ziel = regel.basis === 'kopf' ? (g * eigene) / JE_KOPF : g + eigene - soll
  const neu = ausPunkten(klemme(g + (regel.prozent / 100) * (ziel - g), 0, 15), skala)
  // Besser als 1 geht nicht, außer die Gruppe hat schon eine 1+
  return skala === 'punkte15' ? neu : Math.max(neu, Math.min(1, gruppenwert))
}

/** Rechenweg in Worten. ganz = das Ergebnis ist die fertige Note (sonst nur der Teil aus den Teamkriterien) */
export function peerRechenweg(gruppenwert: number, eigene: number, soll: number, regel: PeerRegel, skala: Notenskala, ganz: boolean): string[] {
  const mss = skala === 'punkte15'
  const z = (x: number) => zahlText(Math.round(x * 100 + EPS) / 100)
  const g = inPunkte(gruppenwert, skala)
  const gName = ganz ? 'Gruppennote' : 'Teamkriterien'
  const ziel = regel.basis === 'kopf' ? (g * eigene) / JE_KOPF : g + eigene - soll
  const a = regel.prozent / 100
  const roh = g + a * (ziel - g)
  const wert = peerWert(gruppenwert, eigene, soll, regel, skala)
  const zeilen: string[] = []
  if (!mss) zeilen.push(`${gName}: Note ${z(gruppenwert)} = ${z(g)} Punkte`)
  zeilen.push(`Verteilung allein: ${regel.basis === 'kopf' ? `${z(g)} × ${z(eigene)} ÷ ${JE_KOPF} = ${z(ziel)}` : Math.abs(g - soll) < EPS ? z(ziel) : `${z(g)} + ${z(eigene)} − ${z(soll)} = ${z(ziel)}`}`)
  if (regel.prozent < 100) zeilen.push(`${z(regel.prozent)} % Verteilung, ${z(100 - regel.prozent)} % ${gName}: ${z(roh)}`)
  const grenze = roh > 15 + EPS ? ' (mehr geht nicht)' : roh < -EPS ? ' (weniger geht nicht)' : ''
  if (!mss) zeilen.push(`Ergibt Note ${z(wert)}${grenze || (wert > ausPunkten(klemme(roh, 0, 15), skala) + EPS ? ' (besser geht nicht)' : '')}`)
  else if (grenze) zeilen.push(`Ergibt ${z(wert)}${grenze}`)
  if (mss && ganz && Math.abs(wert - Math.round(wert)) > EPS) zeilen.push(`Gerundet: ${Math.round(wert + EPS)}`)
  if (!ganz) zeilen.push('Dazu kommen die Einzelkriterien')
  return zeilen
}
