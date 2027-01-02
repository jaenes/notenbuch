// Bewertungsraster – gleiches Modell wie die HeLP-Methodenbox:
// immer 6 Stufen (Sehr gut … Ungenügend), Bereiche mit Prozentanteil (z. B. Fach 75 %, Methode 25 %),
// Kriterien mit relativem Gewicht innerhalb ihres Bereichs.
// Note = gewichteter Durchschnitt der gewählten Stufen (1–6) bzw. der MSS-Punkte.

import type { Notenskala } from './notenformat'

export const STUFEN = [
  { nr: 1, name: 'Sehr gut', kurz: 'sg', punkte: [15, 13] },
  { nr: 2, name: 'Gut', kurz: 'g', punkte: [12, 10] },
  { nr: 3, name: 'Befriedigend', kurz: 'bf', punkte: [9, 7] },
  { nr: 4, name: 'Ausreichend', kurz: 'ausr', punkte: [6, 4] },
  { nr: 5, name: 'Mangelhaft', kurz: 'mg', punkte: [3, 1] },
  { nr: 6, name: 'Ungenügend', kurz: 'ug', punkte: [0, 0] },
] as const
/** Farben der Stufen, wie in der Methodenbox */
export const STUFEN_FARBE = ['#CDE5C6', '#E1E8BE', '#F7E7A8', '#F5CC9B', '#EDA898', '#E8899A']
export const STUFEN_TEXT = ['#24502A', '#45501F', '#5B4A0C', '#6A3D0B', '#6B2216', '#661425']

export interface RasterBereich { id: string; name: string; prozent: number }
export interface RasterKriterium {
  id: string
  titel: string
  bereich: string
  /** relatives Gewicht innerhalb des Bereichs */
  gewicht: number
  /** 6 Beschreibungen, Sehr gut … Ungenügend (dürfen leer sein) */
  stufen: string[]
  /** Team- oder Einzelkriterium (fehlt: aus dem Titel erraten wie in der Methodenbox) */
  ebene?: Ebene
  /** Teilnote: Note bzw. Punkte werden direkt eingetragen (in rasterPunkte), die Stufe ergibt sich daraus */
  frei?: boolean
  /** Kursarbeit: gehört mit anderen Kriterien zu einer Teilnote, z. B. „Comment“. Der Titel beginnt mit deren Namen. */
  teil?: { id: string; name: string; art: string }
}

/** Titel ohne den Namen der Teilnote, wenn der schon darüber steht */
export const kurzTitel = (k: Pick<RasterKriterium, 'titel' | 'teil'>) => (k.teil && k.titel.startsWith(`${k.teil.name}: `) ? k.titel.slice(k.teil.name.length + 2) : k.titel)

export type Ebene = 'gruppe' | 'einzeln'
const EINZELN_MUSTER = /vortrag|verbal|kooperation|teamarbeit|zusammenarbeit|auftreten|kolloquium|rückfragen/i
/** Team- oder Einzelkriterium – Kriterien wie „Verbales Verhalten“ oder „Vortrag“ betreffen nur Einzelne */
export const ebeneVon = (k: Pick<RasterKriterium, 'titel' | 'ebene'>): Ebene => k.ebene ?? (EINZELN_MUSTER.test(k.titel) ? 'einzeln' : 'gruppe')

/** Team einer Raster-Leistung: Teamkriterien werden einmal für alle bewertet */
export interface RasterTeam {
  id: string
  name: string
  mitglieder: string[]
  /** welches Raster der Spalte (0 = Standardraster) */
  rasterNr: number
  wahl: RasterWahl
  punkte: (number | null)[]
  /** Leistung ohne Raster: eine Note fürs ganze Team */
  gruppennote?: number
  /** Peer-Bewertung: in der Gruppe ausgehandelte Punkte je Mitglied */
  peer?: Record<string, number | undefined>
}

/**
 * Wirksame Auswahl eines Teammitglieds (wie in der Methodenbox): eigene Wahl zuerst –
 * bei Teamkriterien ist sie eine bewusste Abweichung –, sonst der Teamwert für Teamkriterien.
 */
export function wirksameWahl(r: RasterDef, eigene: RasterWahl = [], eigenePunkte: (number | null)[] = [], team?: Pick<RasterTeam, 'wahl' | 'punkte'>) {
  const wahl: RasterWahl = [], punkte: (number | null)[] = [], art: ('eigen' | 'abweichend' | 'team' | null)[] = []
  r.kriterien.forEach((k, i) => {
    const g = ebeneVon(k) === 'gruppe'
    if (eigene[i] != null) { wahl[i] = eigene[i]; punkte[i] = eigenePunkte[i] ?? null; art[i] = g && team ? 'abweichend' : 'eigen' }
    else if (g && team && team.wahl[i] != null) { wahl[i] = team.wahl[i]; punkte[i] = team.punkte[i] ?? null; art[i] = 'team' }
    else { wahl[i] = null; punkte[i] = null; art[i] = null }
  })
  return { wahl, punkte, art }
}
export interface RasterDef {
  name: string
  /** z. B. „Methodenbox“ */
  quelle?: string
  methodeId?: string
  bereiche: RasterBereich[]
  kriterien: RasterKriterium[]
  /** Notenpunkte: 0 Punkte in einem Bereich = insgesamt höchstens 3 Punkte */
  sperrklausel?: boolean
}

/** Kursarbeit: Raster mit Teilnoten (direkt eingetragen oder mit eigenen Kriterien) */
export const mitTeilnoten = (r: RasterDef) => r.kriterien.some((k) => k.frei || k.teil)

/** Stufe, in der eine frei eingetragene Note liegt */
export const stufeVon = (wert: number, skala: Notenskala): number =>
  skala === 'punkte15' ? STUFEN.findIndex((s) => wert >= s.punkte[1]) : Math.min(5, Math.max(0, Math.round(wert) - 1))

/** Auswahl je Kriterium: Index der Stufe (0 = Sehr gut … 5 = Ungenügend) oder null; bei MSS optional genaue Punkte */
export type RasterWahl = (number | null)[]

/** Mittlerer Punktwert einer Stufe (wie in der Methodenbox: 14, 11, 8, 5, 2, 0) */
export const punkteMitte = (stufe: number) => { const p = STUFEN[stufe].punkte; return p[0] ? p[1] + 1 : 0 }

/** Anteil jedes Kriteriums an der Gesamtnote in Prozent */
export function anteile(r: RasterDef): number[] {
  const summe = (b: string) => r.kriterien.filter((k) => k.bereich === b).reduce((s, k) => s + (Number(k.gewicht) || 0), 0) || 1
  const pz = (b: string) => r.bereiche.find((x) => x.id === b)?.prozent ?? 0
  return r.kriterien.map((k) => (pz(k.bereich) * (Number(k.gewicht) || 0)) / summe(k.bereich))
}

/**
 * Note aus dem Raster. Nicht bewertete Kriterien werden herausgerechnet (wie in der Methodenbox).
 * 1–6: Dezimalnote (2 Stellen); Notenpunkte: ganze Punkte.
 */
export function rasterNote(r: RasterDef, wahl: RasterWahl, skala: Notenskala, punkte: (number | null | undefined)[] = []): number | undefined {
  if (mitTeilnoten(r)) return teilnotenGesamt(r, wahl, skala, punkte).note
  return mitGruppenwert(r, wahl, skala, punkte)
}

/** Note aus dem Raster; gruppe verändert dabei den ungerundeten Teil aus den Teamkriterien (Peer-Bewertung) */
export function mitGruppenwert(r: RasterDef, wahl: RasterWahl, skala: Notenskala, punkte: (number | null | undefined)[] = [], gruppe?: (wert: number) => number): number | undefined {
  const a = anteile(r)
  const teil = (eb: Ebene) => {
    const idx = r.kriterien.map((_, i) => i).filter((i) => wahl[i] != null && a[i] > 0 && ebeneVon(r.kriterien[i]) === eb)
    const g = idx.reduce((s, i) => s + a[i], 0)
    return { g, summe: idx.reduce((s, i) => s + kriteriumWert(r, i, wahl, skala, punkte) * a[i], 0) }
  }
  const t = teil('gruppe'), e = teil('einzeln')
  if (!(t.g + e.g)) return undefined
  return gerundet(((gruppe && t.g ? gruppe(t.summe / t.g) * t.g : t.summe) + e.summe) / (t.g + e.g), skala)
}

// erst Rechenungenauigkeiten entfernen: 0,6 · 8 + 0,4 · 9,25 ist 8,5 und nicht 8,499…
export const gerundet = (x: number, skala: Notenskala) => { const g = Math.round(x * 1e6) / 1e6; return skala === 'punkte15' ? Math.round(g) : Math.round(g * 100) / 100 }

const kriteriumWert = (r: RasterDef, i: number, wahl: RasterWahl, skala: Notenskala, punkte: (number | null | undefined)[]) =>
  skala === 'punkte15' ? punkte[i] ?? punkteMitte(wahl[i]!) : (r.kriterien[i].frei ? punkte[i] : undefined) ?? wahl[i]! + 1

export interface Teilergebnis { bereich: RasterBereich; /** ungerundet */ wert?: number; offen: number }

/** Ungerundete Teilnote je Bereich aus den bewerteten Kriterien */
export function teilergebnisse(r: RasterDef, wahl: RasterWahl, skala: Notenskala, punkte: (number | null | undefined)[] = []): Teilergebnis[] {
  return r.bereiche.map((bereich) => {
    const alle = r.kriterien.map((_, i) => i).filter((i) => r.kriterien[i].bereich === bereich.id && r.kriterien[i].gewicht > 0)
    return { bereich, ...teilWert(r, alle, wahl, skala, punkte) }
  })
}

/** Ungerundetes, gewichtetes Mittel der genannten Kriterien, soweit sie bewertet sind */
export function teilWert(r: RasterDef, kriterien: number[], wahl: RasterWahl, skala: Notenskala, punkte: (number | null | undefined)[] = []): { wert?: number; offen: number } {
  const da = kriterien.filter((i) => wahl[i] != null)
  // Fehlt in einer Teilnote ein Kriterium, zählt die Teilnote trotzdem mit ihrem vollen Gewicht
  const voll = new Map<string, number>(), bewertet = new Map<string, number>()
  const teil = (i: number) => r.kriterien[i].teil?.id ?? ''
  for (const i of kriterien) voll.set(teil(i), (voll.get(teil(i)) ?? 0) + r.kriterien[i].gewicht)
  for (const i of da) bewertet.set(teil(i), (bewertet.get(teil(i)) ?? 0) + r.kriterien[i].gewicht)
  const gew = (i: number) => r.kriterien[i].gewicht * (teil(i) && bewertet.get(teil(i)) ? voll.get(teil(i))! / bewertet.get(teil(i))! : 1)
  const g = da.reduce((s, i) => s + gew(i), 0)
  return { offen: kriterien.length - da.length, wert: g ? da.reduce((s, i) => s + kriteriumWert(r, i, wahl, skala, punkte) * gew(i), 0) / g : undefined }
}

export interface TeilSpalte { id: string; titel: string; /** Anteil an der Gesamtnote in Prozent */ anteil: number; kriterien: number[]; bereich: boolean }

/** Spalten zum Vergleichen: je Bereich die Teilnote, dahinter die Teilnoten bzw. Kategorien („Lexik: …“ und „Lexik: …“ zusammen). Was nicht zählt, fehlt. */
export function teilSpalten(r: RasterDef): TeilSpalte[] {
  const a = anteile(r)
  return r.bereiche.flatMap((b) => {
    const alle = r.kriterien.map((_, i) => i).filter((i) => r.kriterien[i].bereich === b.id && r.kriterien[i].gewicht > 0)
    if (!alle.length) return []
    const gruppen = new Map<string, number[]>()
    for (const i of alle) {
      const k = r.kriterien[i]
      const name = k.teil ? k.teil.name : k.frei ? k.titel : k.titel.split(':')[0].trim()
      gruppen.set(name, [...(gruppen.get(name) ?? []), i])
    }
    const spalte = (titel: string, kriterien: number[], bereich: boolean): TeilSpalte => ({ id: `${b.id}|${bereich ? '' : titel}`, titel, kriterien, bereich, anteil: kriterien.reduce((s, i) => s + a[i], 0) })
    return [spalte(b.name, alle, true), ...[...gruppen].map(([t, k]) => spalte(t, k, false))]
  })
}

/** Gesamtnote aus den Bereichen: Das Verhältnis (z. B. 60 : 40) bleibt auch dann, wenn einzelne Teilnoten noch fehlen. */
export function teilnotenGesamt(r: RasterDef, wahl: RasterWahl, skala: Notenskala, punkte: (number | null | undefined)[] = []): { note?: number; gekappt: boolean; teile: Teilergebnis[] } {
  const teile = teilergebnisse(r, wahl, skala, punkte)
  const da = teile.filter((t) => t.wert != null && t.bereich.prozent > 0)
  const g = da.reduce((s, t) => s + t.bereich.prozent, 0)
  if (!g) return { gekappt: false, teile }
  const note = gerundet(da.reduce((s, t) => s + t.wert! * t.bereich.prozent, 0) / g, skala)
  const gekappt = !!r.sperrklausel && skala === 'punkte15' && note > 3 && da.some((t) => t.wert === 0 && !t.offen)
  return { note: gekappt ? 3 : note, gekappt, teile }
}

/** Anzahl der noch nicht bewerteten Kriterien (Gewicht 0 zählt nicht mit) */
export function offeneKriterien(r: RasterDef, wahl: RasterWahl, ebene?: Ebene): number {
  const a = anteile(r)
  return r.kriterien.filter((k, i) => a[i] > 0 && wahl[i] == null && (!ebene || ebeneVon(k) === ebene)).length
}

export const vollstaendig = (r: RasterDef, wahl?: RasterWahl) => !!wahl && offeneKriterien(r, wahl) === 0

// ---------- Gewichtung anpassen ----------

/** Was einzeln gewichtet wird: jedes Kriterium, aber die Kriterien einer Teilnote nur zusammen */
export function gewichtEinheiten(r: RasterDef, bereich: string): { id: string; titel: string; gewicht: number; stellen: number[] }[] {
  const liste: { id: string; titel: string; gewicht: number; stellen: number[] }[] = []
  r.kriterien.forEach((k, i) => {
    if (k.bereich !== bereich) return
    const da = k.teil && liste.find((x) => x.id === k.teil!.id)
    if (da) { da.gewicht = Math.round((da.gewicht + k.gewicht) * 1e6) / 1e6; da.stellen.push(i) }
    else liste.push({ id: k.teil?.id ?? k.id, titel: k.teil?.name ?? k.titel, gewicht: k.gewicht, stellen: [i] })
  })
  return liste
}
export const gewichtSetzen = (r: RasterDef, stellen: number[], gewicht: number): RasterDef =>
  ({ ...r, kriterien: r.kriterien.map((k, i) => (stellen.includes(i) ? { ...k, gewicht: Math.max(0, gewicht) / stellen.length } : k)) })

/** Prozent eines Bereichs setzen; bei genau zwei Bereichen ergänzt der andere auf 100 */
export function bereichProzentSetzen(r: RasterDef, i: number, prozent: number): RasterDef {
  const p = Math.min(100, Math.max(0, prozent))
  const rest = Math.round((100 - p) * 100) / 100
  return { ...r, bereiche: r.bereiche.map((b, j) => (j === i ? { ...b, prozent: p } : r.bereiche.length === 2 ? { ...b, prozent: rest } : b)) }
}

/** Bereiche ergeben 100 % und mindestens ein Kriterium zählt */
export const gewichtungGueltig = (r: RasterDef) => Math.abs(r.bereiche.reduce((s, b) => s + b.prozent, 0) - 100) < 0.01 && anteile(r).some((x) => x > 0)

export const gleicheGewichte = (a: RasterDef, b: RasterDef) =>
  a.bereiche.every((x, i) => x.prozent === b.bereiche[i]?.prozent) && a.kriterien.every((x, i) => x.gewicht === b.kriterien[i]?.gewicht)

/** Raster mit den Gewichten einer Vorlage; undefined, wenn Bereiche oder Kriterien nicht mehr zusammenpassen */
export function gewichteAus(r: RasterDef, v: RasterDef): RasterDef | undefined {
  const passt = r.bereiche.length === v.bereiche.length && r.bereiche.every((b, i) => b.id === v.bereiche[i].id)
    && r.kriterien.length === v.kriterien.length && r.kriterien.every((k, i) => k.titel === v.kriterien[i].titel && k.bereich === v.kriterien[i].bereich)
  return passt ? { ...r, bereiche: r.bereiche.map((b, i) => ({ ...b, prozent: v.bereiche[i].prozent })), kriterien: r.kriterien.map((k, i) => ({ ...k, gewicht: v.kriterien[i].gewicht })) } : undefined
}

export function leeresRaster(name = ''): RasterDef {
  return {
    name,
    bereiche: [{ id: 'fach', name: 'Fachkompetenz', prozent: 75 }, { id: 'methode', name: 'Methodenkompetenz', prozent: 25 }],
    kriterien: [{ id: 'k1', titel: '', bereich: 'fach', gewicht: 1, stufen: ['', '', '', '', '', ''] }],
  }
}

// ---------- Methodenbox ----------

/** Rohdaten aus der Methodenbox (js/daten.js: window.METHODEN, window.FACH_STANDARD) */
export interface MbKriterium { ref?: string; bereich?: string; titel?: string; gewicht?: number; stufen?: unknown[] }
export interface MbMethode { id: string; titel: string; icon?: string; raster: null | { gewichte: Record<string, number>; kriterien: MbKriterium[]; quellenAus?: boolean } }
export interface MbFach { id: string; titel: string; stufen: unknown[] }

const BEREICH_NAME: Record<string, string> = { fach: 'Fachkompetenz', methode: 'Methodenkompetenz' }
const text = (x: unknown) => (typeof x === 'string' ? x : x && typeof x === 'object' && 'text' in x ? String((x as { text: unknown }).text) : '')

/** Methodenbox-Raster in das Notenbuch-Format übersetzen (Fachkompetenz-Bausteine aufgelöst, Quellen ergänzt wie dort) */
export function ausMethodenbox(m: MbMethode, fach: MbFach[]): RasterDef | null {
  if (!m.raster?.kriterien?.length) return null
  const F = new Map(fach.map((f) => [f.id, f]))
  const roh = [...m.raster.kriterien]
  if (!m.raster.quellenAus && !roh.some((k) => k.ref === 'f-quellen') && F.has('f-quellen')) roh.push({ ref: 'f-quellen', gewicht: 1 })
  const kriterien: RasterKriterium[] = roh.map((k, i) => {
    const f = k.ref ? F.get(k.ref) : undefined
    const stufen = (k.stufen ?? f?.stufen ?? []).map(text)
    return {
      id: k.ref ?? `k${i + 1}`,
      titel: String(k.titel || f?.titel || `Kriterium ${i + 1}`),
      bereich: k.ref ? 'fach' : String(k.bereich || 'methode'),
      gewicht: Number(k.gewicht) || 1,
      stufen: Array.from({ length: 6 }, (_, j) => stufen[j] ?? ''),
      ...((k as { ebene?: unknown }).ebene === 'einzeln' || (k as { ebene?: unknown }).ebene === 'gruppe' ? { ebene: (k as { ebene: Ebene }).ebene } : {}),
    }
  })
  const bereichIds = [...new Set([...Object.keys(m.raster.gewichte), ...kriterien.map((k) => k.bereich)])]
  return {
    name: `${m.icon ? m.icon + ' ' : ''}${m.titel}`,
    quelle: 'Methodenbox',
    methodeId: m.id,
    bereiche: bereichIds.map((id) => ({ id, name: BEREICH_NAME[id] ?? id, prozent: Number(m.raster!.gewichte[id]) || 0 })),
    kriterien,
  }
}

// ---------- JSON-Import (z. B. aus einer KI) ----------

/** Prompt zum Kopieren: erzeugt ein Raster im Notenbuch-JSON-Format */
export const RASTER_PROMPT = `Erstelle ein Bewertungsraster für die Berufsbildende Schule als JSON – nur das JSON, ohne Erklärungen.

Thema / Handlungsprodukt: [HIER EINTRAGEN, z. B. „Präsentation zum Thema Kaufvertrag, Klasse 11, Wirtschaft“]
Besondere Wünsche: [optional, z. B. „Fachkompetenz 60 %, Methodenkompetenz 40 %“, „Kriterium Zeitmanagement aufnehmen“]

Regeln:
- Genau 6 Stufen je Kriterium, in dieser Reihenfolge: sehr gut, gut, befriedigend, ausreichend, mangelhaft, ungenügend.
- Jede Stufe ist eine kurze, beobachtbare Beschreibung (ein Satz), klar von den Nachbarstufen abgegrenzt.
- Bereiche mit Prozentanteil an der Gesamtnote; die Prozente der Bereiche ergeben zusammen 100.
- „gewicht“ ist das relative Gewicht des Kriteriums innerhalb seines Bereichs (1 = normal, 2 = doppelt).
- 3 bis 8 Kriterien insgesamt.
- „ebene“: "gruppe" für Kriterien, die bei Teamarbeit für das ganze Team gelten (z. B. Inhalt, Gestaltung), "einzeln" für Kriterien, die jede Person einzeln betreffen (z. B. Vortrag, verbales Verhalten, Rückfragen).

Format (genau so):
{
  "name": "Präsentation Kaufvertrag",
  "bereiche": [
    { "id": "fach", "name": "Fachkompetenz", "prozent": 70 },
    { "id": "methode", "name": "Methodenkompetenz", "prozent": 30 }
  ],
  "kriterien": [
    {
      "titel": "Fachliche Richtigkeit",
      "bereich": "fach",
      "gewicht": 2,
      "ebene": "gruppe",
      "stufen": ["…", "…", "…", "…", "…", "…"]
    }
  ]
}`

export type RasterImport = { ok: true; raster: RasterDef[] } | { ok: false; fehler: string }

/**
 * Liest ein oder mehrere Raster aus JSON. Großzügig: akzeptiert auch Text mit ```json-Block drumherum,
 * „titel“ statt „name“, „gewichte: {fach: 75, methode: 25}“ statt „bereiche“ und Stufen als Objekte mit „text“.
 */
export function rasterAusJson(eingabe: string): RasterImport {
  const t = eingabe.trim()
  const start = Math.min(...['{', '['].map((z) => t.indexOf(z)).filter((i) => i >= 0))
  const ende = Math.max(t.lastIndexOf('}'), t.lastIndexOf(']'))
  if (!Number.isFinite(start) || ende < start) return { ok: false, fehler: 'Kein JSON gefunden.' }
  let d: unknown
  try { d = JSON.parse(t.slice(start, ende + 1)) } catch (e) { return { ok: false, fehler: `Das JSON ist fehlerhaft: ${(e as Error).message}` } }
  const liste = Array.isArray(d) ? d : (d as { raster?: unknown[] })?.raster && Array.isArray((d as { raster: unknown[] }).raster) ? (d as { raster: unknown[] }).raster : [d]
  const raster: RasterDef[] = []
  for (const [n, roh] of liste.entries()) {
    const x = roh as Record<string, unknown>
    const wo = liste.length > 1 ? `Raster ${n + 1}: ` : ''
    if (!x || typeof x !== 'object') return { ok: false, fehler: `${wo}kein Objekt.` }
    const name = String(x.name ?? x.titel ?? '').trim()
    if (!name) return { ok: false, fehler: `${wo}„name“ fehlt.` }
    let bereiche: RasterBereich[]
    if (Array.isArray(x.bereiche)) {
      bereiche = (x.bereiche as Record<string, unknown>[]).map((b, i) => ({ id: String(b.id ?? b.name ?? `b${i + 1}`), name: String(b.name ?? b.id ?? `Bereich ${i + 1}`), prozent: Number(b.prozent ?? b.anteil) || 0 }))
    } else if (x.gewichte && typeof x.gewichte === 'object') {
      bereiche = Object.entries(x.gewichte as Record<string, number>).map(([id, p]) => ({ id, name: BEREICH_NAME[id] ?? id, prozent: Number(p) || 0 }))
    } else bereiche = [{ id: 'gesamt', name: 'Gesamt', prozent: 100 }]
    if (!Array.isArray(x.kriterien) || !x.kriterien.length) return { ok: false, fehler: `${wo}„kriterien“ fehlen.` }
    const kriterien: RasterKriterium[] = []
    for (const [i, kr] of (x.kriterien as Record<string, unknown>[]).entries()) {
      const titel = String(kr.titel ?? kr.name ?? '').trim()
      if (!titel) return { ok: false, fehler: `${wo}Kriterium ${i + 1} hat keinen Titel.` }
      const stufen = (Array.isArray(kr.stufen) ? kr.stufen : []).map(text)
      if (stufen.length > 6) return { ok: false, fehler: `${wo}„${titel}“ hat ${stufen.length} Stufen – es dürfen höchstens 6 sein.` }
      let bereich = String(kr.bereich ?? bereiche[0].id)
      const passt = bereiche.find((b) => b.id === bereich || b.name.toLowerCase() === bereich.toLowerCase())
      if (passt) bereich = passt.id
      else bereiche.push({ id: bereich, name: BEREICH_NAME[bereich] ?? bereich, prozent: 0 })
      kriterien.push({ id: `k${i + 1}`, titel, bereich, gewicht: Number(kr.gewicht) > 0 ? Number(kr.gewicht) : 1, stufen: Array.from({ length: 6 }, (_, j) => stufen[j] ?? ''),
        ...(/^(einzeln|einzel|individuell)$/i.test(String(kr.ebene ?? '')) ? { ebene: 'einzeln' as const } : /^(gruppe|team)$/i.test(String(kr.ebene ?? '')) ? { ebene: 'gruppe' as const } : {}) })
    }
    const summe = bereiche.reduce((s, b) => s + b.prozent, 0)
    if (Math.abs(summe - 100) > 0.01) return { ok: false, fehler: `${wo}Die Bereiche ergeben ${summe} % statt 100 %.` }
    raster.push({ name, bereiche: bereiche.filter((b) => kriterien.some((k) => k.bereich === b.id) || b.prozent > 0), kriterien })
  }
  return { ok: true, raster }
}

/** Raster als JSON (zum Weitergeben an Kolleg:innen) */
export const rasterAlsJson = (r: RasterDef) => JSON.stringify({ name: r.name, bereiche: r.bereiche, kriterien: r.kriterien.map((k) => ({ titel: k.titel, bereich: k.bereich, gewicht: k.gewicht, ebene: ebeneVon(k), stufen: k.stufen })) }, null, 2)

// ---------- Übergabe aus der Methodenbox: #/uebernahme/<base64url-JSON> ----------
// { v: 1, quelle: 'methodenbox', methode, titel?, gruppe?, datum?, skala: 'note' | 'mss',
//   raster: { name, bereiche, kriterien }, personen: [{ name, wahl: [0–5 | null], punkte?: [n | null], note? }] }
// Namen und Noten stehen nur im Link-Anker (geht an keinen Server) und werden sofort aus der Adresse entfernt.

export interface UebergabePerson { name: string; wahl: RasterWahl; punkte: (number | null)[]; note?: number }
export interface Uebergabe {
  methode: string; titel: string; gruppe: string; datum?: string
  skala: Notenskala; raster: RasterDef; personen: UebergabePerson[]
}

export function b64urlZuText(b64: string): string {
  const t = b64.replace(/-/g, '+').replace(/_/g, '/')
  return new TextDecoder().decode(Uint8Array.from(atob(t + '==='.slice((t.length + 3) % 4)), (c) => c.charCodeAt(0)))
}
export function textZuB64url(text: string): string {
  let bin = ''
  new TextEncoder().encode(text).forEach((b) => { bin += String.fromCharCode(b) })
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export function uebergabeLesen(b64: string): Uebergabe | null {
  try {
    const d = JSON.parse(b64urlZuText(b64)) as Record<string, unknown>
    const r = rasterAusJson(JSON.stringify(d.raster))
    if (!r.ok) return null
    const raster = { ...r.raster[0], quelle: 'Methodenbox', methodeId: typeof d.methodeId === 'string' ? d.methodeId : undefined }
    const n = raster.kriterien.length
    const stufe = (x: unknown) => (typeof x === 'number' && Number.isInteger(x) && x >= 0 && x <= 5 ? x : null)
    const zahl = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? x : null)
    const personen = (Array.isArray(d.personen) ? d.personen : []).slice(0, 80).map((p: Record<string, unknown>) => ({
      name: String(p.name ?? '').trim(),
      wahl: Array.from({ length: n }, (_, i) => stufe((p.wahl as unknown[])?.[i])),
      punkte: Array.from({ length: n }, (_, i) => zahl((p.punkte as unknown[])?.[i])),
      note: zahl(p.note) ?? undefined,
    })).filter((p) => p.name)
    if (!personen.length) return null
    return {
      methode: String(d.methode ?? raster.name), titel: String(d.titel ?? '').trim(), gruppe: String(d.gruppe ?? '').trim(),
      datum: typeof d.datum === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d.datum) ? d.datum : undefined,
      skala: d.skala === 'mss' || d.skala === 'punkte15' ? 'punkte15' : 'note1bis6', raster, personen,
    }
  } catch { return null }
}

/** Note für das Notenbuch: die der Methodenbox (mit Kolloquium/Kappung), wenn die Skala passt – sonst aus den Stufen neu gerechnet. */
export function uebergabeNote(u: Uebergabe, p: UebergabePerson, skala: Notenskala): number | undefined {
  if (p.note != null && u.skala === skala) {
    const n = skala === 'punkte15' ? Math.round(p.note) : Math.round(p.note * 100) / 100
    if (skala === 'punkte15' ? n >= 0 && n <= 15 : n >= 1 && n <= 6) return n
  }
  return rasterNote(u.raster, p.wahl, skala, skala === u.skala ? p.punkte : [])
}
