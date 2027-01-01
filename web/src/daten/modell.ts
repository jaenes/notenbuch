import type { Notenskala } from '../kern/notenformat'
import type { Notenschluessel, Rundung } from '../kern/schluessel'
import type { VorlageStufe } from '../kern/vorlagen'
import type { PeerRegel } from '../kern/peer'
import type { RasterDef, RasterTeam, RasterWahl } from '../kern/raster'
import type { HelpVersuch } from '../kern/help'
import type { Eintragsstatus } from '../kern/rechner'
import type { Ferien } from '../kern/schultage'

// Jeder Datensatz ist flach und hat eine ID – so lässt er sich einzeln verschlüsseln und synchronisieren.

interface Basis {
  id: string
  /** Zeitpunkt der letzten Änderung (ms) – entscheidet bei Konflikten („neuere Änderung gewinnt“). */
  geaendert: number
  geloescht?: boolean
}

/** Schulabteilung (z. B. Sek I, Sek II, Berufsschule) mit eigenem Notenschluss */
export interface Abteilung {
  id: string
  name: string
  notenschlussHJ1?: string
  notenschlussHJ2?: string
}

export interface Schuljahr extends Basis {
  typ: 'schuljahr'
  name: string
  beginn: string
  notenschlussHJ1?: string
  notenschlussHJ2?: string
  /** Kürzel wie 'HE' – bestimmt die Feiertage */
  bundesland?: string
  ferien?: Ferien[]
  /** Abteilungen mit eigenen Notenschlussterminen; ohne eigenes Datum gilt der Termin des Schuljahrs */
  abteilungen?: Abteilung[]
}

export interface Lerngruppe extends Basis {
  typ: 'lerngruppe'
  schuljahrId: string
  name: string
  fach: string
  farbe: string
  skala: Notenskala
  tendenz: number
  rundungsgrenze: number
  leereKategorienUmverteilen: boolean
  jahresnoteAusBeidenHalbjahren: boolean
  /** Anteil des 1. Halbjahres an der Jahresnote in Prozent (fehlt = 50) */
  anteilHalbjahr1?: number
  standardSchluessel?: Notenschluessel
  /** Rundung der Punktgrenzen für den Standardschlüssel (fehlt = exakt) */
  standardRundung?: Rundung
  /** Wie viele Noten jede Schülerin/jeder Schüler bis zum Notenschluss mindestens braucht (Standard 2). */
  mindestNoten?: number
  /** Emoji oder kurzes Kürzel für Seitenleiste und Titel */
  symbol?: string
  /** Prozessnoten (HeLP Desk) aktiviert – standardmäßig aus */
  prozessnoten?: boolean
  abteilungId?: string
  /** Fächer derselben Klasse haben dieselbe klasseId (fehlt = eigene ID) */
  klasseId?: string
  /** Lehrkraft leitet diese Klasse: zeigt die Orga-Spalten (gilt für alle Fächer der Klasse) */
  klassenlehrer?: boolean
}

export interface Schueler extends Basis {
  typ: 'schueler'
  lerngruppeId: string
  vorname: string
  nachname: string
  externeId?: string
  /** dieselbe Person in anderen Fächern und Kursen (fehlt = eigene ID) */
  personId?: string
  /** Stammklasse, wenn der Kurs aus mehreren Klassen gemischt ist */
  klasse?: string
  /** YYYY-MM-DD */
  geburtsdatum?: string
  notiz: string
  /** Kleines JPEG als Data-URL */
  foto?: string
}

export interface Kategorie extends Basis {
  typ: 'kategorie'
  lerngruppeId: string
  name: string
  gewicht: number
  sortierung: number
}

export type Leistungsart = 'note' | 'punkte' | 'raster' | 'help'

export interface Leistung extends Basis {
  typ: 'leistung'
  lerngruppeId: string
  kategorieId?: string
  titel: string
  datum: string
  halbjahr: 1 | 2
  art: Leistungsart
  maxPunkte: number
  gewicht: number
  geplant: boolean
  schluessel?: Notenschluessel
  /** Rundung der Punktgrenzen (fehlt = exakt) */
  rundung?: Rundung
  /** Bewertungsraster (Kopie zum Zeitpunkt des Anlegens – spätere Änderungen an der Vorlage ändern alte Noten nicht) */
  raster?: RasterDef
  /** weitere Raster in derselben Spalte (z. B. andere Methode je Schüler); Nr. 1 = weitereRaster[0] */
  weitereRaster?: RasterDef[]
  /** Teams: Teamkriterien einmal für alle, Einzelkriterien je Schüler */
  teams?: RasterTeam[]
  /** Peer-Bewertung in den Teams */
  peer?: PeerRegel
  /** HeLP-Plan beendet: Wer nie angetreten ist, bekommt jetzt die 6 */
  helpAbgeschlossen?: boolean
  quelle: string
  notiz: string
}

export interface Eintrag extends Basis {
  typ: 'eintrag'
  leistungId: string
  schuelerId: string
  wert?: number
  punkte?: number
  status: Eintragsstatus
  ueberschreibung?: number
  /** Note stammt aus einem Nachtermin (vorher entschuldigt gefehlt) */
  nachtermin?: boolean
  /** Raster: gewählte Stufe je Kriterium (0 = Sehr gut … 5 = Ungenügend) */
  rasterWahl?: RasterWahl
  /** Raster bei Notenpunkten: genaue Punkte je Kriterium (sonst Mitte der Stufe) */
  rasterPunkte?: (number | null)[]
  /** welches Raster der Spalte (fehlt = 0, das Standardraster) */
  rasterNr?: number
  /** HeLP-Plan: alle Könnensnachweise in Reihenfolge */
  versuche?: HelpVersuch[]
  /** HeLP-Plan: erbrachte Zusätze (je ein Schritt besser, zusammen höchstens eine Notenstufe) */
  heft?: boolean
  reflexion?: boolean
  handlungsprodukt?: boolean
  lernpartner?: boolean
  konsolidierung?: boolean
  uebungsplattform?: boolean
  kommentar: string
}

export interface Ueberschreibung extends Basis {
  typ: 'ueberschreibung'
  schuelerId: string
  halbjahr: 1 | 2
  /** undefined = Zeugnisnote */
  kategorieId?: string
  wert: number
  begruendung: string
}

/** Eigene Notenschlüssel-Vorlage (wird mit synchronisiert) */
export interface Schluesselvorlage extends Basis {
  typ: 'schluesselvorlage'
  name: string
  skala: Notenskala
  rundung: Rundung
  stufen: VorlageStufe[]
}

/** Eigenes oder aus der Methodenbox geladenes Bewertungsraster (wird synchronisiert) */
export interface Rastervorlage extends Basis, RasterDef {
  typ: 'rastervorlage'
}

/** Orga-Spalte einer Klasse zum Abhaken (z. B. Kopiergeld) – zählt nie in Noten */
export interface OrgaSpalte extends Basis {
  typ: 'orgaspalte'
  klasseId: string
  titel: string
  frist?: string
  sortierung: number
}

export interface OrgaEintrag extends Basis {
  typ: 'orgaeintrag'
  spalteId: string
  personId: string
  erledigt: boolean
}

export type Datensatz = Schuljahr | Lerngruppe | Schueler | Kategorie | Leistung | Eintrag | Ueberschreibung | Schluesselvorlage | Rastervorlage | OrgaSpalte | OrgaEintrag
export type Typ = Datensatz['typ']
export type Neu<T extends Datensatz> = Omit<T, 'id' | 'geaendert'> & { id?: string }

export const neueId = () => crypto.randomUUID()

export const FARBEN: Record<string, string> = {
  blau: '#0a84ff', rot: '#ff3b30', orange: '#ff9500', gruen: '#34c759', lila: '#af52de', pink: '#ff2d55', grau: '#8e8e93',
}
