// Raster-Bewertung schreiben: Note je Schüler aus eigener Wahl + ggf. Teamwerten berechnen und speichern.

import { store } from './store'
import type { Abfragen } from './abfragen'
import type { Eintrag, Leistung, Lerngruppe } from './modell'
import { neueId } from './modell'
import { rasterNote, wirksameWahl, type RasterDef, type RasterTeam, type RasterWahl } from '../kern/raster'
import { eintragSetzen } from '../ui/eintrag'

export const rasterListe = (l: Leistung): RasterDef[] => [l.raster, ...(l.weitereRaster ?? [])].filter((r): r is RasterDef => !!r)
export const teamVon = (l: Leistung, schuelerId: string) => l.teams?.find((t) => t.mitglieder.includes(schuelerId))
/** Raster-Nr. eines Schülers: im Team die des Teams, sonst die eigene */
export const rasterNrVon = (l: Leistung, schuelerId: string, e?: Eintrag) => teamVon(l, schuelerId)?.rasterNr ?? e?.rasterNr ?? 0
export const rasterVon = (l: Leistung, nr: number) => rasterListe(l)[nr] ?? l.raster

export function wirksam(l: Leistung, schuelerId: string, e?: Eintrag) {
  const nr = rasterNrVon(l, schuelerId, e)
  const r = rasterVon(l, nr)!
  return { nr, r, team: teamVon(l, schuelerId), ...wirksameWahl(r, e?.rasterWahl, e?.rasterPunkte, teamVon(l, schuelerId)) }
}

/** Eigene Auswahl eines Schülers setzen und Note neu berechnen */
export function schuelerRasterSetzen(l: Leistung, lg: Lerngruppe, schuelerId: string, a: { wahl?: RasterWahl; punkte?: (number | null)[]; rasterNr?: number }, extra: Partial<Eintrag> = {}) {
  const q = store.getSnapshot()
  const e = q.eintrag(l.id, schuelerId)
  const neuE = { ...e, rasterWahl: a.wahl ?? e?.rasterWahl, rasterPunkte: a.punkte ?? e?.rasterPunkte, rasterNr: a.rasterNr ?? e?.rasterNr } as Eintrag
  const w = wirksam(l, schuelerId, neuE)
  eintragSetzen(l.id, schuelerId, { rasterWahl: neuE.rasterWahl, rasterPunkte: neuE.rasterPunkte, rasterNr: neuE.rasterNr || undefined,
    wert: rasterNote(w.r, w.wahl, q.regeln(lg).skala, w.punkte), ...extra })
}

/** Alle Mitglieder eines Teams neu berechnen (nach Änderung der Teamwerte oder Mitglieder) */
function mitgliederNeuRechnen(l: Leistung, lg: Lerngruppe, ids: string[]) {
  const q = store.getSnapshot()
  for (const sid of ids) {
    const e = q.eintrag(l.id, sid)
    if (e && e.status !== 'gewertet') continue
    const w = wirksam(l, sid, e)
    const wert = rasterNote(w.r, w.wahl, q.regeln(lg).skala, w.punkte)
    if (e?.wert !== wert) eintragSetzen(l.id, sid, { wert })
  }
}

export function teamSpeichern(l: Leistung, lg: Lerngruppe, team: RasterTeam) {
  const alt = l.teams?.find((t) => t.id === team.id)
  // Ein Schüler ist höchstens in einem Team
  const andere = (l.teams ?? []).filter((t) => t.id !== team.id).map((t) => ({ ...t, mitglieder: t.mitglieder.filter((m) => !team.mitglieder.includes(m)) })).filter((t) => t.mitglieder.length)
  const teams = [...andere, team].sort((a, b) => a.name.localeCompare(b.name, 'de', { numeric: true }))
  // Raster gewechselt → eigene Auswahl der Mitglieder passt nicht mehr
  if (alt && alt.rasterNr !== team.rasterNr) for (const sid of team.mitglieder) {
    const e = store.getSnapshot().eintrag(l.id, sid)
    if (e?.rasterWahl) eintragSetzen(l.id, sid, { rasterWahl: undefined, rasterPunkte: undefined })
  }
  store.aendern(l, { teams })
  const neu = store.getSnapshot().get<Leistung>(l.id)!
  mitgliederNeuRechnen(neu, lg, [...new Set([...team.mitglieder, ...(alt?.mitglieder ?? [])])])
}

export function teamLoeschen(l: Leistung, lg: Lerngruppe, id: string) {
  const alt = l.teams?.find((t) => t.id === id)
  store.aendern(l, { teams: (l.teams ?? []).filter((t) => t.id !== id) })
  if (alt) mitgliederNeuRechnen(store.getSnapshot().get<Leistung>(l.id)!, lg, alt.mitglieder)
}

export const neuesTeam = (l: Leistung, rasterNr = 0): RasterTeam =>
  ({ id: neueId(), name: `Team ${(l.teams?.length ?? 0) + 1}`, mitglieder: [], rasterNr, wahl: [], punkte: [] })

const mitRaster = (l: Leistung, nr: number, r: RasterDef): Leistung =>
  nr === 0 ? { ...l, raster: r } : { ...l, weitereRaster: (l.weitereRaster ?? []).map((x, i) => (i === nr - 1 ? r : x)) }

/**
 * Welche Noten sich ändern, wenn Raster nr der Spalte durch r (andere Gewichte) ersetzt wird.
 * sonder = die bisherige Note stammt nicht allein aus den Stufen (z. B. Kolloquium in der Methodenbox).
 */
export function gewichtungFolgen(q: Abfragen, l: Leistung, lg: Lerngruppe, nr: number, r: RasterDef) {
  const neuL = mitRaster(l, nr, r)
  const skala = q.regeln(lg).skala
  return q.schueler(lg.id).flatMap((s) => {
    const e = q.eintrag(l.id, s.id)
    if (!e || e.status !== 'gewertet') return []
    const w = wirksam(neuL, s.id, e)
    // ohne angeklickte Stufen gibt es nichts zu rechnen, eine übernommene Note bleibt
    if (w.nr !== nr || !w.wahl.some((x) => x != null)) return []
    const neu = rasterNote(w.r, w.wahl, skala, w.punkte)
    if (neu === e.wert) return []
    return [{ s, alt: e.wert, neu, fest: e.ueberschreibung != null, sonder: e.wert != null && e.wert !== rasterNote(rasterVon(l, nr)!, w.wahl, skala, w.punkte) }]
  })
}

/** Neue Gewichte für ein Raster der Spalte speichern und die betroffenen Noten neu berechnen */
export function gewichtungAnwenden(leistungId: string, nr: number, r: RasterDef) {
  const q = store.getSnapshot()
  const l = q.get<Leistung>(leistungId)
  const lg = q.get<Lerngruppe>(l?.lerngruppeId)
  if (!l || !lg) return
  const folgen = gewichtungFolgen(q, l, lg, nr, r)
  const neu = mitRaster(l, nr, r)
  store.aendern(l, nr === 0 ? { raster: neu.raster } : { weitereRaster: neu.weitereRaster })
  for (const f of folgen) eintragSetzen(l.id, f.s.id, { wert: f.neu })
}

/** Weiteres Raster zur Spalte hinzufügen, gibt seine Nr. zurück */
export function rasterHinzufuegen(l: Leistung, r: RasterDef): number {
  const liste = rasterListe(l)
  const vorhanden = liste.findIndex((x) => x.name === r.name && JSON.stringify(x.kriterien) === JSON.stringify(r.kriterien))
  if (vorhanden >= 0) return vorhanden
  store.aendern(l, { weitereRaster: [...(l.weitereRaster ?? []), r] })
  return liste.length
}
