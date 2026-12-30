import type { OrgaEintrag, OrgaSpalte, Abteilung, Rastervorlage, Schluesselvorlage, Datensatz, Eintrag, Kategorie, Leistung, Lerngruppe, Schueler, Schuljahr, Ueberschreibung } from './modell'
import type { Rechenregeln } from '../kern/notenformat'
import { standardSchluessel, wertAusPunkten, type Notenschluessel, type Rundung } from '../kern/schluessel'
import { FESTE_VORLAGEN, type Vorlage } from '../kern/vorlagen'
import type { Notenskala } from '../kern/notenformat'
import { berechne, jahresnote, schlechtesteNote, zaehlt, type EintragDaten, type Ergebnis, type Ueberschreibungen } from '../kern/rechner'
import { HELP_TENDENZ, helpStand } from '../kern/help'
import { uebersicht, heuteISO, tageBis, type LeistungInfo, type Punkt } from '../kern/notenschluss'
import { Schulkalender } from '../kern/schultage'
import { naechsterGeburtstag, type Geburtstag } from '../kern/geburtstag'

const nachName = (a: Schueler, b: Schueler) =>
  `${a.nachname} ${a.vorname}`.localeCompare(`${b.nachname} ${b.vorname}`, 'de', { sensitivity: 'base' })

/** Schnappschuss aller Daten mit Indizes – wird pro Änderung einmal neu aufgebaut. */
export class Abfragen {
  private nachTyp = new Map<string, Datensatz[]>()
  private kinder = new Map<string, Datensatz[]>()
  private eintragIndex = new Map<string, Eintrag>()
  private byId = new Map<string, Datensatz>()
  private personen = new Map<string, Schueler[]>()
  private orgaIndex = new Map<string, OrgaEintrag>()
  private ergebnisCache = new Map<string, Ergebnis>()

  constructor(alle: Datensatz[], readonly version: number) {
    for (const d of alle) {
      this.byId.set(d.id, d)
      const liste = this.nachTyp.get(d.typ) ?? []
      liste.push(d)
      this.nachTyp.set(d.typ, liste)
      for (const p of eltern(d)) {
        const k = this.kinder.get(p) ?? []
        k.push(d)
        this.kinder.set(p, k)
      }
      if (d.typ === 'schueler') this.personen.set(this.person(d), [...(this.personen.get(this.person(d)) ?? []), d])
      if (d.typ === 'orgaeintrag') {
        // Auf zwei Geräten gleichzeitig abgehakt: Der neuere Eintrag gilt.
        const k = `${d.spalteId}|${d.personId}`
        const alt = this.orgaIndex.get(k)
        if (!alt || alt.geaendert <= d.geaendert) this.orgaIndex.set(k, d)
      }
      if (d.typ === 'eintrag') this.eintragIndex.set(`${d.leistungId}|${d.schuelerId}`, d)
    }
  }

  get<T extends Datensatz>(id?: string): T | undefined {
    return id ? (this.byId.get(id) as T | undefined) : undefined
  }

  private typ<T extends Datensatz>(t: T['typ']): T[] {
    return (this.nachTyp.get(t) ?? []) as T[]
  }

  private kinderVon<T extends Datensatz>(id: string, t: T['typ']): T[] {
    return (this.kinder.get(id) ?? []).filter((d) => d.typ === t) as T[]
  }

  /** Alle IDs, die beim Löschen mit weg müssen. */
  abhaengige(id: string): string[] {
    const ergebnis: string[] = []
    const stapel = [id]
    while (stapel.length) {
      const i = stapel.pop()!
      for (const k of this.kinder.get(i) ?? []) {
        // Kategorie löschen: Leistungen bleiben (sie hängen auch an der Lerngruppe)
        if (this.byId.get(i)?.typ === 'kategorie' && k.typ === 'leistung') continue
        if (!ergebnis.includes(k.id)) {
          ergebnis.push(k.id)
          stapel.push(k.id)
        }
      }
    }
    // Orga-Spalten hängen an der Klasse, Haken an der Person: erst löschen, wenn das letzte Fach bzw. der letzte Kurs weg ist.
    const weg = new Set([id, ...ergebnis])
    const mit = (d: Datensatz) => { if (!weg.has(d.id)) { weg.add(d.id); ergebnis.push(d.id) } }
    for (const i of [...weg]) {
      const d = this.byId.get(i)
      if (d?.typ === 'lerngruppe' && this.klasse(d).every((x) => weg.has(x.id))) {
        for (const sp of this.orgaSpalten(d)) { mit(sp); this.kinderVon<OrgaEintrag>(sp.id, 'orgaeintrag').forEach(mit) }
      }
      if (d?.typ === 'schueler' && this.geschwister(d).every((x) => weg.has(x.id))) {
        this.typ<OrgaEintrag>('orgaeintrag').filter((o) => o.personId === this.person(d)).forEach(mit)
      }
    }
    return ergebnis
  }

  // ---- Klassen mit mehreren Fächern, gemischte Kurse ----

  klasseId(lg: Lerngruppe): string { return lg.klasseId ?? lg.id }

  /** Alle Fächer derselben Klasse (mindestens die Lerngruppe selbst) */
  klasse(lg: Lerngruppe): Lerngruppe[] {
    return this.lerngruppen(lg.schuljahrId).filter((x) => this.klasseId(x) === this.klasseId(lg))
  }

  istKlassenlehrer(lg: Lerngruppe): boolean { return this.klasse(lg).some((x) => x.klassenlehrer) }

  person(s: Schueler): string { return s.personId ?? s.id }

  /** Dieselbe Person in anderen Fächern und Kursen */
  geschwister(s: Schueler): Schueler[] {
    return (this.personen.get(this.person(s)) ?? []).filter((x) => x.id !== s.id)
  }

  /** Kann auch nur in einem anderen Fach derselben Person eingetragen sein */
  geburtsdatum(s: Schueler): string | undefined {
    return s.geburtsdatum ?? this.geschwister(s).find((x) => x.geburtsdatum)?.geburtsdatum
  }

  /** Geburtstage von heute bis in `tage` Tagen, jede Person einmal */
  geburtstage(schuljahrId: string, tage: number, heute = heuteISO()) {
    const m = new Map<string, Geburtstag & { s: Schueler; lg: Lerngruppe; klassen: string[] }>()
    for (const lg of this.lerngruppen(schuljahrId)) for (const s of this.schueler(lg.id)) {
      const datum = this.geburtsdatum(s)
      const g = datum ? naechsterGeburtstag(datum, heute) : undefined
      if (!g || g.tage > tage) continue
      const da = m.get(this.person(s))
      if (!da) m.set(this.person(s), { ...g, s, lg, klassen: [lg.name] })
      else if (!da.klassen.includes(lg.name)) da.klassen.push(lg.name)
    }
    return [...m.values()].sort((a, b) => a.tage - b.tage || nachName(a.s, b.s))
  }

  /** Jede Person der Klasse einmal, auch wenn nicht alle in jedem Fach sitzen */
  klassenliste(lg: Lerngruppe): Schueler[] {
    const liste = new Map(this.schueler(lg.id).map((s) => [this.person(s), s]))
    for (const x of this.klasse(lg)) for (const s of this.schueler(x.id)) if (!liste.has(this.person(s))) liste.set(this.person(s), s)
    return [...liste.values()].sort(nachName)
  }

  orgaSpalten(lg: Lerngruppe): OrgaSpalte[] {
    return this.typ<OrgaSpalte>('orgaspalte').filter((s) => s.klasseId === this.klasseId(lg)).sort((a, b) => a.sortierung - b.sortierung || a.geaendert - b.geaendert)
  }

  orgaEintrag(spalteId: string, personId: string): OrgaEintrag | undefined { return this.orgaIndex.get(`${spalteId}|${personId}`) }

  schuljahre(): Schuljahr[] {
    return [...this.typ<Schuljahr>('schuljahr')].sort((a, b) => b.beginn.localeCompare(a.beginn))
  }

  lerngruppen(schuljahrId: string): Lerngruppe[] {
    return this.kinderVon<Lerngruppe>(schuljahrId, 'lerngruppe').sort((a, b) =>
      `${a.name} ${a.fach}`.localeCompare(`${b.name} ${b.fach}`, 'de', { numeric: true }),
    )
  }

  schueler(lgId: string): Schueler[] {
    return this.kinderVon<Schueler>(lgId, 'schueler').sort(nachName)
  }

  kategorien(lgId: string): Kategorie[] {
    return this.kinderVon<Kategorie>(lgId, 'kategorie').sort((a, b) => a.sortierung - b.sortierung || a.name.localeCompare(b.name))
  }

  /** Leistungen eines Halbjahres (für die Tabelle), optional einer Kategorie. kategorieId null = ohne Kategorie. */
  leistungen(lgId: string, hj?: number, kategorieId?: string | null): Leistung[] {
    const kats = new Set(this.kategorien(lgId).map((k) => k.id))
    return this.kinderVon<Leistung>(lgId, 'leistung')
      .filter((l) => hj == null || l.halbjahr === hj)
      .filter((l) => {
        if (kategorieId === undefined) return true
        if (kategorieId === null) return !l.kategorieId || !kats.has(l.kategorieId)
        return l.kategorieId === kategorieId
      })
      .sort((a, b) => a.datum.localeCompare(b.datum) || a.titel.localeCompare(b.titel, 'de', { numeric: true }))
  }

  /** Leistungen eines Halbjahres, die für die Zeugnisnote zählen (die Jahresnote verrechnet die Halbjahre danach gewichtet). */
  leistungenFuerZeugnis(lg: Lerngruppe, hj: number): Leistung[] {
    return this.leistungen(lg.id).filter((l) => l.halbjahr === hj)
  }

  eintrag(leistungId: string, schuelerId: string): Eintrag | undefined {
    return this.eintragIndex.get(`${leistungId}|${schuelerId}`)
  }

  /**
   * Eintrag, wie er für die Note zählt. In einem abgeschlossenen HeLP-Plan zählen auch Schüler ohne Eintrag
   * (nie angetreten = 6), dafür gibt es hier einen leeren Eintrag, der nicht gespeichert ist.
   */
  eintragZaehlend(l: Leistung, schuelerId: string): Eintrag | undefined {
    return this.eintrag(l.id, schuelerId) ?? (l.art === 'help' && l.helpAbgeschlossen && !l.geplant
      ? { typ: 'eintrag', id: '', geaendert: 0, leistungId: l.id, schuelerId, status: 'gewertet', kommentar: '' } : undefined)
  }

  eintraegeZaehlend(l: Leistung): Eintrag[] {
    if (l.art !== 'help') return this.eintraegeVon(l.id)
    return this.schueler(l.lerngruppeId).map((s) => this.eintragZaehlend(l, s.id)).filter((e): e is Eintrag => !!e)
  }

  eintraegeVon(leistungId: string): Eintrag[] {
    return this.kinderVon<Eintrag>(leistungId, 'eintrag')
  }

  ueberschreibungen(schuelerId: string): Ueberschreibung[] {
    return this.kinderVon<Ueberschreibung>(schuelerId, 'ueberschreibung')
  }

  ueberschreibung(schuelerId: string, hj: number, kategorieId?: string): Ueberschreibung | undefined {
    return this.ueberschreibungen(schuelerId).find((u) => u.halbjahr === hj && (u.kategorieId ?? undefined) === kategorieId)
  }

  // ---- Rechnen ----

  regeln(lg: Lerngruppe): Rechenregeln {
    return { skala: lg.skala, tendenz: lg.tendenz, rundungsgrenze: lg.rundungsgrenze, leereKategorienUmverteilen: lg.leereKategorienUmverteilen }
  }

  /** Regeln zum Anzeigen einer Einzelnote: HeLP-Pläne haben feste Tendenzen (4+ = 3,7). */
  anzeigeRegeln(l: Leistung, lg: Lerngruppe, e?: Eintrag): Rechenregeln {
    const r = this.regeln(lg)
    return l.art === 'help' && e?.ueberschreibung == null ? { ...r, tendenz: HELP_TENDENZ } : r
  }

  schluessel(l: Leistung, lg: Lerngruppe): Notenschluessel {
    return l.schluessel ?? lg.standardSchluessel ?? standardSchluessel(this.regeln(lg))
  }

  /** Rundung der Punktgrenzen: die der Leistung, sonst die des Standardschlüssels. */
  rundung(l: Leistung, lg: Lerngruppe): Rundung {
    return l.schluessel ? l.rundung ?? 'exakt' : lg.standardRundung ?? 'exakt'
  }

  /** Mitgelieferte und eigene Notenschlüssel-Vorlagen, optional nur einer Skala. */
  vorlagen(skala?: Notenskala): Vorlage[] {
    const eigene = this.typ<Schluesselvorlage>('schluesselvorlage')
      .map((v): Vorlage => ({ id: v.id, name: v.name, skala: v.skala, rundung: v.rundung, stufen: v.stufen }))
      .sort((a, b) => a.name.localeCompare(b.name, 'de', { numeric: true }))
    return [...FESTE_VORLAGEN, ...eigene].filter((v) => !skala || v.skala === skala)
  }

  /** Bewertungsraster: eigene und aus der Methodenbox geladene, alphabetisch (Methodenbox zuletzt) */
  rastervorlagen(): Rastervorlage[] {
    return this.typ<Rastervorlage>('rastervorlage').sort((a, b) =>
      Number(a.quelle === 'Methodenbox') - Number(b.quelle === 'Methodenbox') || a.name.localeCompare(b.name, 'de', { numeric: true }))
  }

  berechneterWert(e: Eintrag, l: Leistung, lg: Lerngruppe): number | undefined {
    if (e.status === 'unentschuldigt') return schlechtesteNote(lg.skala)
    if (e.status !== 'gewertet') return undefined
    if (l.art === 'note' || l.art === 'raster') return e.wert
    if (l.art === 'help') return lg.skala === 'note1bis6' ? helpStand(e, l.helpAbgeschlossen).wert : undefined
    if (e.punkte == null || !(l.maxPunkte > 0)) return undefined
    return wertAusPunkten(this.schluessel(l, lg), e.punkte, l.maxPunkte, this.rundung(l, lg))
  }

  wirksamerWert(e: Eintrag, l: Leistung, lg: Lerngruppe): number | undefined {
    if (e.status === 'unentschuldigt') return schlechtesteNote(lg.skala)
    return e.ueberschreibung ?? this.berechneterWert(e, l, lg)
  }

  /** Die einzige Stelle, an der für einen Schüler gerechnet wird. */
  ergebnis(lg: Lerngruppe, s: Schueler, hj: number): Ergebnis {
    const key = `${lg.id}|${s.id}|${hj}`
    const cache = this.ergebnisCache.get(key)
    if (cache) return cache
    const kats = this.kategorien(lg.id).map((k) => ({ id: k.id, name: k.name, gewicht: k.gewicht }))
    const katIds = new Set(kats.map((k) => k.id))
    const daten: EintragDaten[] = []
    for (const l of this.leistungenFuerZeugnis(lg, hj)) {
      if (l.geplant || !l.kategorieId || !katIds.has(l.kategorieId)) continue
      const e = this.eintragZaehlend(l, s.id)
      if (!e) continue
      daten.push({
        leistungTitel: l.titel, kategorieId: l.kategorieId, gewicht: l.gewicht, status: e.status,
        berechneterWert: this.berechneterWert(e, l, lg), ueberschreibung: e.ueberschreibung,
      })
    }
    const ue: Ueberschreibungen = { kategorien: {} }
    for (const u of this.ueberschreibungen(s.id)) {
      if (u.halbjahr !== hj) continue
      if (u.kategorieId) ue.kategorien[u.kategorieId] = u.wert
      else ue.zeugnisnote = u.wert
    }
    let erg: Ergebnis
    if (hj === 2 && lg.jahresnoteAusBeidenHalbjahren) {
      const zeugnisUe = ue.zeugnisnote
      const nur2 = berechne(kats, daten, { kategorien: ue.kategorien }, this.regeln(lg))
      erg = jahresnote(this.ergebnis(lg, s, 1), nur2, lg.anteilHalbjahr1 ?? 50, this.regeln(lg), zeugnisUe)
    } else {
      erg = berechne(kats, daten, ue, this.regeln(lg))
    }
    this.ergebnisCache.set(key, erg)
    return erg
  }

  klassenschnitt(l: Leistung, lg: Lerngruppe): number | undefined {
    const w = this.eintraegeZaehlend(l)
      .filter((e) => zaehlt(e.status))
      .map((e) => this.wirksamerWert(e, l, lg))
      .filter((x): x is number => x != null)
    return w.length ? w.reduce((a, b) => a + b, 0) / w.length : undefined
  }

  kalender(sj: Schuljahr): Schulkalender {
    return new Schulkalender(sj.bundesland ?? 'HE', sj.ferien ?? [])
  }

  /** Schultage von heute bis zu einem Datum (heute mitgezählt). */
  schultageBis(sj: Schuljahr, datum: string, heute = heuteISO()): number {
    return this.kalender(sj).schultageBis(heute, datum)
  }

  abteilung(lg: Lerngruppe): Abteilung | undefined {
    if (!lg.abteilungId) return undefined
    return this.get<Schuljahr>(lg.schuljahrId)?.abteilungen?.find((a) => a.id === lg.abteilungId)
  }

  /** Notenschluss, der für diese Lerngruppe gilt: eigener Termin der Abteilung, sonst der des Schuljahrs. */
  notenschluss(lg: Lerngruppe, hj: 1 | 2): string | undefined {
    const sj = this.get<Schuljahr>(lg.schuljahrId)
    const a = this.abteilung(lg)
    const eigen = a ? (hj === 1 ? a.notenschlussHJ1 : a.notenschlussHJ2) : undefined
    return eigen ?? (hj === 1 ? sj?.notenschlussHJ1 : sj?.notenschlussHJ2)
  }

  /** Halbjahr, in dem die Lerngruppe gerade ist (2 ab zwei Wochen nach ihrem 1. Notenschluss). */
  halbjahrVon(lg: Lerngruppe, heute = heuteISO()): 1 | 2 {
    return aktuellesHalbjahrAus(this.notenschluss(lg, 1), heute)
  }

  /**
   * Notenschluss-Termine eines Schuljahrs für den Startbildschirm:
   * je Abteilung (mit ihren Lerngruppen) plus „ohne Abteilung“, nur wenn dort Lerngruppen sind.
   */
  termine(sj: Schuljahr, heute = heuteISO()): Termin[] {
    const lgs = this.lerngruppen(sj.id)
    const gueltig = new Set((sj.abteilungen ?? []).map((a) => a.id))
    const liste: Termin[] = []
    for (const a of sj.abteilungen ?? []) {
      const eigene = lgs.filter((lg) => lg.abteilungId === a.id)
      if (!eigene.length) continue
      const hj = this.halbjahrVon(eigene[0], heute)
      liste.push({ titel: a.name, abteilungId: a.id, hj, datum: this.notenschluss(eigene[0], hj), lerngruppen: eigene })
    }
    const ohne = lgs.filter((lg) => !lg.abteilungId || !gueltig.has(lg.abteilungId))
    if (ohne.length || !liste.length) {
      const hj = aktuellesHalbjahrAus(sj.notenschlussHJ1, heute)
      liste.push({ titel: liste.length ? 'Ohne Abteilung' : undefined, hj, datum: hj === 1 ? sj.notenschlussHJ1 : sj.notenschlussHJ2, lerngruppen: ohne })
    }
    return liste
  }

  /** Anzahl zählender Noten eines Schülers im Halbjahr (gewertet, mit Wert, Gewicht > 0, nicht geplant). */
  notenAnzahl(lg: Lerngruppe, s: Schueler, hj: number): number {
    const kats = new Map(this.kategorien(lg.id).map((k) => [k.id, k.gewicht]))
    let n = 0
    for (const l of this.leistungen(lg.id, hj)) {
      if (l.geplant || !(l.gewicht > 0)) continue
      if (l.kategorieId && kats.has(l.kategorieId) && !(kats.get(l.kategorieId)! > 0)) continue
      const e = this.eintragZaehlend(l, s.id)
      if (e && zaehlt(e.status) && this.wirksamerWert(e, l, lg) != null) n++
    }
    return n
  }

  mindestNoten(lg: Lerngruppe): number {
    return lg.mindestNoten ?? 2
  }

  /** Schüler unter der Mindestzahl (ohne die mit überschriebener Zeugnisnote): ID → Anzahl. */
  zuWenigNoten(lg: Lerngruppe, hj: 1 | 2): Record<string, number> {
    const min = this.mindestNoten(lg)
    const r: Record<string, number> = {}
    if (min <= 0) return r
    for (const s of this.schueler(lg.id)) {
      if (this.ueberschreibung(s.id, hj)) continue
      const n = this.notenAnzahl(lg, s, hj)
      if (n < min) r[s.id] = n
    }
    return r
  }

  anstehend(lg: Lerngruppe, hj: 1 | 2, heute = heuteISO()): Punkt[] {
    const schueler = this.schueler(lg.id)
    const sj = this.get<Schuljahr>(lg.schuljahrId)
    const kal = sj ? this.kalender(sj) : undefined
    const infos: LeistungInfo[] = this.leistungen(lg.id, hj).map((l) => {
      const ohne: string[] = []
      const fehlt: string[] = []
      for (const s of schueler) {
        const e = this.eintragZaehlend(l, s.id)
        if (!e) ohne.push(s.id)
        else if (e.status === 'fehlt') fehlt.push(s.id)
        else if (e.status === 'gewertet' && this.wirksamerWert(e, l, lg) == null) ohne.push(s.id)
      }
      const art = l.geplant && l.datum && kal ? kal.art(l.datum) : undefined
      return { titel: l.titel, datum: l.datum, geplant: l.geplant, keinSchultag: art && !art.schultag ? art.grund : undefined, ohneEintrag: ohne, fehlend: fehlt }
    })
    const namen = Object.fromEntries(schueler.map((s) => [s.id, `${s.vorname} ${s.nachname}`.trim()]))
    const leer = this.kategorien(lg.id)
      .filter((k) => k.gewicht > 0 && !this.leistungen(lg.id, hj, k.id).some((l) => !l.geplant))
      .map((k) => k.name)
    const ns = this.notenschluss(lg, hj)
    return uebersicht(ns, heute, infos, namen, leer, {
      schultage: sj && ns ? this.schultageBis(sj, ns, heute) : undefined,
      mindest: this.mindestNoten(lg),
      zuWenig: this.zuWenigNoten(lg, hj),
    })
  }
}

export interface Termin {
  /** Name der Abteilung; undefined, wenn es keine Abteilungen gibt */
  titel?: string
  abteilungId?: string
  hj: 1 | 2
  datum?: string
  lerngruppen: Lerngruppe[]
}

/** 2. Halbjahr ab zwei Wochen nach dem 1. Notenschluss; ohne Termin nach Kalender (Feb–Jul). */
export function aktuellesHalbjahrAus(notenschlussHJ1: string | undefined, heute = heuteISO()): 1 | 2 {
  if (notenschlussHJ1) return tageBis(notenschlussHJ1, heute) < -14 ? 2 : 1
  const m = Number(heute.slice(5, 7))
  return m >= 2 && m <= 7 ? 2 : 1
}

function eltern(d: Datensatz): string[] {
  switch (d.typ) {
    case 'lerngruppe': return [d.schuljahrId]
    case 'schueler': case 'kategorie': return [d.lerngruppeId]
    case 'leistung': return [d.lerngruppeId, ...(d.kategorieId ? [d.kategorieId] : [])]
    case 'eintrag': return [d.leistungId, d.schuelerId]
    case 'orgaeintrag': return [d.spalteId]
    case 'ueberschreibung': return [d.schuelerId]
    default: return []
  }
}
