// Mathe-HeLP: Jedes Thema ist ein Plan. Könnensnachweise (KN) gibt es auf Niveau A (Note 4), B (Note 3) und C (Note 2).
// Jeder Zusatz (Heft, Übungsplattform …) verbessert eine bestandene Note um einen Schritt: 4 → 4+ (3,7) → 3- (3,3) → 3.
// Mehr als eine ganze Notenstufe geht nicht.

export type HelpNiveau = 'A' | 'B' | 'C'
/** offen = angetreten, Ergebnis steht noch aus */
export type HelpErgebnis = 'bestanden' | 'nicht' | 'offen'

export interface HelpVersuch {
  niveau: HelpNiveau
  /** leer = Datum unbekannt (z. B. aus einem anderen Programm übernommen) */
  datum: string
  ergebnis: HelpErgebnis
}

export interface HelpDaten {
  versuche?: HelpVersuch[]
  heft?: boolean
  reflexion?: boolean
  handlungsprodukt?: boolean
  lernpartner?: boolean
  konsolidierung?: boolean
  /** auf der Übungsplattform gut geübt */
  uebungsplattform?: boolean
}

export type HelpZusatz = 'heft' | 'reflexion' | 'handlungsprodukt' | 'lernpartner' | 'konsolidierung' | 'uebungsplattform'
export const ZUSAETZE: [HelpZusatz, string, string][] = [
  ['heft', '📓', 'Heft'], ['uebungsplattform', '💻', 'Übungsplattform'], ['reflexion', '💭', 'Reflexion'], ['handlungsprodukt', '🛠️', 'Handlungsprodukt'],
  ['lernpartner', '🤝', 'Lernpartner'], ['konsolidierung', '🔁', 'Konsolidierung'],
]
/** Verbesserung nach 0, 1, 2 und ab 3 Zusätzen – höchstens eine Notenstufe */
const VERBESSERUNG = [0, 0.3, 0.7, 1]
/** Abstand von + und - in HeLP-Plänen (4+ = 3,7) */
export const HELP_TENDENZ = 0.3
export const zusaetzeVon = (d: HelpDaten) => ZUSAETZE.filter(([k]) => d[k])

export const NIVEAUS: HelpNiveau[] = ['A', 'B', 'C']
export const NIVEAU_NOTE: Record<HelpNiveau, number> = { A: 4, B: 3, C: 2 }
export const HELP_ZEICHEN: Record<HelpErgebnis, string> = { bestanden: '✓', nicht: '✗', offen: '…' }

export interface HelpStand {
  /** undefined = noch keine Note */
  wert?: number
  /** höchstes bestandenes Niveau */
  bestes?: HelpNiveau
  anzahl: number
  nichtBestanden: number
  /** ein Versuch wartet auf sein Ergebnis */
  offen: boolean
  /** Niveaus, die als Nächstes erlaubt sind */
  erlaubt: HelpNiveau[]
}

export function helpStand(d: HelpDaten, abgeschlossen = false): HelpStand {
  const v = d.versuche ?? []
  const bestes = [...NIVEAUS].reverse().find((n) => v.some((x) => x.niveau === n && x.ergebnis === 'bestanden'))
  const nichtBestanden = v.filter((x) => x.ergebnis === 'nicht').length
  const offen = v.some((x) => x.ergebnis === 'offen')

  let wert: number | undefined
  if (bestes) wert = Math.round((NIVEAU_NOTE[bestes] - VERBESSERUNG[Math.min(3, zusaetzeVon(d).length)]) * 10) / 10
  else if (nichtBestanden) wert = 5
  else if (!v.length && abgeschlossen) wert = 6

  let erlaubt: HelpNiveau[]
  if (offen) erlaubt = []
  else if (bestes) erlaubt = NIVEAUS.slice(NIVEAUS.indexOf(bestes) + 1)
  else erlaubt = nichtBestanden ? ['A'] : [...NIVEAUS]

  return { wert, bestes, anzahl: v.length, nichtBestanden, offen, erlaubt }
}

/** z. B. „C ✗ · A ✓“ */
export const versucheText = (d: HelpDaten) => (d.versuche ?? []).map((v) => `${v.niveau} ${HELP_ZEICHEN[v.ergebnis]}`).join(' · ')
export const versucheAnzahl = (n: number) => `${n} ${n === 1 ? 'Versuch' : 'Versuche'}`
