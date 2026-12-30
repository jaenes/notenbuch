import { parseNote, leseZahl, type Rechenregeln } from './notenformat'
import { wertAusPunkten, type Notenschluessel, type Rundung } from './schluessel'

export type Rohwert =
  | { art: 'note'; text: string }
  | { art: 'punkte'; wert: number }
  | { art: 'prozent'; wert: number }

export interface ImportEintrag {
  externeId?: string
  vorname: string
  nachname: string
  wert?: Rohwert
  fehlt: boolean
  kommentar?: string
}

export interface ImportBewertung {
  titel: string
  datum?: string
  kategorie?: string
  gewicht: number
  halbjahr?: number
  maxPunkte?: number
  eintraege: ImportEintrag[]
}

export interface ImportPaket {
  quelle: string
  skala?: string
  bewertungen: ImportBewertung[]
}

export const anzeigename = (e: { vorname: string; nachname: string }) => `${e.vorname} ${e.nachname}`.trim()

export function umrechnen(roh: Rohwert, maxPunkte: number | undefined, s: Notenschluessel, r: Rechenregeln, rundung: Rundung = 'exakt') {
  switch (roh.art) {
    case 'note': return parseNote(roh.text, r)
    case 'punkte': return maxPunkte && maxPunkte > 0 ? wertAusPunkten(s, roh.wert, maxPunkte, rundung) : undefined
    case 'prozent': return wertAusPunkten(s, roh.wert, 100)
  }
}

// ---------- Namensabgleich ----------

export function normalisiert(s: string): string {
  return s
    .replace(/ß/g, 'ss')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .join(' ')
}

export interface Kandidat { id: string; vorname: string; nachname: string; externeId?: string }

/** Findet den passenden Schüler; undefined bei keinem oder mehreren gleich guten Treffern. */
export function finde(vorname: string, nachname: string, externeId: string | undefined, kandidaten: Kandidat[]) {
  if (externeId) {
    const t = kandidaten.filter((k) => k.externeId === externeId)
    if (t.length === 1) return t[0].id
  }
  const gesucht = normalisiert(`${vorname} ${nachname}`)
  if (!gesucht) return undefined
  const exakt = kandidaten.filter(
    (k) => normalisiert(`${k.vorname} ${k.nachname}`) === gesucht || normalisiert(`${k.nachname} ${k.vorname}`) === gesucht,
  )
  if (exakt.length === 1) return exakt[0].id
  if (exakt.length > 1) return undefined
  const woerter = [...new Set(gesucht.split(' '))].sort().join(' ')
  const menge = kandidaten.filter(
    (k) => [...new Set(normalisiert(`${k.vorname} ${k.nachname}`).split(' '))].sort().join(' ') === woerter,
  )
  return menge.length === 1 ? menge[0].id : undefined
}

// ---------- HeLP Desk ----------

export const HELPDESK_FORMAT = 'help-desk/prozessnoten'

export function leseHelpDesk(text: string): ImportPaket {
  let d: any
  try {
    d = JSON.parse(text)
  } catch {
    throw new Error('Die Datei ist kein gültiges JSON.')
  }
  if (d?.format !== HELPDESK_FORMAT) {
    throw new Error(`Unbekanntes Format „${d?.format ?? '–'}“. Erwartet wird „${HELPDESK_FORMAT}“.`)
  }
  if (!Array.isArray(d.bewertungen)) throw new Error('„bewertungen“ fehlt in der Datei.')
  const schueler: Record<string, { vorname: string; nachname: string }> = {}
  for (const s of d.schueler ?? []) schueler[String(s.id)] = { vorname: s.vorname ?? '', nachname: s.nachname ?? '' }

  const bewertungen: ImportBewertung[] = d.bewertungen.map((b: any) => {
    if (typeof b.titel !== 'string') throw new Error('Eine Bewertung hat keinen Titel.')
    const eintraege: ImportEintrag[] = (b.noten ?? []).map((n: any) => {
      let vorname = n.vorname ?? ''
      let nachname = n.nachname ?? ''
      const id = n.schuelerId != null ? String(n.schuelerId) : undefined
      if (id && !vorname && !nachname) {
        const s = schueler[id]
        if (!s) throw new Error(`Schüler-ID „${id}“ steht nicht in der Schülerliste der Datei.`)
        vorname = s.vorname
        nachname = s.nachname
      }
      let wert: Rohwert | undefined
      if (n.note != null) wert = { art: 'note', text: String(n.note) }
      else if (typeof n.punkte === 'number') wert = { art: 'punkte', wert: n.punkte }
      else if (typeof n.prozent === 'number') wert = { art: 'prozent', wert: n.prozent }
      return { externeId: id, vorname, nachname, wert, fehlt: n.fehlt === true, kommentar: n.kommentar }
    })
    const datum = typeof b.datum === 'string' ? b.datum.slice(0, 10) : undefined
    return {
      titel: b.titel, datum: /^\d{4}-\d{2}-\d{2}$/.test(datum ?? '') ? datum : undefined,
      kategorie: b.kategorie, gewicht: typeof b.gewicht === 'number' ? b.gewicht : 1,
      halbjahr: b.halbjahr === 1 || b.halbjahr === 2 ? b.halbjahr : undefined,
      maxPunkte: typeof b.maxPunkte === 'number' ? b.maxPunkte : undefined, eintraege,
    }
  })
  return { quelle: 'HeLP Desk', skala: d.skala, bewertungen }
}

// ---------- CSV (z. B. Correcto) ----------

export interface CSVTabelle { kopf: string[]; zeilen: string[][] }

/** Zerlegt CSV-Text in Zellen; das Trennzeichen (; , Tab) ergibt sich aus den ersten Zeilen. */
export function leseZeilen(roh: string): string[][] {
  const t = roh.replace(/^\uFEFF/, '').replace(/^sep=.\r?\n/i, '')
  const anfang = t.split(/\r?\n/).filter((z) => z.trim()).slice(0, 10).map((z) => z.replace(/"[^"]*"/g, ''))
  // in den meisten Zeilen vorhanden zählt mehr als häufig: „Bauer, Anna;2,3;1,7“ trennt mit Semikolon
  const rang = (c: string) => { const n = anfang.map((z) => z.split(c).length - 1); return n.filter(Boolean).length * 1000 + (c === ',' ? 0 : 500) * (n.some(Boolean) ? 1 : 0) + n.reduce((x, y) => x + y, 0) }
  const trenner = [';', ',', '\t'].reduce((x, y) => (rang(y) > rang(x) ? y : x))
  const zeilen: string[][] = []
  let zeile: string[] = []
  let feld = ''
  let zitat = false
  for (let i = 0; i < t.length; i++) {
    const c = t[i]
    if (zitat) {
      if (c === '"') {
        if (t[i + 1] === '"') { feld += '"'; i++ } else zitat = false
      } else feld += c
    } else if (c === '"') zitat = true
    else if (c === trenner) { zeile.push(feld); feld = '' }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && t[i + 1] === '\n') i++
      zeile.push(feld); feld = ''
      if (zeile.some((f) => f.trim())) zeilen.push(zeile)
      zeile = []
    } else feld += c
  }
  zeile.push(feld)
  if (zeile.some((f) => f.trim())) zeilen.push(zeile)
  return zeilen.map((z) => z.map((f) => f.trim()))
}

export function leseCSV(roh: string): CSVTabelle {
  const [kopf = [], ...zeilen] = leseZeilen(roh)
  return { kopf, zeilen }
}

export interface Zuordnung {
  vorname?: number; nachname?: number; name?: number; punkte?: number; note?: number; prozent?: number
}

export interface NamenZuordnung { vorname?: number; nachname?: number; name?: number; klasse?: number; geburtsdatum?: number }

const spalteFinden = (kopf: string[], woerter: string[]) => {
  const n = kopf.map(normalisiert)
  for (const w of woerter) { const i = n.indexOf(w); if (i >= 0) return i }
  const i = n.findIndex((k) => woerter.some((w) => k.startsWith(w + ' ')))
  return i >= 0 ? i : undefined
}

/** Namensspalten an der Überschrift erkennen (deutsch, englisch, spanisch, Untis: longName/foreName). */
export function namenSpalten(kopf: string[]): NamenZuordnung {
  const z: NamenZuordnung = {
    vorname: spalteFinden(kopf, ['vorname', 'vornamen', 'rufname', 'first name', 'firstname', 'forename', 'given name', 'nombre']),
    nachname: spalteFinden(kopf, ['nachname', 'familienname', 'zuname', 'langname', 'last name', 'lastname', 'longname', 'surname', 'family name', 'apellidos', 'apellido']),
    klasse: spalteFinden(kopf, ['klasse', 'klasse name', 'stammklasse', 'class']),
    geburtsdatum: spalteFinden(kopf, ['geburtsdatum', 'geburtstag', 'geb datum', 'geb', 'geboren', 'birthdate', 'birth date', 'date of birth', 'birthday']),
  }
  if (z.vorname != null && z.nachname != null) return z
  const name = spalteFinden(kopf, ['name', 'schuler', 'schueler', 'schuler in', 'schulerin', 'schulername', 'student', 'students', 'student name', 'full name', 'alumno'])
  // „Name; Vorname“: dann ist „Name“ der Nachname
  if (z.vorname != null && name != null) z.nachname = name
  else z.name = name
  return z
}

export function vorschlag(kopf: string[]): Zuordnung {
  const finde = (woerter: string[]) => spalteFinden(kopf, woerter)
  const { klasse: _, geburtsdatum: _g, ...z }: NamenZuordnung & Zuordnung = namenSpalten(kopf)
  z.punkte = finde(['punkte', 'erreichte punkte', 'punktzahl', 'points', 'score', 'be'])
  z.note = finde(['note', 'grade', 'notenpunkte'])
  // „%“ wird beim Normalisieren entfernt – darum Original prüfen
  const p = finde(['prozent', 'percent'])
  z.prozent = p ?? (kopf.findIndex((k) => k.trim() === '%') >= 0 ? kopf.findIndex((k) => k.trim() === '%') : undefined)
  return z
}

export function zuBewertung(t: CSVTabelle, z: Zuordnung, titel: string, maxPunkte?: number): ImportBewertung {
  const zelle = (zeile: string[], i?: number) => (i != null && i < zeile.length && zeile[i] !== '' ? zeile[i] : undefined)
  const zahl = (s?: string) => (s == null ? undefined : leseZahl(s.replace('%', '')))
  const eintraege: ImportEintrag[] = []
  for (const zeile of t.zeilen) {
    let vorname = zelle(zeile, z.vorname) ?? ''
    let nachname = zelle(zeile, z.nachname) ?? ''
    const voll = zelle(zeile, z.name)
    if (!vorname && !nachname && voll) {
      if (voll.includes(',')) {
        const [n, v] = voll.split(',', 2).map((x) => x.trim())
        nachname = n; vorname = v ?? ''
      } else {
        const w = voll.split(/\s+/)
        nachname = w.pop() ?? ''
        vorname = w.join(' ')
      }
    }
    if (!vorname && !nachname) continue
    let wert: Rohwert | undefined
    const p = zahl(zelle(zeile, z.punkte))
    const n = zelle(zeile, z.note)
    const pr = zahl(zelle(zeile, z.prozent))
    if (p != null) wert = { art: 'punkte', wert: p }
    else if (n != null) wert = { art: 'note', text: n }
    else if (pr != null) wert = { art: 'prozent', wert: pr }
    eintraege.push({ vorname, nachname, wert, fehlt: wert == null })
  }
  return { titel, gewicht: 1, maxPunkte, eintraege }
}
