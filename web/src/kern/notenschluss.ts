// „Was steht noch an?“ bis zum Notenschluss.

export interface LeistungInfo {
  titel: string
  datum?: string // YYYY-MM-DD
  geplant: boolean
  /** Grund, falls das Datum kein Schultag ist (Ferien, Feiertag, Wochenende) */
  keinSchultag?: string
  ohneEintrag: string[]
  fehlend: string[]
}

export type Dringlichkeit = 0 | 1 | 2 | 3 // info, bald, dringend, verpasst

export interface Punkt {
  text: string
  dringlichkeit: Dringlichkeit
}

const tag = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number)
  return Date.UTC(y, m - 1, d)
}

export function heuteISO(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

export function tageBis(datum: string, heute: string): number {
  return Math.round((tag(datum) - tag(heute)) / 86400000)
}

export function kurzDatum(iso: string): string {
  const [, m, d] = iso.split('-')
  return `${d}.${m}.`
}

export interface Zusatz {
  /** Schultage bis zum Notenschluss (heute mitgezählt), wenn ein Schulkalender bekannt ist */
  schultage?: number
  /** Mindestzahl an Noten pro Schüler */
  mindest?: number
  /** Schüler unter der Mindestzahl: ID → Anzahl vorhandener Noten */
  zuWenig?: Record<string, number>
}

export function uebersicht(
  notenschluss: string | undefined,
  heute: string,
  leistungen: LeistungInfo[],
  namen: Record<string, string>,
  kategorienOhneNote: string[] = [],
  zusatz: Zusatz = {},
): Punkt[] {
  const punkte: Punkt[] = []
  // „Rest“ in Kalenderwochen gemessen: 7 Tage ≈ 5 Schultage
  let wochen = 99
  if (notenschluss) {
    const t = tageBis(notenschluss, heute)
    const st = zusatz.schultage
    wochen = t < 0 ? -1 : st != null ? st / 5 : t / 7
    const d: Dringlichkeit = t < 0 ? 3 : wochen <= 1 ? 2 : wochen <= 3 ? 1 : 0
    const text = t < 0 ? `Notenschluss war vor ${-t} Tagen.`
      : t === 0 ? 'Heute ist Notenschluss.'
      : st != null ? `Noch ${st} ${st === 1 ? 'Schultag' : 'Schultage'} bis Notenschluss (${t} Kalendertage).`
      : `Noch ${t} Tage bis Notenschluss.`
    punkte.push({ text, dringlichkeit: d })
  } else {
    punkte.push({ text: 'Kein Notenschluss eingetragen.', dringlichkeit: 0 })
  }
  const stufe = (wDringend: number): Dringlichkeit => (wochen <= wDringend ? 2 : 1)
  const sortNamen = (ids: string[]) => ids.map((i) => namen[i]).filter(Boolean).sort((a, b) => a.localeCompare(b, 'de'))

  const zuWenig = Object.entries(zusatz.zuWenig ?? {})
  if (zuWenig.length > 0 && zusatz.mindest) {
    const liste = zuWenig
      .filter(([id]) => namen[id])
      .sort((a, b) => a[1] - b[1] || namen[a[0]].localeCompare(namen[b[0]], 'de'))
      .map(([id, n]) => `${namen[id]} (${n})`)
    punkte.push({
      text: `Weniger als ${zusatz.mindest} Noten: ${liste.join(', ')}.`,
      dringlichkeit: wochen < 0 ? 3 : stufe(2),
    })
  }

  for (const l of leistungen) {
    if (l.geplant) {
      if (l.datum && notenschluss && l.datum > notenschluss) {
        punkte.push({ text: `„${l.titel}“ ist nach dem Notenschluss geplant.`, dringlichkeit: 2 })
      } else if (l.datum && l.keinSchultag) {
        punkte.push({ text: `„${l.titel}“ ist am ${kurzDatum(l.datum)} geplant – da ist kein Unterricht (${l.keinSchultag}).`, dringlichkeit: 2 })
      } else if (l.datum) {
        punkte.push({ text: `Geplant: „${l.titel}“ am ${kurzDatum(l.datum)}`, dringlichkeit: stufe(1) })
      } else {
        punkte.push({ text: `Geplant ohne Datum: „${l.titel}“.`, dringlichkeit: 1 })
      }
      continue
    }
    if (l.ohneEintrag.length > 0) {
      const n = sortNamen(l.ohneEintrag)
      punkte.push({ text: `„${l.titel}“: ${n.length} ohne Eintrag (${n.join(', ')}).`, dringlichkeit: stufe(1) })
    }
    if (l.fehlend.length > 0) {
      punkte.push({ text: `Nachtermin offen „${l.titel}“ (entschuldigt): ${sortNamen(l.fehlend).join(', ')}.`, dringlichkeit: stufe(2) })
    }
  }
  for (const k of kategorienOhneNote) {
    punkte.push({ text: `In „${k}“ gibt es noch keine Note.`, dringlichkeit: stufe(2) })
  }
  return punkte
}
