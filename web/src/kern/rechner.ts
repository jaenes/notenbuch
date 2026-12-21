import { EPSILON, dezimal, anzeige, type Rechenregeln } from './notenformat'

export interface KategorieDaten {
  id: string
  name: string
  /** Relatives Gewicht (z. B. 60 und 40, oder 2 und 1). */
  gewicht: number
}

/**
 * gewertet       – Note/Punkte liegen vor (ggf. aus dem Nachtermin)
 * fehlt          – entschuldigt gefehlt, Nachtermin offen (zählt nicht, erscheint unter „Anstehend“)
 * nichtGewertet  – NF: nicht feststellbar (entschuldigt, Nachtermin nicht möglich) – zählt nicht
 * unentschuldigt – NF6 bzw. NF00: zählt als schlechteste Note
 */
export type Eintragsstatus = 'gewertet' | 'fehlt' | 'nichtGewertet' | 'unentschuldigt'

/** Zählt dieser Status in den Schnitt? */
export const zaehlt = (s: Eintragsstatus) => s === 'gewertet' || s === 'unentschuldigt'

/** Kurzbezeichnung für Tabelle und Rechenweg */
export function statusKurz(s: Eintragsstatus, skala: Rechenregeln['skala']): string {
  if (s === 'fehlt') return 'entsch.'
  if (s === 'nichtGewertet') return 'NF'
  if (s === 'unentschuldigt') return skala === 'note1bis6' ? 'NF6' : 'NF00'
  return ''
}

/** Schlechteste Note der Skala (Wert für NF6/NF00) */
export const schlechtesteNote = (skala: Rechenregeln['skala']) => (skala === 'note1bis6' ? 6 : 0)

export interface EintragDaten {
  leistungTitel: string
  kategorieId: string
  /** Gewicht innerhalb der Kategorie (Standard 1). */
  gewicht: number
  status: Eintragsstatus
  /** Bereits in die Skala umgerechneter Wert. */
  berechneterWert?: number
  /** Händisch gesetzter Wert, ersetzt den berechneten. */
  ueberschreibung?: number
}

export interface Ueberschreibungen {
  kategorien: Record<string, number>
  zeugnisnote?: number
}

export interface KategorieErgebnis {
  id: string
  name: string
  gewicht: number
  /** Anteil am Endergebnis nach Umverteilung (0…1). */
  wirksamerAnteil?: number
  berechneterSchnitt?: number
  ueberschreibung?: number
  anzahlNoten: number
  schnitt?: number
}

export interface Ergebnis {
  kategorien: KategorieErgebnis[]
  berechneterSchnitt?: number
  berechneteZeugnisnote?: number
  ueberschriebeneZeugnisnote?: number
  zeugnisnote?: number
  rechenweg: string[]
  hinweise: string[]
}

const wirksam = (e: EintragDaten) => (e.status === 'unentschuldigt' ? e.berechneterWert : e.ueberschreibung ?? e.berechneterWert)

/** Rundet einen Schnitt auf eine ganze Zeugnisnote bzw. ganze Punkte. */
export function runden(schnitt: number, regeln: Rechenregeln): number {
  const ganz = Math.floor(schnitt)
  const rest = schnitt - ganz
  if (regeln.skala === 'note1bis6') {
    const e = rest + EPSILON >= regeln.rundungsgrenze ? ganz + 1 : ganz
    return Math.min(6, Math.max(1, e))
  }
  const e = rest + EPSILON >= 0.5 ? ganz + 1 : ganz
  return Math.min(15, Math.max(0, e))
}

/** Gewicht ohne überflüssige Nachkommastellen: 50 statt 50,00. */
const g = (w: number) => (Math.abs(w - Math.round(w)) < EPSILON ? String(Math.round(w)) : dezimal(w, 2))

export function berechne(
  kategorien: KategorieDaten[],
  eintraege: EintragDaten[],
  ue: Ueberschreibungen,
  regeln: Rechenregeln,
): Ergebnis {
  const fmt = (w: number) => dezimal(w)
  const weg: string[] = []
  const hinweise: string[] = []
  const ergebnisse: KategorieErgebnis[] = []

  for (const kat of kategorien) {
    const zaehlende = eintraege.filter(
      (e) => e.kategorieId === kat.id && zaehlt(e.status) && wirksam(e) != null && e.gewicht > 0,
    )
    let schnitt: number | undefined
    if (zaehlende.length > 0) {
      const summeG = zaehlende.reduce((s, e) => s + e.gewicht, 0)
      const summe = zaehlende.reduce((s, e) => s + wirksam(e)! * e.gewicht, 0)
      schnitt = summe / summeG
      const teile = zaehlende.map((e) => {
        const w = fmt(wirksam(e)!)
        const marke = e.status === 'unentschuldigt' ? ` (${statusKurz(e.status, regeln.skala)})` : e.ueberschreibung != null ? '*' : ''
        return e.gewicht === 1 ? `${w}${marke}` : `${w}${marke}×${g(e.gewicht)}`
      })
      weg.push(`${kat.name}: (${teile.join(' + ')}) ÷ ${g(summeG)} = ${fmt(schnitt)}`)
    } else {
      weg.push(`${kat.name}: noch keine Note`)
    }
    const u = ue.kategorien[kat.id]
    if (u != null) weg.push(`${kat.name}: von Hand gesetzt auf ${fmt(u)}`)
    ergebnisse.push({
      id: kat.id, name: kat.name, gewicht: kat.gewicht, berechneterSchnitt: schnitt,
      ueberschreibung: u, anzahlNoten: zaehlende.length, schnitt: u ?? schnitt,
    })
  }

  const mitSchnitt = ergebnisse.filter((k) => k.schnitt != null && k.gewicht > 0)
  const leere = ergebnisse.filter((k) => k.schnitt == null && k.gewicht > 0)
  for (const k of leere) hinweise.push(`„${k.name}“ hat noch keine Note.`)

  let gesamt: number | undefined
  if (mitSchnitt.length > 0 && (leere.length === 0 || regeln.leereKategorienUmverteilen)) {
    const summeG = mitSchnitt.reduce((s, k) => s + k.gewicht, 0)
    gesamt = mitSchnitt.reduce((s, k) => s + k.schnitt! * k.gewicht, 0) / summeG
    for (const k of mitSchnitt) k.wirksamerAnteil = k.gewicht / summeG
    const teile = mitSchnitt.map((k) => `${fmt(k.schnitt!)}×${g(k.gewicht)}`)
    weg.push(`Gesamt: (${teile.join(' + ')}) ÷ ${g(summeG)} = ${fmt(gesamt)}`)
    if (leere.length > 0) weg.push('Gewicht leerer Kategorien wurde auf die übrigen verteilt.')
  } else if (leere.length > 0 && mitSchnitt.length > 0) {
    weg.push('Gesamt: noch nicht berechenbar, weil Kategorien ohne Note sind (Umverteilung ist aus).')
  }

  let gerundet: number | undefined
  if (gesamt != null) {
    gerundet = runden(gesamt, regeln)
    weg.push(
      regeln.skala === 'note1bis6'
        ? `Gerundet (ab ,${Math.round(regeln.rundungsgrenze * 100)} schlechter): ${fmt(gesamt)} → ${gerundet}`
        : `Gerundet (ab ,5 auf): ${fmt(gesamt)} → ${gerundet} Punkte`,
    )
  }
  if (ue.zeugnisnote != null) weg.push(`Zeugnisnote von Hand gesetzt: ${anzeige(ue.zeugnisnote, regeln)}`)

  return {
    kategorien: ergebnisse,
    berechneterSchnitt: gesamt,
    berechneteZeugnisnote: gerundet,
    ueberschriebeneZeugnisnote: ue.zeugnisnote,
    zeugnisnote: ue.zeugnisnote ?? gerundet,
    rechenweg: weg,
    hinweise,
  }
}

/**
 * Jahresnote: gewichteter Schnitt aus 1. und 2. Halbjahr.
 * 1. HJ zählt mit seiner Zeugnisnote, falls von Hand gesetzt, sonst mit dem ungerundeten Schnitt.
 * Fehlt ein Halbjahr, zählt das andere allein. anteil1 = Anteil des 1. HJ in Prozent (Standard 50).
 */
export function jahresnote(hj1: Ergebnis, hj2: Ergebnis, anteil1: number, regeln: Rechenregeln, zeugnisUe?: number): Ergebnis {
  const fmt = (w: number) => dezimal(w, 2)
  const a1 = Math.min(100, Math.max(0, anteil1)) / 100
  const v1 = hj1.ueberschriebeneZeugnisnote ?? hj1.berechneterSchnitt
  const v2 = hj2.berechneterSchnitt
  const weg = [...hj2.rechenweg.filter((z) => !z.startsWith('Gerundet') && !z.startsWith('Zeugnisnote von Hand'))]
  weg.push('— Jahresnote —')
  let gesamt: number | undefined
  if (v1 != null && v2 != null) {
    gesamt = v1 * a1 + v2 * (1 - a1)
    weg.push(`Jahresnote: ${fmt(v1)} (1. HJ${hj1.ueberschriebeneZeugnisnote != null ? ', von Hand' : ''}) × ${Math.round(a1 * 100)} % + ${fmt(v2)} (2. HJ) × ${Math.round((1 - a1) * 100)} % = ${fmt(gesamt)}`)
  } else if (v1 != null) {
    gesamt = v1
    weg.push(`Jahresnote: im 2. HJ noch keine Noten – zählt nur das 1. HJ (${fmt(v1)})`)
  } else if (v2 != null) {
    gesamt = v2
    weg.push(`Jahresnote: im 1. HJ keine Noten – zählt nur das 2. HJ (${fmt(v2)})`)
  }
  let gerundet: number | undefined
  if (gesamt != null) {
    gerundet = runden(gesamt, regeln)
    weg.push(
      regeln.skala === 'note1bis6'
        ? `Gerundet (ab ,${Math.round(regeln.rundungsgrenze * 100)} schlechter): ${fmt(gesamt)} → ${gerundet}`
        : `Gerundet (ab ,5 auf): ${fmt(gesamt)} → ${gerundet} Punkte`,
    )
  }
  if (zeugnisUe != null) weg.push(`Zeugnisnote von Hand gesetzt: ${anzeige(zeugnisUe, regeln)}`)
  return {
    kategorien: hj2.kategorien,
    berechneterSchnitt: gesamt,
    berechneteZeugnisnote: gerundet,
    ueberschriebeneZeugnisnote: zeugnisUe,
    zeugnisnote: zeugnisUe ?? gerundet,
    rechenweg: weg,
    hinweise: hj2.hinweise,
  }
}
