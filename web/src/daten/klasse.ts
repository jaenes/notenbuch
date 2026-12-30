// Dieselben Menschen in mehreren Lerngruppen: weitere Fächer einer Klasse und gemischte Kurse.
// Jede Lerngruppe behält eigene Schüler-Datensätze (und damit eigene Noten); personId verbindet sie.

import type { Abfragen } from './abfragen'
import { neueId, type Datensatz, type Lerngruppe, type OrgaEintrag, type OrgaSpalte, type Schueler } from './modell'
import { normalisiert } from '../kern/importe'
import { leseGeburtsdatum } from '../kern/geburtstag'

export interface NeuerName { vorname: string; nachname: string; klasse?: string; geburtsdatum?: string }

/** „Vorname Nachname“ oder „Nachname, Vorname“ pro Zeile, dahinter wahlweise die Klasse in Klammern und „*01.02.2008“. */
export function namenLesen(text: string): NeuerName[] {
  return text.split(/\r?\n/).map((z) => z.trim()).filter(Boolean).map((ganz) => {
    const g = /^(.*\S)\s*\*\s*(\d[\d./-]*)$/.exec(ganz)
    const geburtsdatum = leseGeburtsdatum(g?.[2])
    const zeile = g ? g[1] : ganz
    const rest = geburtsdatum ? { geburtsdatum } : {}
    const m = /^(.*\S)\s*\(([^()]+)\)$/.exec(zeile)
    const z = m ? m[1] : zeile
    const klasse = m?.[2].trim() || undefined
    if (z.includes(',')) {
      const [nachname, vorname] = z.split(',', 2).map((x) => x.trim())
      return { vorname: vorname ?? '', nachname, klasse, ...rest }
    }
    const w = z.split(/\s+/)
    const nachname = w.pop() ?? ''
    return { vorname: w.join(' '), nachname, klasse, ...rest }
  })
}

/** Wer von den neuen Namen im Schuljahr schon bekannt ist (gleicher voller Name, eindeutig, Klasse passt). */
export function bekannte(namen: NeuerName[], q: Abfragen, schuljahrId: string, zielId?: string): (Schueler | undefined)[] {
  const alle = q.lerngruppen(schuljahrId).filter((lg) => lg.id !== zielId).flatMap((lg) => q.schueler(lg.id).map((s) => ({ s, lg })))
  const schonDa = new Set(zielId ? q.schueler(zielId).map((s) => q.person(s)) : [])
  return namen.map((n) => {
    const voll = normalisiert(`${n.vorname} ${n.nachname}`)
    if (!voll || !n.vorname || !n.nachname) return undefined
    const treffer = alle.filter(({ s }) => normalisiert(`${s.vorname} ${s.nachname}`) === voll)
    const personen = new Set(treffer.map(({ s }) => q.person(s)))
    if (personen.size !== 1) return undefined
    const person = [...personen][0]
    if (schonDa.has(person)) return undefined
    if (n.klasse && !treffer.some(({ s, lg }) => [s.klasse, lg.name].some((k) => k && normalisiert(k) === normalisiert(n.klasse!)))) return undefined
    return treffer[0].s
  })
}

export function schuelerAnlegen(namen: NeuerName[], q: Abfragen, lg: Pick<Lerngruppe, 'id' | 'schuljahrId' | 'name'>, verknuepfen: boolean): Schueler[] {
  const alt = verknuepfen ? bekannte(namen, q, lg.schuljahrId, lg.id) : []
  return namen.map((n, i) => {
    const s = alt[i]
    const herkunft = s && (s.klasse ?? q.get<Lerngruppe>(s.lerngruppeId)?.name)
    const klasse = n.klasse ?? herkunft
    return {
      typ: 'schueler', id: neueId(), geaendert: 0, lerngruppeId: lg.id, vorname: n.vorname, nachname: n.nachname, notiz: '',
      ...(klasse && normalisiert(klasse) !== normalisiert(lg.name) ? { klasse } : {}),
      ...(n.geburtsdatum ?? (s && q.geburtsdatum(s)) ? { geburtsdatum: n.geburtsdatum ?? q.geburtsdatum(s!) } : {}),
      ...(s ? { personId: q.person(s), externeId: s.externeId, foto: s.foto } : {}),
    }
  })
}

/** Alle Schüler einer Klasse in ein weiteres Fach übernehmen. */
export const schuelerKopieren = (q: Abfragen, von: Lerngruppe, zielId: string): Schueler[] =>
  q.klassenliste(von).map((s) => ({ ...s, id: neueId(), geaendert: 0, lerngruppeId: zielId, personId: q.person(s), notiz: '' }))

/** Name, Foto, Klasse und Geburtsdatum gelten überall, wo die Person sitzt. */
export const personAendern = (q: Abfragen, s: Schueler, a: Partial<Pick<Schueler, 'vorname' | 'nachname' | 'foto' | 'klasse' | 'geburtsdatum'>>): Datensatz[] =>
  [s, ...q.geschwister(s)].map((x) => ({ ...x, ...a }))

export const klasseAendern = (q: Abfragen, lg: Lerngruppe, a: Partial<Pick<Lerngruppe, 'name' | 'klassenlehrer'>>): Datensatz[] =>
  q.klasse(lg).map((x) => ({ ...x, ...a }))

// ---------- Orga-Spalten ----------

export const ORGA_VORSCHLAEGE = ['Kopiergeld eingesammelt', 'Einverständnis Fotos', 'Kontaktdaten aktuell', 'Elternbrief zurück', 'Bücher ausgegeben', 'Zeugnis unterschrieben',
  'Klassenfahrt bezahlt', 'Entschuldigung abgegeben', 'Belehrung unterschrieben', 'Schülerausweis']

/** Setzt den Haken für eine oder mehrere Personen; nur echte Änderungen werden geschrieben. */
export function orgaHaken(q: Abfragen, spalte: OrgaSpalte, personen: string[], erledigt: boolean): Datensatz[] {
  return personen.flatMap((personId): Datensatz[] => {
    const alt = q.orgaEintrag(spalte.id, personId)
    if (!!alt?.erledigt === erledigt) return []
    return [{ ...(alt ?? { typ: 'orgaeintrag', id: neueId(), geaendert: 0, spalteId: spalte.id, personId }), erledigt } as OrgaEintrag]
  })
}
