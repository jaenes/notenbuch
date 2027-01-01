// Raster-Bewertung schreiben: Note je Schüler aus eigener Wahl + ggf. Teamwerten berechnen und speichern.

import { store } from './store'
import type { Abfragen } from './abfragen'
import type { Eintrag, Leistung, Lerngruppe } from './modell'
import { neueId } from './modell'
import { ebeneVon, gerundet, mitGruppenwert, mitTeilnoten, rasterNote, wirksameWahl, type RasterDef, type RasterTeam, type RasterWahl } from '../kern/raster'
import { peerRechenweg, peerStand, peerWert, type PeerRegel } from '../kern/peer'
import type { Notenskala } from '../kern/notenformat'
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

/** Note des Teams: bei Rastern aus den Teamkriterien, sonst die eingetragene Gruppennote */
export function gruppennoteVon(l: Leistung, team: RasterTeam, skala: Notenskala): number | undefined {
  if (l.art === 'note') return team.gruppennote
  const r = rasterVon(l, team.rasterNr)
  return r && rasterNote(r, r.kriterien.map((k, i) => (ebeneVon(k) === 'gruppe' ? team.wahl[i] ?? null : null)), skala, team.punkte)
}

export const peerStandVon = (l: Leistung, team: RasterTeam, skala: Notenskala) =>
  l.peer && peerStand(l.peer, team.mitglieder, team.peer, gruppennoteVon(l, team, skala), skala)

/** Peer-Punkte eines Schülers, wenn die Verteilung seines Teams gilt */
export function peerVon(l: Leistung, schuelerId: string, skala: Notenskala): { regel: PeerRegel; eigene: number; soll: number } | undefined {
  const team = l.peer && teamVon(l, schuelerId)
  const st = team && peerStandVon(l, team, skala)
  return st?.gilt ? { regel: l.peer!, eigene: team!.peer![schuelerId]!, soll: st.soll! } : undefined
}

/** Kommt die Note (Leistung ohne Raster) aus dem Team? Ein Nachtermin wird einzeln benotet. */
export const noteAusTeam = (l: Leistung, schuelerId: string, e?: Eintrag) => l.art === 'note' && !!l.peer && !e?.nachtermin && !!teamVon(l, schuelerId)

/** Die Note eines Schülers aus Raster bzw. Gruppennote, samt Peer-Bewertung */
export function noteVon(l: Leistung, schuelerId: string, e: Eintrag | undefined, skala: Notenskala): number | undefined {
  const p = peerVon(l, schuelerId, skala)
  const mitPeer = p && ((g: number) => peerWert(g, p.eigene, p.soll, p.regel, skala))
  if (l.art === 'note') {
    const g = teamVon(l, schuelerId)?.gruppennote
    return g == null || !mitPeer ? g : gerundet(mitPeer(g), skala)
  }
  const w = wirksam(l, schuelerId, e)
  return mitPeer && !mitTeilnoten(w.r) ? mitGruppenwert(w.r, w.wahl, skala, w.punkte, mitPeer) : rasterNote(w.r, w.wahl, skala, w.punkte)
}

/** Wie aus Gruppennote und Peer-Punkten die Einzelnote wird; undefined, solange die Verteilung nicht gilt */
export function rechenwegVon(l: Leistung, schuelerId: string, e: Eintrag | undefined, skala: Notenskala): string[] | undefined {
  const p = peerVon(l, schuelerId, skala)
  if (!p || (l.art === 'note' && e?.nachtermin)) return undefined
  let g = l.art === 'note' ? teamVon(l, schuelerId)?.gruppennote : undefined
  let ganz = true
  if (l.art !== 'note') {
    const w = wirksam(l, schuelerId, e)
    if (mitTeilnoten(w.r)) return undefined
    mitGruppenwert(w.r, w.wahl, skala, w.punkte, (x) => (g = x))
    ganz = !w.r.kriterien.some((k, i) => ebeneVon(k) === 'einzeln' && k.gewicht > 0 && w.wahl[i] != null)
  }
  return g == null ? undefined : peerRechenweg(g, p.eigene, p.soll, p.regel, skala, ganz)
}

/** Eigene Auswahl eines Schülers setzen und Note neu berechnen */
export function schuelerRasterSetzen(l: Leistung, lg: Lerngruppe, schuelerId: string, a: { wahl?: RasterWahl; punkte?: (number | null)[]; rasterNr?: number }, extra: Partial<Eintrag> = {}) {
  const q = store.getSnapshot()
  const e = q.eintrag(l.id, schuelerId)
  const neuE = { ...e, rasterWahl: a.wahl ?? e?.rasterWahl, rasterPunkte: a.punkte ?? e?.rasterPunkte, rasterNr: a.rasterNr ?? e?.rasterNr } as Eintrag
  eintragSetzen(l.id, schuelerId, { rasterWahl: neuE.rasterWahl, rasterPunkte: neuE.rasterPunkte, rasterNr: neuE.rasterNr || undefined,
    wert: noteVon(l, schuelerId, neuE, q.regeln(lg).skala), ...extra })
}

/** Alle Mitglieder eines Teams neu berechnen (nach Änderung der Teamwerte oder Mitglieder) */
function mitgliederNeuRechnen(l: Leistung, lg: Lerngruppe, ids: string[], geleert = false) {
  const q = store.getSnapshot()
  for (const sid of ids) {
    const e = q.eintrag(l.id, sid)
    if (e && e.status !== 'gewertet') continue
    if (l.art === 'note') {
      // Wer schon eine Note hat, behält sie, bis das Team eine bekommt
      if (e?.nachtermin || (teamVon(l, sid) && teamVon(l, sid)!.gruppennote == null && !geleert)) continue
    }
    const wert = noteVon(l, sid, e, q.regeln(lg).skala)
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
  // Team, aus dem jemand abgeworben wurde, mitrechnen: dort stimmt die Verteilung nicht mehr
  const betroffen = (l.teams ?? []).filter((t) => t.id !== team.id && t.mitglieder.some((m) => team.mitglieder.includes(m))).flatMap((t) => t.mitglieder)
  mitgliederNeuRechnen(neu, lg, [...new Set([...team.mitglieder, ...(alt?.mitglieder ?? []).filter((m) => l.art !== 'note' || team.mitglieder.includes(m) || alt?.gruppennote != null), ...betroffen])],
    alt?.gruppennote != null && team.gruppennote == null)
}

/** Nach geänderter Peer-Regel oder wenn jemand wieder bewertet wird */
export function teamsNeuRechnen(leistungId: string, nur?: string) {
  const q = store.getSnapshot()
  const l = q.get<Leistung>(leistungId)
  const lg = q.get<Lerngruppe>(l?.lerngruppeId)
  if (!l || !lg || (l.art === 'note' ? !l.peer : l.art !== 'raster')) return
  mitgliederNeuRechnen(l, lg, (l.teams ?? []).flatMap((t) => t.mitglieder).filter((m) => !nur || m === nur))
}

export function teamLoeschen(l: Leistung, lg: Lerngruppe, id: string) {
  const alt = l.teams?.find((t) => t.id === id)
  store.aendern(l, { teams: (l.teams ?? []).filter((t) => t.id !== id) })
  if (alt && (l.art !== 'note' || alt.gruppennote != null)) mitgliederNeuRechnen(store.getSnapshot().get<Leistung>(l.id)!, lg, alt.mitglieder)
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
    const neu = noteVon(neuL, s.id, e, skala)
    if (neu === e.wert) return []
    return [{ s, alt: e.wert, neu, fest: e.ueberschreibung != null, sonder: e.wert != null && e.wert !== noteVon(l, s.id, e, skala) }]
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
