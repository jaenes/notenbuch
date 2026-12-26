// KI-Schnittstelle: Eine KI liefert einen „Auftrag“ als JSON (welche Spalte, welche Noten).
// Hier wird er nur gelesen. Zuordnen und Prüfen: daten/ki.ts, Bestätigen durch die Lehrkraft: ui/ki.tsx.

import { normalisiert } from './importe'
import type { HelpErgebnis, HelpNiveau, HelpZusatz } from './help'
import { ZUSAETZE } from './help'
import type { Eintragsstatus } from './rechner'
import { STUFEN } from './raster'

export interface KiVersuch { niveau: HelpNiveau; ergebnis: HelpErgebnis; datum?: string }
export interface KiEintrag {
  schueler: string
  note?: string
  punkte?: number
  status?: Eintragsstatus
  /** Kriterium → Stufe 0–5 */
  raster?: { kriterium: string; stufe: number }[]
  versuche?: KiVersuch[]
  zusaetze?: HelpZusatz[]
  kommentar?: string
  /** Angabe nicht lesbar – der Eintrag wird nicht übernommen */
  fehler?: string
}
export interface KiAuftrag {
  lerngruppe: string
  leistung: {
    titel: string
    neu: boolean
    art?: 'note' | 'punkte' | 'help'
    kategorie?: string
    datum?: string
    halbjahr?: 1 | 2
    maxPunkte?: number
    gewicht?: number
  }
  eintraege: KiEintrag[]
}
export type KiErgebnis = { ok: true; auftraege: KiAuftrag[] } | { ok: false; fehler: string }

type Roh = Record<string, unknown>
const text = (x: unknown) => (typeof x === 'string' || typeof x === 'number' ? String(x).trim() : '')
const zahl = (x: unknown): number | undefined => {
  if (typeof x === 'number') return Number.isFinite(x) ? x : undefined
  const t = text(x).replace(',', '.')
  return /^\d+(\.\d+)?$/.test(t) ? Number(t) : undefined
}
const datum = (x: unknown): string | undefined => {
  const t = text(x)
  const de = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(t)
  const iso = de ? `${de[3]}-${de[2].padStart(2, '0')}-${de[1].padStart(2, '0')}` : t
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return undefined
  const d = new Date(iso + 'T12:00:00Z')
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === iso ? iso : undefined
}

const STATUS: Record<string, Eintragsstatus> = {
  e: 'fehlt', entschuldigt: 'fehlt', fehlt: 'fehlt', 'entschuldigt gefehlt': 'fehlt',
  u: 'unentschuldigt', unentschuldigt: 'unentschuldigt', nf6: 'unentschuldigt', nf00: 'unentschuldigt', 'unentschuldigt gefehlt': 'unentschuldigt',
  nf: 'nichtGewertet', 'nicht feststellbar': 'nichtGewertet',
}
const ERGEBNIS: Record<string, HelpErgebnis> = {
  bestanden: 'bestanden', ja: 'bestanden', nicht: 'nicht', 'nicht bestanden': 'nicht', nein: 'nicht', offen: 'offen',
}

function stufeVon(x: unknown): number | undefined {
  const n = zahl(x)
  if (n != null) return Number.isInteger(n) && n >= 1 && n <= 6 ? n - 1 : undefined
  const i = STUFEN.findIndex((s) => normalisiert(s.name) === normalisiert(text(x)))
  return i >= 0 ? i : undefined
}

function eintragLesen(r: Roh): KiEintrag {
  const e: KiEintrag = { schueler: text(r.schueler ?? r.name) }
  const fehler: string[] = []
  const da = (x: unknown) => x != null && x !== ''
  if (!e.schueler) fehler.push('Name fehlt')
  if (da(r.note)) { e.note = text(r.note); if (!e.note) fehler.push('Note nicht lesbar') }
  if (da(r.punkte)) { e.punkte = zahl(r.punkte); if (e.punkte == null) fehler.push(`Punkte „${text(r.punkte)}“ nicht lesbar`) }
  if (da(r.status)) { e.status = STATUS[normalisiert(text(r.status))]; if (!e.status) fehler.push(`Status „${text(r.status)}“ unbekannt`) }
  if (da(r.raster)) {
    e.raster = []
    if (typeof r.raster !== 'object' || Array.isArray(r.raster)) fehler.push('Raster nicht lesbar')
    else for (const [kriterium, w] of Object.entries(r.raster as Roh)) {
      const stufe = stufeVon(w)
      if (stufe == null) fehler.push(`Stufe „${text(w)}“ bei „${kriterium}“ unbekannt`)
      else e.raster.push({ kriterium, stufe })
    }
  }
  const versuche = Array.isArray(r.versuche) ? r.versuche : r.versuch ? [r.versuch] : []
  if (versuche.length) e.versuche = []
  for (const v of versuche as Roh[]) {
    const niveau = text(v?.niveau).toUpperCase()
    const ergebnis = v?.ergebnis === true ? 'bestanden' : v?.ergebnis === false ? 'nicht' : ERGEBNIS[normalisiert(text(v?.ergebnis) || 'offen')]
    if (!/^[ABC]$/.test(niveau) || !ergebnis) fehler.push('Könnensnachweis nicht lesbar')
    else if (normalisiert(text(v.datum)) === 'unbekannt') e.versuche!.push({ niveau: niveau as HelpNiveau, ergebnis, datum: '' })
    else if (da(v.datum) && !datum(v.datum)) fehler.push(`Datum „${text(v.datum)}“ nicht lesbar`)
    else e.versuche!.push({ niveau: niveau as HelpNiveau, ergebnis, datum: datum(v.datum) })
  }
  if (Array.isArray(r.zusaetze) && r.zusaetze.length) {
    e.zusaetze = []
    for (const z of r.zusaetze) {
      const t = ZUSAETZE.find(([k, , n]) => k === normalisiert(text(z)) || normalisiert(n) === normalisiert(text(z)) || (k === 'uebungsplattform' && normalisiert(text(z)) === 'bettermarks'))
      if (t) e.zusaetze.push(t[0])
      else fehler.push(`Zusatz „${text(z)}“ unbekannt`)
    }
  }
  if (text(r.kommentar)) e.kommentar = text(r.kommentar)
  const angaben = [e.note != null, e.punkte != null, e.status != null, !!e.raster?.length, !!(e.versuche?.length || e.zusaetze?.length)].filter(Boolean).length
  if (!fehler.length && angaben > 1) fehler.push('mehrere Angaben auf einmal – nur Note, Punkte, Status, Raster oder Könnensnachweis')
  if (!fehler.length && !angaben && !e.kommentar) fehler.push('keine Note angegeben')
  if (fehler.length) e.fehler = fehler.join(', ')
  return e
}

/** Liest einen oder mehrere Aufträge. Text und ```json-Zäune drumherum stören nicht. */
export function kiLesen(eingabe: string): KiErgebnis {
  const t = eingabe.trim()
  const anfaenge = ['{', '['].map((z) => t.indexOf(z)).filter((i) => i >= 0)
  const ende = Math.max(t.lastIndexOf('}'), t.lastIndexOf(']'))
  if (!anfaenge.length || ende < Math.min(...anfaenge)) return { ok: false, fehler: 'Kein JSON gefunden. Kopiere die ganze Antwort der KI.' }
  let d: unknown
  try { d = JSON.parse(t.slice(Math.min(...anfaenge), ende + 1)) } catch { return { ok: false, fehler: 'Das JSON ist unvollständig oder fehlerhaft. Lass es dir von der KI noch einmal ausgeben.' } }
  const liste = Array.isArray(d) ? d : Array.isArray((d as Roh)?.auftraege) ? ((d as Roh).auftraege as unknown[]) : [d]
  if (!liste.length) return { ok: false, fehler: 'Der Auftrag ist leer.' }
  const auftraege: KiAuftrag[] = []
  for (const [i, roh] of liste.entries()) {
    const x = (roh ?? {}) as Roh
    const wo = liste.length > 1 ? `Auftrag ${i + 1}: ` : ''
    const l = (typeof x.leistung === 'object' && x.leistung ? x.leistung : { titel: x.leistung }) as Roh
    const titel = text(l.titel)
    if (!titel) return { ok: false, fehler: `${wo}Der Titel der Leistung fehlt.` }
    if (!Array.isArray(x.eintraege) || !x.eintraege.length) return { ok: false, fehler: `${wo}Es sind keine Einträge enthalten.` }
    if (l.datum != null && l.datum !== '' && !datum(l.datum)) return { ok: false, fehler: `${wo}Datum „${text(l.datum)}“ ist nicht lesbar.` }
    if (l.art != null && !['note', 'punkte', 'help'].includes(text(l.art))) return { ok: false, fehler: `${wo}Art „${text(l.art)}“ ist unbekannt.` }
    const hj = zahl(l.halbjahr)
    const a: KiAuftrag = {
      lerngruppe: text(x.lerngruppe),
      leistung: {
        titel, neu: l.neu === true, art: l.art as KiAuftrag['leistung']['art'], kategorie: text(l.kategorie) || undefined, datum: datum(l.datum),
        halbjahr: hj === 1 || hj === 2 ? hj : undefined, maxPunkte: zahl(l.maxPunkte), gewicht: zahl(l.gewicht),
      },
      eintraege: (x.eintraege as Roh[]).map((e) => eintragLesen(e ?? {})),
    }
    // Dieselbe Spalte auf mehrere Aufträge verteilt → zusammenlegen, sonst würde sie doppelt angelegt
    const gleich = auftraege.find((b) => normalisiert(b.lerngruppe) === normalisiert(a.lerngruppe) && normalisiert(b.leistung.titel) === normalisiert(titel) && b.leistung.halbjahr === a.leistung.halbjahr)
    if (gleich) gleich.eintraege.push(...a.eintraege)
    else auftraege.push(a)
  }
  return { ok: true, auftraege }
}

export const KI_FORMAT = `Format (nur dieses JSON ausgeben, ohne Erklärungen):
{
  "lerngruppe": "7b",
  "leistung": { "titel": "2. Klassenarbeit" },
  "eintraege": [
    { "schueler": "Clara D.", "note": "2+" },
    { "schueler": "Nr. 4", "status": "entschuldigt" }
  ]
}

Regeln:
- Übernimm nur, was in meinen Angaben steht. Rate nichts. Unleserliches und Unklares lässt du weg und nennst es mir nach dem JSON.
- "schueler": Name genau so, wie ich ihn schreibe (Vorname, Kürzel oder „Nr. 4“). Notenbuch ordnet selbst zu.
- "lerngruppe": Hat eine Klasse mehrere Fächer, gehört das Fach dazu, z. B. "HBF W 25a MINT".
- Je Eintrag genau eine Angabe, passend zur Art der Leistung:
  - Art note: "note": "2+", "3-", "2,3" bzw. Notenpunkte "0" bis "15".
  - Art punkte: "punkte": 41.5 (erreichte Punkte, die Note rechnet Notenbuch).
  - Art raster: "raster": { "Kriterium": 2 } mit Stufe 1 (sehr gut) bis 6 (ungenügend).
  - Art help: "versuch": { "niveau": "A", "ergebnis": "bestanden", "datum": "2026-12-01" } und/oder "zusaetze": ["Heft", "Übungsplattform", "Reflexion", "Handlungsprodukt", "Lernpartner", "Konsolidierung"]. Ergebnis: bestanden, nicht oder offen. Mehrere Versuche: "versuche": [ …, … ] in der richtigen Reihenfolge. Steht kein Datum da: "datum": "unbekannt".
  - Gefehlt: "status": "entschuldigt", "unentschuldigt" oder "nf" (nicht feststellbar).
- Optional je Eintrag: "kommentar".
- Neue Leistung nur, wenn ich das ausdrücklich sage: "leistung": { "titel": "…", "neu": true, "art": "note" | "punkte" | "help", "kategorie": "…", "datum": "JJJJ-MM-TT", "maxPunkte": 50 }.
- Mehrere Leistungen auf einmal: { "auftraege": [ …, … ] }.`
