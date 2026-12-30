import { store } from './store'
import { neueId, type Eintrag, type Kategorie, type Leistung, type Lerngruppe, type Schueler, type Datensatz } from './modell'
import { finde, umrechnen, anzeigename, type ImportBewertung, type ImportEintrag } from '../kern/importe'
import { standardSchluessel } from '../kern/schluessel'
import { heuteISO } from '../kern/notenschluss'

export interface ImportBericht {
  neueLeistungen: number
  aktualisierteLeistungen: number
  eintraege: number
  neueSchueler: number
  nichtZugeordnet: string[]
  ungueltig: string[]
}

export const leererBericht = (): ImportBericht => ({
  neueLeistungen: 0, aktualisierteLeistungen: 0, eintraege: 0, neueSchueler: 0, nichtZugeordnet: [], ungueltig: [],
})

export function zuordnen(e: ImportEintrag, lg: Lerngruppe): Schueler | undefined {
  const q = store.getSnapshot()
  const liste = q.schueler(lg.id)
  const id = finde(e.vorname, e.nachname, e.externeId, liste.map((s) => ({ id: s.id, vorname: s.vorname, nachname: s.nachname, externeId: s.externeId })))
  return liste.find((s) => s.id === id)
}

/** Schreibt eine Bewertung als Leistung ins Notenbuch. Gleicher Titel + Quelle + Halbjahr → aktualisieren statt doppelt anlegen. */
export function uebernehmen(b: ImportBewertung, quelle: string, lg: Lerngruppe, kategorie: Kategorie, hj: 1 | 2,
  neueSchuelerAnlegen: boolean, bericht: ImportBericht) {
  const q = store.getSnapshot()
  const regeln = q.regeln(lg)
  const werte = b.eintraege.map((e) => e.wert).filter((w) => w != null)
  const allePunkte = b.maxPunkte != null && werte.length > 0 && werte.every((w) => w!.art === 'punkte')
  const alleProzent = werte.length > 0 && werte.every((w) => w!.art === 'prozent')
  const art = allePunkte || alleProzent ? 'punkte' : 'note'
  const maxPunkte = allePunkte ? b.maxPunkte! : alleProzent ? 100 : 0

  const neu: Datensatz[] = []
  const vorhanden = q.leistungen(lg.id).find((l) => l.quelle === quelle && l.titel === b.titel && l.halbjahr === hj)
  const leistung: Leistung = {
    ...(vorhanden ?? {
      typ: 'leistung', id: neueId(), geaendert: 0, lerngruppeId: lg.id, titel: b.titel, quelle, notiz: '', geplant: false,
    }),
    kategorieId: kategorie.id, datum: b.datum ?? vorhanden?.datum ?? heuteISO(), halbjahr: hj, art, maxPunkte,
    gewicht: b.gewicht > 0 ? b.gewicht : vorhanden?.gewicht ?? 1,
  } as Leistung
  if (art === 'punkte' && !leistung.schluessel) {
    leistung.schluessel = lg.standardSchluessel ?? standardSchluessel(regeln)
    leistung.rundung = lg.standardSchluessel ? lg.standardRundung : undefined
  }
  if (vorhanden) bericht.aktualisierteLeistungen++
  else bericht.neueLeistungen++
  neu.push(leistung)

  const schluessel = q.schluessel(leistung, lg)
  const neueSchueler: Schueler[] = []
  for (const ie of b.eintraege) {
    let s = zuordnen(ie, lg) ?? neueSchueler.find((x) => anzeigename(x) === anzeigename(ie))
    if (!s && neueSchuelerAnlegen) {
      s = { typ: 'schueler', id: neueId(), geaendert: 0, lerngruppeId: lg.id, vorname: ie.vorname, nachname: ie.nachname, externeId: ie.externeId, notiz: '' }
      neueSchueler.push(s)
      neu.push(s)
      bericht.neueSchueler++
    }
    if (!s) { bericht.nichtZugeordnet.push(anzeigename(ie)); continue }
    if (!s.externeId && ie.externeId && !neueSchueler.includes(s)) neu.push({ ...s, externeId: ie.externeId })

    const alt = vorhanden ? q.eintrag(leistung.id, s.id) : undefined
    const e: Eintrag = {
      typ: 'eintrag', id: alt?.id ?? neueId(), geaendert: 0, leistungId: leistung.id, schuelerId: s.id,
      status: 'gewertet', kommentar: ie.kommentar || alt?.kommentar || '', ueberschreibung: alt?.ueberschreibung,
    }
    if (ie.fehlt || !ie.wert) {
      e.status = 'fehlt'
    } else if (art === 'punkte' && ie.wert.art !== 'note') {
      e.punkte = ie.wert.wert
    } else {
      const w = umrechnen(ie.wert, b.maxPunkte, schluessel, regeln, q.rundung(leistung, lg))
      if (w == null) { bericht.ungueltig.push(`${anzeigename(ie)} (${b.titel})`); continue }
      e.wert = w
    }
    neu.push(e)
    bericht.eintraege++
  }
  store.alleSchreiben(neu)
}
