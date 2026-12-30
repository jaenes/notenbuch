// Schülerlisten (Untis, Schulverwaltung, Excel) und Notentabellen aus iDoceo als CSV lesen.
// Der Aufbau unterscheidet sich je nach Export – Kopfzeile und Spalten werden deshalb erkannt und lassen sich ändern.

import { leseZeilen, namenSpalten, normalisiert, type ImportBewertung, type ImportEintrag, type NamenZuordnung } from './importe'
import { datumDeutsch, leseGeburtsdatum } from './geburtstag'
import { parseNote, type Rechenregeln } from './notenformat'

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
  const spalten: NamenZuordnung = mehrereWoerter || text1.length === 1 ? { name: text1[0] } : text1.length ? { nachname: text1[0], vorname: text1[1] } : {}
  // iDoceo lässt die Überschrift über den Namen leer: "","Jahresnote","2. HJ",…
  const ohneTitel = text1.length > 0 && !zeilen[0][text1[0]] && zeilen[0].filter(Boolean).length > 0
  return { zeilen, kopf: ohneTitel ? 0 : -1, spalten }
}

export const spaltenTitel = (t: Rohtabelle, i: number) => t.zeilen[t.kopf]?.[i] || `Spalte ${i + 1}`
export const spaltenZahl = (t: Rohtabelle) => Math.max(...t.zeilen.map((z) => z.length))

const RECHENWORT = /^(durchschnitt|mittelwert|mittel|schnitt|klassenschnitt|average|avg|mean|media|summe|sum|total|gesamt|gesamtnote|endnote|zeugnisnote|zeugnis|jahresnote|halbjahresnote|final)( |$)/
/** Durchschnitt, Summe, Zeugnisnote: rechnet das Notenbuch selbst */
export const istRechenspalte = (titel: string) => RECHENWORT.test(normalisiert(titel)) || /[øØ∅]/.test(titel)

export interface TabellenName { vorname: string; nachname: string; klasse?: string; geburtsdatum?: string; zeile: number }

/** Namen aus den Datenzeilen; Zeilen ohne Namen und Fußzeilen wie „Durchschnitt“ fallen weg. */
export function namenAusTabelle(t: Rohtabelle, nachnameZuerst = false): TabellenName[] {
  const { vorname: v, nachname: n, name, klasse, geburtsdatum } = t.spalten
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
    const geboren = leseGeburtsdatum(zelle(geburtsdatum))
    return [{ vorname, nachname, klasse: zelle(klasse) || undefined, ...(geboren ? { geburtsdatum: geboren } : {}), zeile }]
  })
}

/** Eine Zeile je Person, wie im Textfeld „Schüler hinzufügen“. */
export const alsNamenliste = (namen: TabellenName[]) => {
  const sauber = (s: string) => s.replace(/[(),*]/g, ' ').replace(/\s+/g, ' ').trim()
  return namen.map((n) => `${sauber(n.nachname)}, ${sauber(n.vorname)}${n.klasse ? ` (${sauber(n.klasse)})` : ''}${n.geburtsdatum ? ` *${datumDeutsch(n.geburtsdatum)}` : ''}`).join('\n')
}

// ---------- Notenspalten (iDoceo) ----------

export interface Notenspalte {
  index: number
  titel: string
  aktiv: boolean
  datum?: string
  /** aus der Ordnerspalte „1. HJ“/„2. HJ“ davor; fehlt = unbekannt */
  halbjahr?: 1 | 2
  /** Warum die Spalte nicht vorausgewählt ist */
  grund?: string
  /** Raster, Punkte, Prozent oder Text: wird nie übernommen */
  keineNoten: boolean
}

const PERSONLICH = /^(id|nr|nummer|number|code|e ?mail|mail|telefon|phone|tel|mobil|handy|adresse|address|strasse|plz|ort|geburt\w*|birth\w*|geschlecht|gender|alter|age|foto|photo|vater|mutter|father|mother|eltern|parents?|notizen|notes|bemerkung\w*|klasse|class|gruppe|group)( |$)/

// iDoceo hängt Symbole an Zellen und schreibt Noten mit Zahlenwert: „3- (3.3) ❌“
const SYMBOL = /[\p{So}\uFE0F\u200D]/gu
const ohneSymbol = (s: string) => s.replace(SYMBOL, '').trim()
const symbole = (s: string) => (s.match(SYMBOL) ?? []).filter((x) => /\p{So}/u.test(x)).join('')
const note = (s: string) => ohneSymbol(s).replace(/[−–—]/g, '-').replace(/\s+/g, '').replace(/^(.+?)\(\d+(?:[.,]\d+)?\)$/, '$1')
function datumAus(s: string): string | undefined {
  const iso = /\b(\d{4})-(\d{2})-(\d{2})\b/.exec(s)
  const de = /\b(\d{1,2})[./](\d{1,2})[./](\d{4}|\d{2})\b/.exec(s)
  const [j, m, t] = iso ? [iso[1], iso[2], iso[3]] : de ? [de[3].length === 2 ? `20${de[3]}` : de[3], de[2].padStart(2, '0'), de[1].padStart(2, '0')] : []
  if (!j) return undefined
  const d = new Date(`${j}-${m}-${t}T00:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === `${j}-${m}-${t}` ? `${j}-${m}-${t}` : undefined
}

/** Findet die Notenspalten. Raster (19/36), Punkte und Prozent werden nicht umgerechnet, sondern ausgelassen. */
export function notenSpalten(t: Rohtabelle, regeln: Rechenregeln): Notenspalte[] {
  const namen = namenAusTabelle(t)
  const belegt = new Set(Object.values(t.spalten))
  const daten = new Set(namen.map((n) => n.zeile))
  const erste = namen[0]?.zeile ?? t.zeilen.length
  const titelZahl = new Map<string, number>()
  let halbjahr: 1 | 2 | undefined
  return Array.from({ length: spaltenZahl(t) }, (_, i) => i).flatMap((index): Notenspalte[] => {
    if (belegt.has(index)) return []
    const ordner = /^([12]) (hj|halbjahr)$/.exec(normalisiert(t.zeilen[t.kopf]?.[index] ?? ''))
    if (ordner) halbjahr = Number(ordner[1]) as 1 | 2
    const werte = [...daten].map((z) => t.zeilen[z][index] ?? '').filter(Boolean)
    if (!werte.length) return []
    const roh = t.kopf >= 0 && !t.zeilen[t.kopf][index] ? `Ohne Titel (${spaltenTitel(t, index)})` : spaltenTitel(t, index)
    const nr = (titelZahl.get(`${halbjahr} ${roh}`) ?? 0) + 1
    titelZahl.set(`${halbjahr} ${roh}`, nr)
    const noten = werte.filter((w) => parseNote(note(w), regeln) != null).length
    const keineNoten = noten < werte.length / 2
    const kopfzellen = t.zeilen.slice(0, erste).map((z) => z[index] ?? '')
    const grund = ordner || istRechenspalte(roh) ? 'berechnet das Notenbuch selbst'
      : PERSONLICH.test(normalisiert(roh)) ? 'keine Note'
      : keineNoten ? 'keine Noten' : undefined
    return [{
      index, titel: nr > 1 ? `${roh} (${nr})` : roh, aktiv: !grund, grund, halbjahr, keineNoten,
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
    if (parseNote(note(roh), regeln) == null) { unlesbar.push(`${n.vorname} ${n.nachname}: „${roh}“ (${sp.titel})`); return [] }
    return [{ vorname: n.vorname, nachname: n.nachname, wert: { art: 'note', text: note(roh) }, fehlt: false, ...(symbole(roh) ? { kommentar: `iDoceo-Markierung: ${symbole(roh)}` } : {}) }]
  })
  return { bewertung: { titel: sp.titel.trim(), datum: sp.datum, gewicht: 0 /* unbekannt: 1 oder wie bisher */, eintraege }, unlesbar }
}
