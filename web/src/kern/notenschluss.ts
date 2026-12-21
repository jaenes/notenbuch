// „Was steht noch an?“ bis zum Notenschluss.

export interface LeistungInfo {
  titel: string
  datum?: string // YYYY-MM-DD
  geplant: boolean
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

export function uebersicht(
  notenschluss: string | undefined,
  heute: string,
  leistungen: LeistungInfo[],
  namen: Record<string, string>,
  kategorienOhneNote: string[] = [],
): Punkt[] {
  const punkte: Punkt[] = []
  let tage: number | undefined
  if (notenschluss) {
    const t = tageBis(notenschluss, heute)
    tage = t
    const d: Dringlichkeit = t < 0 ? 3 : t <= 7 ? 2 : t <= 21 ? 1 : 0
    const text = t < 0 ? `Notenschluss war vor ${-t} Tagen.` : t === 0 ? 'Heute ist Notenschluss.' : `Noch ${t} Tage bis Notenschluss.`
    punkte.push({ text, dringlichkeit: d })
  } else {
    punkte.push({ text: 'Kein Notenschluss eingetragen.', dringlichkeit: 0 })
  }
  const t = tage ?? 99
  const sortNamen = (ids: string[]) => ids.map((i) => namen[i]).filter(Boolean).sort((a, b) => a.localeCompare(b, 'de'))

  for (const l of leistungen) {
    if (l.geplant) {
      if (l.datum && notenschluss && l.datum > notenschluss) {
        punkte.push({ text: `„${l.titel}“ ist nach dem Notenschluss geplant.`, dringlichkeit: 2 })
      } else if (l.datum) {
        punkte.push({ text: `Geplant: „${l.titel}“ am ${kurzDatum(l.datum)}`, dringlichkeit: t <= 7 ? 2 : 1 })
      } else {
        punkte.push({ text: `Geplant ohne Datum: „${l.titel}“.`, dringlichkeit: 1 })
      }
      continue
    }
    if (l.ohneEintrag.length > 0) {
      const n = sortNamen(l.ohneEintrag)
      punkte.push({ text: `„${l.titel}“: ${n.length} ohne Eintrag (${n.join(', ')}).`, dringlichkeit: t <= 7 ? 2 : 1 })
    }
    if (l.fehlend.length > 0) {
      punkte.push({ text: `Nachschreiben „${l.titel}“: ${sortNamen(l.fehlend).join(', ')}.`, dringlichkeit: t <= 14 ? 2 : 1 })
    }
  }
  for (const k of kategorienOhneNote) {
    punkte.push({ text: `In „${k}“ gibt es noch keine Note.`, dringlichkeit: t <= 14 ? 2 : 1 })
  }
  return punkte
}
