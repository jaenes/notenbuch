// Schülerlisten (Untis, Schulverwaltung, Excel) und Notentabellen aus iDoceo als CSV lesen.
// Der Aufbau unterscheidet sich je nach Export – Kopfzeile und Spalten werden deshalb erkannt und lassen sich ändern.

import { leseZeilen, namenSpalten, normalisiert, type ImportBewertung, type ImportEintrag, type NamenZuordnung, type Rohwert } from './importe'
import { leseZahl, parseNote, type Rechenregeln } from './notenformat'

/** Bytes einer CSV-Datei lesen: UTF-8, UTF-16 (Excel „Unicode-Text“, Numbers) oder Windows-1252 (ältere Excel-CSV). */
export function dekodiere(puffer: ArrayBuffer): string {
  const b = new Uint8Array(puffer)
  if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder('utf-16le').decode(puffer)
  if (b[0] === 0xfe && b[1] === 0xff) return new TextDecoder('utf-16be').decode(puffer)
  try { return new TextDecoder('utf-8', { fatal: true }).decode(puffer) } catch { return new TextDecoder('windows-1252').decode(puffer) }
}

export interface Rohtabelle {
  zeilen: string[][]
  /** Nummer der Überschriftenzeile, -1 = keine */
  kopf: number
  spalten: NamenZuordnung
}

const hatNamen = (z: NamenZuordnung) => z.name != null || z.nachname != null || z.vorname != null
const istWort = (s = '') => /\p{L}{2}/u.test(s) && !/[@\d]/.test(s)

export function leseTabelle(text: string): Rohtabelle {
  const zeilen = leseZeilen(text)
  if (!zeilen.length) throw new Error('Die Datei enthält keine Tabelle.')
  const kopf = zeilen.slice(0, 15).findIndex((z) => hatNamen(namenSpalten(z)))
  if (kopf >= 0) return { zeilen, kopf, spalten: namenSpalten(zeilen[kopf]) }
  // ohne erkennbare Überschrift: die ersten Spalten, in denen fast nur Wörter stehen
  const breite = Math.max(...zeilen.map((z) => z.length))
  const anteil = (i: number) => zeilen.filter((z) => istWort(z[i])).length / zeilen.length
  const text1 = Array.from({ length: breite }, (_, i) => i).filter((i) => anteil(i) > 0.6)
  const mehrereWoerter = text1.length > 0 && zeilen.filter((z) => /\S[\s,]+\S/.test(z[text1[0]] ?? '')).length > zeilen.length * 0.6
  return { zeilen, kopf: -1, spalten: mehrereWoerter || text1.length === 1 ? { name: text1[0] } : text1.length ? { nachname: text1[0], vorname: text1[1] } : {} }
}

export const spaltenTitel = (t: Rohtabelle, i: number) => t.zeilen[t.kopf]?.[i] || `Spalte ${i + 1}`
export const spaltenZahl = (t: Rohtabelle) => Math.max(...t.zeilen.map((z) => z.length))

const RECHENWORT = /^(durchschnitt|mittelwert|mittel|schnitt|klassenschnitt|average|avg|mean|media|summe|sum|total|gesamt|gesamtnote|endnote|zeugnisnote|zeugnis|jahresnote|halbjahresnote|final)( |$)/
/** Durchschnitt, Summe, Zeugnisnote: rechnet das Notenbuch selbst */
export const istRechenspalte = (titel: string) => RECHENWORT.test(normalisiert(titel)) || /[øØ∅]/.test(titel)

export interface TabellenName { vorname: string; nachname: string; klasse?: string; zeile: number }

/** Namen aus den Datenzeilen; Zeilen ohne Namen und Fußzeilen wie „Durchschnitt“ fallen weg. */
export function namenAusTabelle(t: Rohtabelle, nachnameZuerst = false): TabellenName[] {
  const { vorname: v, nachname: n, name, klasse } = t.spalten
  return t.zeilen.flatMap((z, zeile): TabellenName[] => {
    if (zeile <= t.kopf) return []
    const zelle = (i?: number) => (i == null ? '' : (z[i] ?? '').replace(/\s+/g, ' ').trim())
    let vorname = zelle(v)
    let nachname = zelle(n)
    if (!vorname && !nachname) {
      const voll = zelle(name)
      if (voll.includes(',')) [nachname, vorname = ''] = voll.split(',', 2).map((x) => x.trim())
      else {
        const w = voll.split(' ')
        nachname = (nachnameZuerst ? w.shift() : w.pop()) ?? ''
        vorname = w.join(' ')
      }
    }
    const ganz = `${vorname} ${nachname}`.trim()
    if (!/\p{L}/u.test(ganz) || istRechenspalte(ganz)) return []
    return [{ vorname, nachname, klasse: zelle(klasse) || undefined, zeile }]
  })
}

/** Eine Zeile je Person, wie im Textfeld „Schüler hinzufügen“. */
export const alsNamenliste = (namen: TabellenName[]) => {
  const sauber = (s: string) => s.replace(/[(),]/g, ' ').replace(/\s+/g, ' ').trim()
  return namen.map((n) => `${sauber(n.nachname)}, ${sauber(n.vorname)}${n.klasse ? ` (${sauber(n.klasse)})` : ''}`).join('\n')
}

// ---------- Notenspalten (iDoceo) ----------

export type Spaltenart = 'note' | 'punkte' | 'prozent'
export interface Notenspalte {
  index: number
  titel: string
  aktiv: boolean
  art: Spaltenart
  maxPunkte?: number
  datum?: string
  anzahl: number
  /** Warum die Spalte nicht vorausgewählt ist */
  grund?: string
}

const PERSONLICH = /^(id|nr|nummer|number|code|e ?mail|mail|telefon|phone|tel|mobil|handy|adresse|address|strasse|plz|ort|geburt\w*|birth\w*|geschlecht|gender|alter|age|foto|photo|vater|mutter|father|mother|eltern|parents?|notizen|notes|bemerkung\w*|klasse|class|gruppe|group)( |$)/

const note = (s: string) => s.replace(/[−–—]/g, '-').replace(/\s+/g, '')
const zahl = (s: string) => leseZahl(s.replace('%', '').trim())

function datumAus(s: string): string | undefined {
  const iso = /\b(\d{4})-(\d{2})-(\d{2})\b/.exec(s)
  const de = /\b(\d{1,2})[./](\d{1,2})[./](\d{4}|\d{2})\b/.exec(s)
  const [j, m, t] = iso ? [iso[1], iso[2], iso[3]] : de ? [de[3].length === 2 ? `20${de[3]}` : de[3], de[2].padStart(2, '0'), de[1].padStart(2, '0')] : []
  if (!j) return undefined
  const d = new Date(`${j}-${m}-${t}T00:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === `${j}-${m}-${t}` ? `${j}-${m}-${t}` : undefined
}

/** Schlägt vor, welche Spalten Noten sind und in welcher Form. */
export function notenSpalten(t: Rohtabelle, regeln: Rechenregeln): Notenspalte[] {
  const namen = namenAusTabelle(t)
  const belegt = new Set(Object.values(t.spalten))
  const daten = new Set(namen.map((n) => n.zeile))
  const erste = namen[0]?.zeile ?? t.zeilen.length
  const titelZahl = new Map<string, number>()
  return Array.from({ length: spaltenZahl(t) }, (_, i) => i).flatMap((index): Notenspalte[] => {
    if (belegt.has(index)) return []
    const werte = [...daten].map((z) => t.zeilen[z][index] ?? '').filter(Boolean)
    if (!werte.length) return []
    const roh = spaltenTitel(t, index)
    const nr = (titelZahl.get(roh) ?? 0) + 1
    titelZahl.set(roh, nr)
    const noten = werte.filter((w) => parseNote(note(w), regeln) != null).length
    const zahlen = werte.map(zahl).filter((x) => x != null) as number[]
    const max = /(?:\/|max\.?|von)\s*(\d+(?:[.,]\d+)?)\s*(?:p\b|punkte|pkt|be\b|\)|$)/i.exec(roh)
    const art: Spaltenart = werte.some((w) => w.includes('%')) ? 'prozent' : max && zahlen.length ? 'punkte' : noten >= zahlen.length ? 'note' : 'punkte'
    const lesbar = art === 'note' ? noten : zahlen.length
    const kopfzellen = t.zeilen.slice(0, erste).map((z) => z[index] ?? '')
    const grund = istRechenspalte(roh) ? 'berechnet das Notenbuch selbst'
      : PERSONLICH.test(normalisiert(roh)) ? 'keine Note'
      : lesbar < werte.length / 2 ? 'enthält Text' : undefined
    return [{
      index, titel: nr > 1 ? `${roh} (${nr})` : roh, aktiv: !grund, art, grund, anzahl: werte.length,
      maxPunkte: max && art === 'punkte' ? leseZahl(max[1]) : undefined,
      datum: datumAus(roh) ?? kopfzellen.map(datumAus).find(Boolean),
    }]
  })
}

/** Baut aus einer Spalte eine Leistung. Leere Zellen bleiben offen, Unlesbares wird gemeldet statt geraten. */
export function spalteLesen(t: Rohtabelle, sp: Notenspalte, namen: TabellenName[], regeln: Rechenregeln): { bewertung: ImportBewertung; unlesbar: string[] } {
  const unlesbar: string[] = []
  const eintraege = namen.flatMap((n): ImportEintrag[] => {
    const roh = (t.zeilen[n.zeile][sp.index] ?? '').trim()
    if (!roh) return []
    let wert: Rohwert | undefined
    if (sp.art === 'note') { if (parseNote(note(roh), regeln) != null) wert = { art: 'note', text: note(roh) } } else {
      const v = zahl(roh)
      if (v != null && v >= 0) wert = { art: sp.art, wert: v }
    }
    if (!wert) { unlesbar.push(`${n.vorname} ${n.nachname}: „${roh}“ (${sp.titel})`); return [] }
    return [{ vorname: n.vorname, nachname: n.nachname, wert, fehlt: false }]
  })
  return { bewertung: { titel: sp.titel.trim(), datum: sp.datum, gewicht: 0 /* unbekannt: 1 oder wie bisher */, maxPunkte: sp.art === 'punkte' ? sp.maxPunkte : undefined, eintraege }, unlesbar }
}
