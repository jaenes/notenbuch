// Inhalte für den PDF-Export: Notenblatt je Schüler und Klassenliste. Hier wird nur zusammengestellt, gerechnet wird in Abfragen.

import type { Abfragen } from './abfragen'
import type { Eintrag, Leistung, Lerngruppe, Schueler, Schuljahr } from './modell'
import { gruppennoteVon, noteAusTeam, noteVon, peerStandVon, peerVon, teamVon, wirksam } from './rasterbewertung'
import { anzeige, dezimal, zahlText, type Rechenregeln } from '../kern/notenformat'
import { heuteISO } from '../kern/notenschluss'
import { statusKurz, zaehlt } from '../kern/rechner'
import { notenspiegel } from '../kern/notenspiegel'
import { zusaetzeVon, type HelpErgebnis } from '../kern/help'
import { JE_KOPF } from '../kern/peer'
import { rasterQuellen } from '../kern/kursarbeit'
import { STUFEN, anteile, kurzTitel, mitTeilnoten, teilWert, teilnotenGesamt, offeneKriterien, punkteMitte, type RasterDef, type RasterTeam } from '../kern/raster'

/** Emojis und andere Zeichen entfernen, die die PDF-Schrift nicht hat */
export const druckbar = (t: string) => t.normalize('NFC')
  .replace(/[^\n\u0020-\u007E\u00A0-\u024F\u0370-\u03FF\u0400-\u045F\u1E00-\u1EFF\u2010-\u2015\u2018-\u201F\u2020-\u2022\u2026\u2030\u2032\u2033\u2039\u203A\u20AC\u2122\u2190-\u2193\u2212\u2248\u2260\u2264\u2265]/gu, '')
  .replace(/[ \t]{2,}/g, ' ').trim()

export const langDatum = (iso: string) => (iso ? iso.split('-').reverse().join('.') : '')

/** Note für den Druck; wert steuert die Farbe */
export interface DruckNote { text: string; wert?: number }
export interface BlattZeile { datum: string; titel: string; gewicht: string; ergebnis: string; note: DruckNote; details: string[] }
export interface BlattKategorie { name: string; anteil: string; schnitt: DruckNote; zeilen: BlattZeile[] }
export interface Notenblatt {
  name: string; untertitel: string; stand: string
  zwischenstand: boolean
  noten: { titel: string; note: DruckNote }[]
  kategorien: BlattKategorie[]
}

const HELP_WORT: Record<HelpErgebnis, string> = { bestanden: 'bestanden', nicht: 'nicht bestanden', offen: 'Ergebnis offen' }

const kopf = (q: Abfragen, lg: Lerngruppe, hj: 1 | 2) =>
  druckbar([lg.name, lg.fach, `${hj}. Halbjahr`, q.get<Schuljahr>(lg.schuljahrId)?.name].filter(Boolean).join(' · '))

const istZwischenstand = (q: Abfragen, lg: Lerngruppe, hj: 1 | 2, heute: string) => { const ns = q.notenschluss(lg, hj); return !!ns && heute <= ns }

const notenName = (lg: Lerngruppe, hj: 1 | 2) => (hj === 2 && lg.jahresnoteAusBeidenHalbjahren ? 'Jahresnote' : `Note ${hj}. Halbjahr`)

function druckNote(q: Abfragen, l: Leistung, lg: Lerngruppe, e?: Eintrag): DruckNote {
  if (!e) return { text: '–' }
  const wert = q.wirksamerWert(e, l, lg)
  if (e.status !== 'gewertet') return { text: statusKurz(e.status, lg.skala), wert: zaehlt(e.status) ? wert : undefined }
  return wert == null ? { text: '–' } : { text: anzeige(wert, q.anzeigeRegeln(l, lg, e)), wert }
}

const schnittNote = (w?: number): DruckNote => (w == null ? { text: '–' } : { text: dezimal(w), wert: w })

const freiText = (n: number, regeln: Rechenregeln) => (regeln.skala === 'punkte15' ? `${zahlText(n)} Punkte` : `Note ${anzeige(n, regeln)}`)

/** „Gruppennote 11 Punkte, Peer-Bewertung: 23 Punkte (gleich verteilt wären 20)“ – ohne Namen anderer Schüler */
function peerText(l: Leistung, schuelerId: string, e: Eintrag, regeln: Rechenregeln): string | undefined {
  const team = l.peer && teamVon(l, schuelerId)
  if (!team || (l.art === 'note' ? !noteAusTeam(l, schuelerId, e) : l.art !== 'raster')) return undefined
  const g = gruppennoteVon(l, team, regeln.skala)
  const p = peerVon(l, schuelerId, regeln.skala)
  if (g == null) return undefined
  return `${l.art === 'note' ? 'Gruppennote' : 'Teamkriterien'}: ${freiText(g, regeln)}${p ? `, Peer-Bewertung: ${zahlText(p.eigene)} Punkte (gleich verteilt wären es ${zahlText(p.soll)})${p.regel.prozent < 100 ? `, zählt zu ${zahlText(p.regel.prozent)} %` : ''}` : ''}`
}

/** Begründung, Rasterstufen, Könnensnachweise: alles, was die Note erklärt */
function details(l: Leistung, s: Schueler, regeln: Rechenregeln, e?: Eintrag): string[] {
  if (!e) return []
  const z: string[] = []
  if (e.status === 'fehlt') z.push('entschuldigt gefehlt, Nachtermin offen')
  if (e.status === 'nichtGewertet') z.push('nicht feststellbar, zählt nicht')
  if (e.nachtermin && e.status === 'gewertet') z.push('Note aus dem Nachtermin')
  if (l.art === 'help' && e.status === 'gewertet') {
    z.push(e.versuche?.length ? `Könnensnachweise: ${e.versuche.map((v) => `${v.niveau} ${HELP_WORT[v.ergebnis]}`).join(', ')}` : 'zu keinem Könnensnachweis angetreten')
    const zu = zusaetzeVon(e)
    if (zu.length) z.push(`Zusätze: ${zu.map(([, , name]) => name).join(', ')}`)
  }
  if (l.art === 'raster' && l.raster && e.status === 'gewertet') {
    const w = wirksam(l, s.id, e)
    const stufen = w.r.kriterien.flatMap((k, i) => {
      if (!k.teil) return w.wahl[i] == null ? [] : [`${k.titel}: ${k.frei && w.punkte[i] != null ? freiText(w.punkte[i]!, regeln) : STUFEN[w.wahl[i]!].name}`]
      // Teilnote mit Raster: nur das Ergebnis, die Stufen stehen im ausgefüllten Raster
      if (w.r.kriterien[i - 1]?.teil?.id === k.teil.id) return []
      const t = teilWert(w.r, w.r.kriterien.map((_, x) => x).filter((x) => w.r.kriterien[x].teil?.id === k.teil!.id), w.wahl, regeln.skala, w.punkte)
      return t.wert == null ? [] : [`${k.teil.name}: ${dezimal(t.wert, 2)}`]
    })
    if (stufen.length) z.push(stufen.join(' · '))
  }
  if (e.status === 'gewertet') { const p = peerText(l, s.id, e, regeln); if (p) z.push(p) }
  if (e.kommentar.trim()) z.push(e.kommentar)
  return z.map(druckbar).filter(Boolean)
}

/** Notenblatt eines Schülers. Die private Notiz zum Schüler kommt bewusst nie hinein. */
export function notenblatt(q: Abfragen, lg: Lerngruppe, s: Schueler, hj: 1 | 2, o: { begruendungen: boolean; gesamt: boolean }, heute = heuteISO()): Notenblatt {
  const erg = q.ergebnis(lg, s, hj)
  const leistungen = q.leistungenFuerZeugnis(lg, hj).filter((l) => !l.geplant)
  const regeln = q.regeln(lg)
  const noten: Notenblatt['noten'] = []
  if (o.gesamt) {
    const zeugnis = (w?: number): DruckNote => (w == null ? { text: '–' } : { text: anzeige(w, regeln), wert: w })
    if (hj === 2) noten.push({ titel: 'Note 1. Halbjahr', note: zeugnis(q.ergebnis(lg, s, 1).zeugnisnote) })
    noten.push({ titel: 'Schnitt', note: schnittNote(erg.berechneterSchnitt) }, { titel: notenName(lg, hj), note: zeugnis(erg.zeugnisnote) })
  }
  return {
    name: druckbar(`${s.vorname} ${s.nachname}`), untertitel: kopf(q, lg, hj), stand: langDatum(heute),
    zwischenstand: istZwischenstand(q, lg, hj, heute), noten,
    kategorien: erg.kategorien.map((k) => ({
      name: druckbar(k.name), anteil: k.wirksamerAnteil != null ? `zählt ${Math.round(k.wirksamerAnteil * 100)} %` : '',
      schnitt: schnittNote(k.schnitt),
      zeilen: leistungen.filter((l) => l.kategorieId === k.id).map((l) => {
        const e = q.eintragZaehlend(l, s.id)
        return {
          datum: langDatum(l.datum), titel: druckbar(l.titel), gewicht: l.gewicht !== 1 ? `zählt ×${zahlText(l.gewicht)}` : '',
          ergebnis: l.art === 'punkte' && e?.status === 'gewertet' && e.punkte != null ? `${zahlText(e.punkte)} von ${zahlText(l.maxPunkte)} P.` : '',
          note: druckNote(q, l, lg, e), details: o.begruendungen ? details(l, s, regeln, e) : [],
        }
      }),
    })).filter((k) => k.zeilen.length || k.schnitt.wert != null),
  }
}

export interface Klassenliste {
  titel: string; untertitel: string; stand: string; zwischenstand: boolean
  /** gruppe = Kategorie; fett = Schnitt- und Notenspalten */
  spalten: { titel: string; unter: string; gruppe: string; fett: boolean }[]
  zeilen: { name: string; noten: DruckNote[] }[]
  schnitt: DruckNote[]
  spiegel: string
}

export function klassenliste(q: Abfragen, lg: Lerngruppe, schueler: Schueler[], hj: 1 | 2, heute = heuteISO()): Klassenliste {
  const regeln = q.regeln(lg)
  const mittel = (w: (number | undefined)[]) => { const z = w.filter((x): x is number => x != null); return z.length ? z.reduce((a, b) => a + b, 0) / z.length : undefined }
  const leistungen = q.leistungenFuerZeugnis(lg, hj).filter((l) => !l.geplant)
  type Spalte = Klassenliste['spalten'][number] & { note: (s: Schueler) => DruckNote; mittel?: number }
  const sp: Spalte[] = []
  for (const k of q.kategorien(lg.id)) {
    const eigene = leistungen.filter((l) => l.kategorieId === k.id)
    const gruppe = druckbar(k.name)
    for (const l of eigene) sp.push({
      titel: druckbar(l.titel), unter: langDatum(l.datum).slice(0, 6) + (l.gewicht !== 1 ? ` ×${zahlText(l.gewicht)}` : ''), gruppe, fett: false,
      note: (s) => druckNote(q, l, lg, q.eintragZaehlend(l, s.id)), mittel: q.klassenschnitt(l, lg),
    })
    if (eigene.length) sp.push({ titel: `Schnitt ${gruppe}`, unter: '', gruppe, fett: true, note: (s) => schnittNote(q.ergebnis(lg, s, hj).kategorien.find((x) => x.id === k.id)?.schnitt) })
  }
  const zeugnis = (s: Schueler, h: 1 | 2): DruckNote => { const w = q.ergebnis(lg, s, h).zeugnisnote; return w == null ? { text: '–' } : { text: anzeige(w, regeln), wert: w } }
  if (hj === 2) sp.push({ titel: 'Note 1. Halbjahr', unter: '', gruppe: 'Gesamt', fett: true, note: (s) => zeugnis(s, 1) })
  sp.push({ titel: 'Schnitt gesamt', unter: '', gruppe: 'Gesamt', fett: true, note: (s) => schnittNote(q.ergebnis(lg, s, hj).berechneterSchnitt) })
  sp.push({ titel: notenName(lg, hj), unter: '', gruppe: 'Gesamt', fett: true, note: (s) => zeugnis(s, hj) })
  const spiegel = notenspiegel(schueler.map((s) => q.ergebnis(lg, s, hj).zeugnisnote).filter((w): w is number => w != null), lg.skala)
  return {
    titel: druckbar(['Notenliste', lg.name].join(' ')), untertitel: kopf(q, lg, hj), stand: langDatum(heute), zwischenstand: istZwischenstand(q, lg, hj, heute),
    spalten: sp.map(({ titel, unter, gruppe, fett }) => ({ titel, unter, gruppe, fett })),
    zeilen: schueler.map((s) => ({ name: druckbar(`${s.nachname}, ${s.vorname}`), noten: sp.map((x) => x.note(s)) })),
    schnitt: sp.map((x) => schnittNote(x.mittel ?? mittel(schueler.map((s) => x.note(s).wert)))),
    spiegel: spiegel.anzahl ? `Notenspiegel ${notenName(lg, hj)}   ${spiegel.stufen.filter((x) => lg.skala === 'note1bis6' || x.anzahl).map((x) => `${x.label}: ${x.anzahl}`).join('  ·  ')}` : '',
  }
}

/** Ausgefülltes Raster eines Schülers */
export interface Rasterblatt {
  name: string; leistung: string; untertitel: string; raster: string
  /** fehlt, wenn die Note nicht mit aufs Blatt soll */
  note?: DruckNote
  hinweise: string[]
  kommentar: string
  stufen: { name: string; wert: string }[]
  /** Fußnoten, stehen auf jeder Seite */
  quellen: string[]
  bereiche: { name: string; anteil: string; kriterien: { titel: string; anteil: string; stufen: string[]; gewaehlt: number | null; punkte: string }[] }[]
}

/** Hat der Schüler in dieser Spalte ein ausgefülltes Raster? (NF6, entschuldigt oder nur übernommene Note: nein) */
export const hatRaster = (q: Abfragen, l: Leistung, s: Schueler): boolean => {
  const e = q.eintrag(l.id, s.id)
  return l.art === 'raster' && !!l.raster && e?.status === 'gewertet' && wirksam(l, s.id, e).wahl.some((x) => x != null)
}

export function rasterblatt(q: Abfragen, lg: Lerngruppe, l: Leistung, s: Schueler, o: { note: boolean; kommentar: boolean }): Rasterblatt {
  const e = q.eintrag(l.id, s.id)
  const w = wirksam(l, s.id, e)
  const r: RasterDef = w.r
  const a = anteile(r)
  const quellen = rasterQuellen(r)
  const mss = lg.skala === 'punkte15'
  const regeln = q.regeln(lg)
  const berechnet = noteVon(l, s.id, e, lg.skala)
  const wert = e && q.wirksamerWert(e, l, lg)
  const offen = offeneKriterien(r, w.wahl)
  const hinweise: string[] = []
  if (offen) hinweise.push(`${offen} ${offen === 1 ? 'Kriterium ist' : 'Kriterien sind'} nicht bewertet und ${offen === 1 ? 'zählt' : 'zählen'} nicht mit.`)
  if (o.note && berechnet != null && wert != null && Math.abs(berechnet - wert) > 0.005) hinweise.push(`Aus den Stufen berechnet: ${anzeige(berechnet, regeln)}. Die Note wurde abweichend davon festgelegt.`)
  const gesamt = mitTeilnoten(r) ? teilnotenGesamt(r, w.wahl, lg.skala, w.punkte) : undefined
  const teile = gesamt?.teile
  if (o.note && gesamt?.gekappt) hinweise.push('0 Punkte in Sprache oder Inhalt: insgesamt höchstens 3 Punkte.')
  if (o.note && e) { const p = peerText(l, s.id, e, regeln); if (p) hinweise.push(`${p}.`) }
  if (e?.nachtermin) hinweise.push('Note aus dem Nachtermin.')
  return {
    name: druckbar(`${s.vorname} ${s.nachname}`), leistung: druckbar(l.titel),
    untertitel: druckbar([lg.name, lg.fach, langDatum(l.datum)].filter(Boolean).join(' · ')),
    raster: druckbar(r.name),
    note: o.note ? { ...druckNote(q, l, lg, e) } : undefined,
    hinweise, kommentar: o.kommentar ? druckbar(e?.kommentar ?? '') : '',
    stufen: STUFEN.map((st) => ({ name: st.name, wert: !mss ? `Note ${st.nr}` : st.punkte[0] ? `${st.punkte[0]}–${st.punkte[1]} Punkte` : '0 Punkte' })),
    quellen: quellen.map((x) => `${x.zeichen} ${x.text} ${x.url}`),
    bereiche: r.bereiche.flatMap((b, bi) => {
      const zeile = (i: number) => {
        const k = r.kriterien[i]
        return {
          titel: druckbar(kurzTitel(k)), anteil: a[i] > 0 ? `${dezimal(a[i], 1)} %` : 'zählt nicht',
          stufen: STUFEN.map((_, j) => druckbar(k.stufen[j] ?? '')), gewaehlt: w.wahl[i] ?? null,
          punkte: k.frei && w.punkte[i] != null ? freiText(w.punkte[i]!, regeln) : mss && w.wahl[i] != null ? `${w.punkte[i] ?? punkteMitte(w.wahl[i]!)} Punkte` : '',
        }
      }
      const stellen = r.kriterien.map((_, i) => i).filter((i) => r.kriterien[i].bereich === b.id)
      if (!stellen.length) return []
      const teilIds = [...new Set(stellen.flatMap((i) => r.kriterien[i].teil?.id ?? []))]
      return [{
      name: druckbar(b.name) + quellen.filter((x) => x.bereiche.includes(b.id)).map((x) => x.zeichen).join(''), anteil: `${zahlText(b.prozent)} %${o.note && teile?.[bi]?.wert != null ? `, Teilnote ${dezimal(teile[bi].wert!, 2)}` : ''}`,
      kriterien: stellen.filter((i) => !r.kriterien[i].teil).map(zeile),
      }, ...teilIds.map((id) => {
        const ks = stellen.filter((i) => r.kriterien[i].teil?.id === id)
        const t = teilWert(r, ks, w.wahl, lg.skala, w.punkte)
        const anteil = ks.reduce((s, i) => s + a[i], 0)
        return { name: druckbar(`${b.name}: ${r.kriterien[ks[0]].teil!.name}`), anteil: `${anteil > 0 ? `${dezimal(anteil, 1)} %` : 'zählt nicht'}${o.note && t.wert != null ? `, Teilnote ${dezimal(t.wert, 2)}` : ''}`, kriterien: ks.map(zeile) }
      })]
    }),
  }
}

/** Zettel, auf dem eine Gruppe ihre Peer-Punkte aushandelt */
export interface Peerzettel { titel: string; untertitel: string; team: string; anleitung: string[]; namen: string[]; gesamt: string }

export function peerzettel(q: Abfragen, lg: Lerngruppe, l: Leistung, team?: RasterTeam): Peerzettel {
  const regel = l.peer!
  const regeln = q.regeln(lg)
  const namen = (team?.mitglieder ?? []).map((m) => q.get<Schueler>(m)).filter((s): s is Schueler => !!s).map((s) => druckbar(`${s.vorname} ${s.nachname}`))
  const g = team && gruppennoteVon(l, team, lg.skala)
  const st = team && peerStandVon(l, team, lg.skala)
  const gesamt = st?.gesamt
  const kopf = regel.basis === 'kopf'
  return {
    titel: druckbar(l.titel), untertitel: druckbar([lg.name, lg.fach, langDatum(l.datum)].filter(Boolean).join(' · ')), team: druckbar(team?.name ?? ''), namen,
    gesamt: gesamt != null ? zahlText(gesamt) : '',
    anleitung: [
      'Entscheidet gemeinsam, wer wie viel zum Ergebnis beigetragen hat, und verteilt dafür eure Punkte.',
      kopf ? `Ihr bekommt ${JE_KOPF} Punkte pro Person${gesamt != null ? `, zusammen also ${zahlText(gesamt)} Punkte` : ''}. Haben alle gleich viel beigetragen, bekommt jede Person ${JE_KOPF}.`
        : g != null && st?.soll != null ? `Eure Gruppennote ist ${lg.skala === 'punkte15' ? freiText(g, regeln) : `${anzeige(g, regeln)}, das sind ${st.soll} Notenpunkte`}. Mal ${namen.length} Personen ergibt das ${zahlText(gesamt)} Punkte. Haben alle gleich viel beigetragen, bekommt jede Person ${st.soll}.`
          : 'Eure Punkte ergeben sich aus der Gruppennote in Notenpunkten mal der Zahl der Personen. Haben alle gleich viel beigetragen, bekommen alle gleich viele Punkte.',
      `Wer mehr beigetragen hat, bekommt mehr, wer weniger beigetragen hat, weniger.${kopf ? '' : ' Mehr als 15 Punkte für eine Person gehen nicht.'} Ihr dürft nicht mehr Punkte verteilen, als ihr habt.`,
      'Begründet die Punkte kurz. Mit der Unterschrift stimmt ihr der Verteilung zu.',
    ],
  }
}

export const dateiname = (...teile: string[]) => `${druckbar(teile.filter(Boolean).join(' ')).replace(/[^\p{L}\p{N} _.-]+/gu, ' ').replace(/ {2,}/g, ' ').trim()}.pdf`
