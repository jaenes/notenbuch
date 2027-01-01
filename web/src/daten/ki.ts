// KI-Aufträge gegen das Notenbuch prüfen. Schreibt nichts: Das Ergebnis ist ein Plan, den die Lehrkraft bestätigt.

import type { Abfragen } from './abfragen'
import { neueId, type Datensatz, type Eintrag, type Kategorie, type Leistung, type Lerngruppe, type Schueler } from './modell'
import { finde, normalisiert } from '../kern/importe'
import { anzeige, dezimal, parseNote, zahlText } from '../kern/notenformat'
import { heuteISO } from '../kern/notenschluss'
import { helpStand, versucheText, zusaetzeVon, type HelpVersuch } from '../kern/help'
import type { RasterDef } from '../kern/raster'
import { noteAusTeam, noteVon } from './rasterbewertung'
import { statusKurz } from '../kern/rechner'
import { standardSchluessel } from '../kern/schluessel'
import { KI_FORMAT, type KiAuftrag, type KiEintrag } from '../kern/ki'

export interface KiZeile {
  eingabe: string
  schuelerId?: string
  /** neu = bisher leer oder nur ergänzt, ersetzt = vorhandene Bewertung würde überschrieben */
  art: 'neu' | 'ersetzt' | 'gleich' | 'fehler'
  fehler?: string
  hinweis?: string
  alt?: Eintrag
  neu?: Eintrag
  textAlt: string
  textNeu: string
}
export interface KiPlan {
  lg?: Lerngruppe
  leistung?: Leistung
  leistungNeu: boolean
  kategorie?: Kategorie
  fehler?: string
  hinweise: string[]
  zeilen: KiZeile[]
}

/** Vorname, „Clara D.“, „C. Diaz“, „Diaz, Clara“ oder „Nr. 3“ (alphabetische Liste). Nur eindeutige Treffer. */
export function schuelerFinden(name: string, liste: Schueler[]): Schueler | undefined {
  const nr = /^(?:nr\.?\s*)?(\d{1,2})$/i.exec(name.trim())
  if (nr) return liste[Number(nr[1]) - 1]
  const id = finde('', name, undefined, liste)
  if (id) return liste.find((s) => s.id === id)
  const gesucht = normalisiert(name).split(' ').filter(Boolean)
  if (!gesucht.length) return undefined
  const passt = (kurz: boolean) => liste.filter((s) => {
    const rest = normalisiert(`${s.vorname} ${s.nachname}`).split(' ')
    return gesucht.every((w) => {
      const i = rest.findIndex((r) => r === w || (kurz && w.length === 1 && r.startsWith(w)))
      if (i < 0) return false
      rest.splice(i, 1)
      return true
    })
  })
  const genau = passt(false)
  if (genau.length) return genau.length === 1 ? genau[0] : undefined
  const kurz = passt(true)
  return kurz.length === 1 ? kurz[0] : undefined
}

export function lerngruppeFinden(name: string, q: Abfragen): Lerngruppe | undefined {
  const n = normalisiert(name)
  if (!n) return undefined
  for (const sj of q.schuljahre()) {
    const t = q.lerngruppen(sj.id).filter((lg) => [lg.name, `${lg.name} ${lg.fach}`, `${lg.fach} ${lg.name}`].some((x) => normalisiert(x) === n))
    if (t.length) return t.length === 1 ? t[0] : undefined
  }
  return undefined
}

function eintragText(e: Eintrag | undefined, l: Leistung, lg: Lerngruppe, q: Abfragen): string {
  if (!e) return '–'
  if (e.status !== 'gewertet') return statusKurz(e.status, lg.skala)
  const w = q.berechneterWert(e, l, lg)
  const note = w == null ? '' : anzeige(w, q.anzeigeRegeln(l, lg))
  if (l.art === 'punkte' && e.punkte != null) return `${zahlText(e.punkte)} P.${note ? ` = ${note}` : ''}`
  if (l.art === 'help') {
    const t = [versucheText(e), zusaetzeVon(e).map(([, symbol]) => symbol).join('')].filter(Boolean).join(' ')
    return [t, note].filter(Boolean).join(' = ') || '–'
  }
  return note || '–'
}

/** Neuer Eintrag aus der Angabe; wirft bei Angaben, die nicht zur Leistung passen. */
function anwenden(k: KiEintrag, alt: Eintrag | undefined, l: Leistung, lg: Lerngruppe, q: Abfragen, schuelerId: string): { e: Eintrag; ersetzt: boolean; hinweis?: string } {
  const e: Eintrag = { ...(alt ?? { typ: 'eintrag', id: '', geaendert: 0, leistungId: l.id, schuelerId, status: 'gewertet', kommentar: '' }) }
  const regeln = q.regeln(lg)
  let ersetzt = false
  let hinweis: string | undefined
  const alterStatus = alt?.status ?? 'gewertet'
  /** Bewertung eingetragen: bei Entschuldigten ist es die Note aus dem Nachtermin */
  const bewertet = () => {
    if (alterStatus === 'fehlt' && l.art !== 'help') { e.nachtermin = true; hinweis = 'aus dem Nachtermin' }
    else if (alterStatus !== 'gewertet') ersetzt = true
    e.status = 'gewertet'
  }

  if (k.status) {
    if (alt && alterStatus !== k.status && (alterStatus !== 'gewertet' || q.wirksamerWert(alt, l, lg) != null || !!alt.versuche?.length)) ersetzt = true
    e.status = k.status
    e.nachtermin = undefined
  } else if (k.versuche?.length || k.zusaetze?.length) {
    if (l.art !== 'help') throw new Error('Könnensnachweise gehen nur in einem HeLP-Plan')
    bewertet()
    let versuche: HelpVersuch[] = [...(e.versuche ?? [])]
    for (const v of k.versuche ?? []) {
      const datum = v.datum ?? heuteISO()
      if (versuche.some((x) => x.niveau === v.niveau && x.ergebnis === v.ergebnis && x.datum === datum)) continue
      const offen = versuche.findIndex((x) => x.ergebnis === 'offen')
      if (offen >= 0) {
        if (versuche[offen].niveau !== v.niveau) throw new Error(`Könnensnachweis ${versuche[offen].niveau} ist noch offen`)
        versuche = versuche.map((x, i) => (i === offen ? { ...x, ergebnis: v.ergebnis } : x))
        continue
      }
      const { erlaubt, bestes } = helpStand({ versuche })
      if (!erlaubt.includes(v.niveau)) throw new Error(bestes ? `Niveau ${bestes} ist schon geschafft, ${v.niveau} geht nicht mehr` : `nach einem Fehlversuch geht nur Niveau A, nicht ${v.niveau}`)
      versuche.push({ niveau: v.niveau, datum, ergebnis: v.ergebnis })
    }
    if (versuche.length) e.versuche = versuche
    for (const z of k.zusaetze ?? []) e[z] = true
  } else if (k.raster?.length) {
    const eigenesTeam = l.teams?.find((t) => t.mitglieder.includes(schuelerId))
    const r: RasterDef | undefined = [l.raster, ...(l.weitereRaster ?? [])][eigenesTeam?.rasterNr ?? e.rasterNr ?? 0] ?? l.raster
    if (l.art !== 'raster' || !r) throw new Error('diese Leistung hat kein Raster')
    bewertet()
    const wahl = r.kriterien.map((_, i) => e.rasterWahl?.[i] ?? null)
    const punkte = r.kriterien.map((_, i) => e.rasterPunkte?.[i] ?? null)
    for (const { kriterium, stufe } of k.raster) {
      const i = r.kriterien.findIndex((x) => normalisiert(x.titel) === normalisiert(kriterium))
      if (i < 0) throw new Error(`Kriterium „${kriterium}“ gibt es im Raster nicht`)
      if (wahl[i] === stufe) continue
      if (wahl[i] != null) ersetzt = true
      wahl[i] = stufe
      punkte[i] = null
    }
    e.rasterWahl = wahl
    if (e.rasterPunkte) e.rasterPunkte = punkte
    e.wert = noteVon(l, schuelerId, e, lg.skala)
  } else if (k.note != null || k.punkte != null) {
    if (l.art === 'help') throw new Error('im HeLP-Plan bitte Könnensnachweise statt Noten angeben')
    if (l.art === 'raster') throw new Error('bei einem Raster bitte die Stufen je Kriterium angeben')
    if (alterStatus !== 'fehlt' && noteAusTeam(l, schuelerId, e)) throw new Error('die Note kommt hier aus der Gruppennote des Teams')
    bewertet()
    if (l.art === 'punkte') {
      if (k.punkte == null) throw new Error('hier werden Punkte erwartet, keine Note')
      if (k.punkte > l.maxPunkte) throw new Error(`${zahlText(k.punkte)} Punkte sind mehr als die möglichen ${zahlText(l.maxPunkte)}`)
      if (alt?.punkte != null && alt.punkte !== k.punkte) ersetzt = true
      e.punkte = k.punkte
    } else {
      if (k.note == null && lg.skala !== 'punkte15') throw new Error('hier wird eine Note erwartet, keine Punkte')
      const roh = k.note ?? String(k.punkte)
      const w = parseNote(roh, regeln)
      if (w == null) throw new Error(`Note „${roh}“ ist nicht gültig`)
      if (alt?.wert != null && Math.abs(alt.wert - w) > 1e-6) ersetzt = true
      e.wert = w
    }
  }
  if (k.kommentar && !e.kommentar.includes(k.kommentar)) e.kommentar = e.kommentar ? `${e.kommentar}\n${k.kommentar}` : k.kommentar
  if (e.ueberschreibung != null) hinweis = `von Hand überschrieben mit ${anzeige(e.ueberschreibung, regeln)}, das zählt weiterhin`
  return { e, ersetzt, hinweis }
}

const VERGLEICH: (keyof Eintrag)[] = ['status', 'wert', 'punkte', 'kommentar', 'versuche', 'rasterWahl', 'heft', 'reflexion', 'handlungsprodukt', 'lernpartner', 'konsolidierung', 'uebungsplattform']
const gleich = (a: Eintrag, b: Eintrag) => VERGLEICH.every((k) => JSON.stringify(a[k] ?? null) === JSON.stringify(b[k] ?? null))

/** Prüft einen Auftrag. lgId und zuordnung (Zeile → Schüler-ID, '' = nicht übernehmen) sind die Auswahl der Lehrkraft. */
export function kiPlanen(a: KiAuftrag, q: Abfragen, lgId?: string, zuordnung: Record<number, string> = {}): KiPlan {
  const leer: KiPlan = { leistungNeu: false, hinweise: [], zeilen: [] }
  const lg = lgId ? q.get<Lerngruppe>(lgId) : lerngruppeFinden(a.lerngruppe, q)
  if (!lg) return { ...leer, fehler: a.lerngruppe ? `Die Lerngruppe „${a.lerngruppe}“ ist nicht eindeutig zu finden. Bitte auswählen.` : 'Bitte die Lerngruppe auswählen.' }

  const w = a.leistung
  const alle = q.leistungen(lg.id)
  let treffer = alle.filter((l) => normalisiert(l.titel) === normalisiert(w.titel) && (!w.halbjahr || l.halbjahr === w.halbjahr))
  if (treffer.length > 1) treffer = treffer.filter((l) => (w.datum ? l.datum === w.datum : l.halbjahr === q.halbjahrVon(lg)))
  if (treffer.length > 1) return { ...leer, lg, fehler: `„${w.titel}“ gibt es in ${lg.name} mehrfach. Bitte Datum oder Halbjahr mit angeben.` }
  const hinweise: string[] = []
  let leistung = treffer[0]
  let kategorie = q.kategorien(lg.id).find((k) => k.id === leistung?.kategorieId)
  const leistungNeu = !leistung
  if (!leistung) {
    if (!w.neu) {
      const vorhanden = alle.map((l) => `„${l.titel}“`).join(', ')
      return { ...leer, lg, fehler: `„${w.titel}“ gibt es in ${lg.name} nicht.${vorhanden ? ` Vorhanden: ${vorhanden}.` : ''} Soll die Leistung neu angelegt werden, sag das der KI dazu.` }
    }
    const kats = q.kategorien(lg.id)
    if (w.kategorie) {
      kategorie = kats.find((k) => normalisiert(k.name) === normalisiert(w.kategorie!))
      if (!kategorie) return { ...leer, lg, fehler: `Die Kategorie „${w.kategorie}“ gibt es in ${lg.name} nicht.` }
    } else {
      const arbeit = /klassenarbeit|klausur/i
      kategorie = (arbeit.test(w.titel) ? kats.find((k) => arbeit.test(k.name)) : undefined) ?? kats.find((k) => /sonst/i.test(k.name)) ?? kats[kats.length - 1]
    }
    if (!kategorie) return { ...leer, lg, fehler: `In ${lg.name} gibt es noch keine Kategorie.` }
    const art = w.art ?? (w.maxPunkte ? 'punkte' : 'note')
    if (art === 'punkte' && !(w.maxPunkte! > 0)) return { ...leer, lg, fehler: 'Für eine neue Leistung mit Punkten fehlt die Gesamtpunktzahl.' }
    if (art === 'help' && lg.skala !== 'note1bis6') return { ...leer, lg, fehler: 'HeLP-Pläne gibt es nur bei Noten von 1 bis 6.' }
    leistung = {
      typ: 'leistung', id: 'neu', geaendert: 0, lerngruppeId: lg.id, kategorieId: kategorie.id, titel: w.titel, datum: w.datum ?? heuteISO(),
      halbjahr: w.halbjahr ?? q.halbjahrVon(lg), art, maxPunkte: art === 'punkte' ? w.maxPunkte! : 0, gewicht: w.gewicht ?? 1, geplant: false, quelle: '', notiz: '',
      ...(art === 'punkte' ? { schluessel: lg.standardSchluessel ?? standardSchluessel(q.regeln(lg)), rundung: lg.standardSchluessel ? lg.standardRundung : undefined } : {}),
    }
  } else {
    if (w.maxPunkte != null && leistung.art === 'punkte' && w.maxPunkte !== leistung.maxPunkte) hinweise.push(`Im Auftrag stehen ${zahlText(w.maxPunkte)} Gesamtpunkte, im Notenbuch ${zahlText(leistung.maxPunkte)}. Es gilt das Notenbuch.`)
    if (leistung.geplant) {
      leistung = { ...leistung, geplant: false }
      hinweise.push('Die Leistung war als geplant markiert und zählt nach dem Übernehmen.')
    }
  }

  const liste = q.schueler(lg.id)
  const benutzt = new Set<string>()
  const zeilen = a.eintraege.map((k, i): KiZeile => {
    const s = zuordnung[i] != null ? liste.find((x) => x.id === zuordnung[i]) : schuelerFinden(k.schueler, liste)
    const alt = s && !leistungNeu ? q.eintrag(leistung.id, s.id) : undefined
    const basis = { eingabe: k.schueler, schuelerId: s?.id, alt, textAlt: eintragText(alt, leistung, lg, q), textNeu: '' }
    if (k.fehler) return { ...basis, art: 'fehler', fehler: k.fehler }
    if (!s) return { ...basis, art: 'fehler', fehler: zuordnung[i] === '' ? 'wird nicht übernommen' : 'nicht eindeutig zuzuordnen, bitte auswählen' }
    if (benutzt.has(s.id)) return { ...basis, art: 'fehler', fehler: 'kommt im Auftrag doppelt vor' }
    benutzt.add(s.id)
    try {
      const { e, ersetzt, hinweis } = anwenden(k, alt, leistung, lg, q, s.id)
      return { ...basis, neu: e, hinweis, textNeu: eintragText(e, leistung, lg, q), art: alt && gleich(alt, e) ? 'gleich' : ersetzt ? 'ersetzt' : 'neu' }
    } catch (f) {
      return { ...basis, art: 'fehler', fehler: (f as Error).message }
    }
  })
  return { lg, leistung, leistungNeu, kategorie, hinweise, zeilen }
}

export const kiUebernehmbar = (p: KiPlan, ersetzen: boolean) => p.zeilen.filter((z) => z.neu && (z.art === 'neu' || (z.art === 'ersetzt' && ersetzen)))

/** Datensätze zum Schreiben und alles Nötige, um es rückgängig zu machen. */
export function kiDatensaetze(p: KiPlan, ersetzen: boolean, q: Abfragen): { schreiben: Datensatz[]; vorher: Datensatz[]; neueIds: string[] } {
  const schreiben: Datensatz[] = [], vorher: Datensatz[] = [], neueIds: string[] = []
  const zeilen = kiUebernehmbar(p, ersetzen)
  if (!p.leistung || !zeilen.length) return { schreiben, vorher, neueIds }
  const leistungId = p.leistungNeu ? neueId() : p.leistung.id
  if (p.leistungNeu) { schreiben.push({ ...p.leistung, id: leistungId }); neueIds.push(leistungId) }
  else {
    const alt = q.get<Leistung>(leistungId)
    if (alt?.geplant) { schreiben.push(p.leistung); vorher.push(alt) }
  }
  for (const z of zeilen) {
    const id = z.alt?.id ?? neueId()
    schreiben.push({ ...z.neu!, id, leistungId })
    if (z.alt) vorher.push(z.alt)
    else neueIds.push(id)
  }
  return { schreiben, vorher, neueIds }
}

// ---------- Auskunft für die KI (ohne Namen und Noten von Schülern) ----------

export function kiUebersicht(q: Abfragen, lgId?: string) {
  return q.schuljahre().flatMap((sj) => q.lerngruppen(sj.id).filter((lg) => !lgId || lg.id === lgId).map((lg) => {
    const schueler = q.schueler(lg.id)
    return {
      schuljahr: sj.name, lerngruppe: lg.name, fach: lg.fach, skala: lg.skala === 'punkte15' ? 'Notenpunkte 0–15' : 'Noten 1–6',
      anzahlSchueler: schueler.length, aktuellesHalbjahr: q.halbjahrVon(lg), kategorien: q.kategorien(lg.id).map((k) => k.name),
      leistungen: q.leistungen(lg.id).map((l) => ({
        titel: l.titel, halbjahr: l.halbjahr, datum: l.datum, art: l.art, geplant: l.geplant,
        ...(l.art === 'punkte' ? { maxPunkte: l.maxPunkte } : {}),
        ...(l.art === 'raster' ? { kriterien: l.raster?.kriterien.map((k) => k.titel) ?? [] } : {}),
        ohneEintrag: schueler.filter((s) => !q.eintrag(l.id, s.id)).length,
      })),
    }
  }))
}

export function kiPrompt(q: Abfragen, lg?: Lerngruppe): string {
  const teile = ['Du hilfst mir, Noten in mein Notenbuch einzutragen. Wandle meine Angaben (Text, Liste oder Foto) in einen Auftrag um.']
  for (const g of lg ? kiUebersicht(q, lg.id) : []) {
    teile.push([`Lerngruppe: ${g.lerngruppe}${g.fach ? ` (${g.fach})` : ''}, ${g.skala}, ${g.anzahlSchueler} Schüler`, `Kategorien: ${g.kategorien.join(', ')}`, 'Vorhandene Leistungen:',
      ...(g.leistungen.length ? g.leistungen.map((l) => `- „${l.titel}“, Art ${l.art}, ${l.halbjahr}. Halbjahr, ${l.datum}${l.maxPunkte ? `, ${dezimal(l.maxPunkte, Number.isInteger(l.maxPunkte) ? 0 : 1)} Punkte` : ''}${l.kriterien?.length ? `, Kriterien: ${l.kriterien.join(' / ')}` : ''}`) : ['- noch keine'])].join('\n'))
  }
  teile.push(KI_FORMAT, 'Meine Angaben:\n[HIER EINTRAGEN, z. B. „2. Klassenarbeit: Clara 41,5, Ben 28, David entschuldigt“]')
  return teile.join('\n\n')
}
