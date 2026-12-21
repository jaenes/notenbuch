// Schultage zählen: Mo–Fr, ohne Ferien und ohne gesetzliche Feiertage des Bundeslands.

export interface Ferien {
  name: string
  von: string // YYYY-MM-DD, erster freier Tag
  bis: string // YYYY-MM-DD, letzter freier Tag
}

export const BUNDESLAENDER: Record<string, string> = {
  BW: 'Baden-Württemberg', BY: 'Bayern', BE: 'Berlin', BB: 'Brandenburg', HB: 'Bremen', HH: 'Hamburg',
  HE: 'Hessen', MV: 'Mecklenburg-Vorpommern', NI: 'Niedersachsen', NW: 'Nordrhein-Westfalen',
  RP: 'Rheinland-Pfalz', SL: 'Saarland', SN: 'Sachsen', ST: 'Sachsen-Anhalt', SH: 'Schleswig-Holstein', TH: 'Thüringen',
}

const p2 = (n: number) => String(n).padStart(2, '0')
const iso = (d: Date) => `${d.getUTCFullYear()}-${p2(d.getUTCMonth() + 1)}-${p2(d.getUTCDate())}`
const utc = (s: string) => {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d))
}
const plus = (d: Date, n: number) => new Date(d.getTime() + n * 86400000)

/** Ostersonntag (gregorianisch, Anonymer Algorithmus). */
export function ostersonntag(jahr: number): string {
  const a = jahr % 19, b = Math.floor(jahr / 100), c = jahr % 100
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25)
  const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7
  const m = Math.floor((a + 11 * h + 22 * l) / 451)
  const monat = Math.floor((h + l - 7 * m + 114) / 31), tag = ((h + l - 7 * m + 114) % 31) + 1
  return `${jahr}-${p2(monat)}-${p2(tag)}`
}

/** Gesetzliche Feiertage (landesweit) eines Jahres als Map Datum → Name. */
export function feiertage(jahr: number, land: string): Map<string, string> {
  const f = new Map<string, string>()
  const fest = (md: string, name: string) => f.set(`${jahr}-${md}`, name)
  const ostern = utc(ostersonntag(jahr))
  const rel = (n: number, name: string) => f.set(iso(plus(ostern, n)), name)
  const in_ = (...l: string[]) => l.includes(land)

  fest('01-01', 'Neujahr')
  rel(-2, 'Karfreitag')
  rel(1, 'Ostermontag')
  fest('05-01', 'Tag der Arbeit')
  rel(39, 'Christi Himmelfahrt')
  rel(50, 'Pfingstmontag')
  fest('10-03', 'Tag der Deutschen Einheit')
  fest('12-25', '1. Weihnachtstag')
  fest('12-26', '2. Weihnachtstag')
  if (in_('BW', 'BY', 'ST')) fest('01-06', 'Heilige Drei Könige')
  if (in_('BE') || (in_('MV') && jahr >= 2023)) fest('03-08', 'Frauentag')
  if (in_('BW', 'BY', 'HE', 'NW', 'RP', 'SL')) rel(60, 'Fronleichnam')
  if (in_('SL', 'BY')) fest('08-15', 'Mariä Himmelfahrt')
  if (in_('TH') && jahr >= 2019) fest('09-20', 'Weltkindertag')
  if (in_('BB', 'MV', 'SN', 'ST', 'TH') || (in_('HB', 'HH', 'NI', 'SH') && jahr >= 2018)) fest('10-31', 'Reformationstag')
  if (in_('BW', 'BY', 'NW', 'RP', 'SL')) fest('11-01', 'Allerheiligen')
  if (in_('SN')) {
    // Mittwoch vor dem 23. November
    const d = utc(`${jahr}-11-23`)
    const zurueck = ((d.getUTCDay() - 3 + 7) % 7) || 7
    f.set(iso(plus(d, -zurueck)), 'Buß- und Bettag')
  }
  return f
}

export type Tagesart = { schultag: true } | { schultag: false; grund: string }

export class Schulkalender {
  private feiertagCache = new Map<number, Map<string, string>>()
  constructor(private land: string, private ferien: Ferien[]) {}

  art(tag: string): Tagesart {
    const wt = utc(tag).getUTCDay()
    if (wt === 0 || wt === 6) return { schultag: false, grund: 'Wochenende' }
    const jahr = Number(tag.slice(0, 4))
    let ft = this.feiertagCache.get(jahr)
    if (!ft) { ft = feiertage(jahr, this.land); this.feiertagCache.set(jahr, ft) }
    const name = ft.get(tag)
    if (name) return { schultag: false, grund: name }
    const f = this.ferien.find((x) => x.von <= tag && tag <= x.bis)
    if (f) return { schultag: false, grund: f.name }
    return { schultag: true }
  }

  /** Schultage von `heute` bis einschließlich `ziel` (heute zählt mit). 0, wenn `ziel` vorbei ist. */
  schultageBis(heute: string, ziel: string): number {
    if (ziel < heute) return 0
    let n = 0
    for (let d = utc(heute), ende = utc(ziel); d <= ende; d = plus(d, 1)) if (this.art(iso(d)).schultag) n++
    return n
  }

  /** Ferien, die zwischen heute und ziel liegen oder gerade laufen. */
  ferienBis(heute: string, ziel: string): Ferien[] {
    return this.ferien.filter((f) => f.bis >= heute && f.von <= ziel).sort((a, b) => a.von.localeCompare(b.von))
  }
}

// ---------- Ferien aus dem Internet (OpenHolidays API, ohne persönliche Daten) ----------

interface OHEintrag { startDate: string; endDate: string; name: { language: string; text: string }[] }

export function ferienAusOpenHolidays(daten: OHEintrag[]): Ferien[] {
  return daten
    .map((e) => ({ name: e.name.find((n) => n.language === 'DE')?.text ?? e.name[0]?.text ?? 'Ferien', von: e.startDate, bis: e.endDate }))
    .sort((a, b) => a.von.localeCompare(b.von))
}

export async function ferienLaden(land: string, von: string, bis: string): Promise<Ferien[]> {
  const url = `https://openholidaysapi.org/SchoolHolidays?countryIsoCode=DE&subdivisionCode=DE-${land}&languageIsoCode=DE&validFrom=${von}&validTo=${bis}`
  const r = await fetch(url, { headers: { accept: 'application/json' } })
  if (!r.ok) throw new Error(`Ferien konnten nicht geladen werden (${r.status}).`)
  return ferienAusOpenHolidays(await r.json())
}
