// Kursarbeit in Englisch und Französisch: Sprache nach dem IQB-Raster plus frei benannte Teilnoten für den Inhalt.
// RLP (Rundschreiben zur Abiturprüfungsordnung 2026/27, Englisch und Französisch 5.2): Sprache 60 %, Inhalt 40 %, ungerundete
// Teilnoten; 0 Punkte in Sprache oder Inhalt schließen mehr als 3 Punkte aus.
// Kriterien und Gleichgewichtung der drei Kategorien nach IQB; die Stufentexte sind eigene Kurzfassungen, das Original ist verlinkt.

import { anteile, type RasterDef, type RasterKriterium, type RasterWahl } from './raster'

export const IQB_URL = 'https://www.iqb.hu-berlin.de/media/documents/E_Hinweise_zur_Bewertung_der_sprachlichen_Leistung.pdf'
export const IQB_NAME = 'IQB-Sprachraster Englisch/Französisch'

const k = (id: string, titel: string, stufen: string[]): RasterKriterium => ({ id, titel, bereich: 'sprache', gewicht: 1, ebene: 'einzeln', stufen })

export const IQB_SPRACHE: RasterDef = {
  name: IQB_NAME,
  bereiche: [{ id: 'sprache', name: 'Sprache', prozent: 100 }],
  kriterien: [
    k('iqb-lexik-b', 'Lexik: Bandbreite', ['Wortschatz sehr treffend und vielfältig, idiomatisch', 'Wortschatz meist treffend und vielfältig, stellenweise idiomatisch', 'Wortschatz insgesamt treffend, mit einiger Abwechslung', 'Wortschatz begrenzt, reicht für die Aufgabe noch aus', 'Wortschatz sehr begrenzt', 'Wortschatz reicht für die Aufgabe nicht aus']),
    k('iqb-lexik-k', 'Lexik: Korrektheit', ['Wörter fast fehlerfrei verwendet, alles klar verständlich', 'wenige Wortfehler, sie stören das Verstehen nicht', 'einige Wortfehler, das Verstehen leidet kaum', 'mehrere Wortfehler, manche Stellen sind schwer verständlich', 'viele Wortfehler, der Text ist nur mühsam verständlich', 'durchgehend Wortfehler, der Text ist unverständlich']),
    k('iqb-grammatik-b', 'Grammatik: Bandbreite', ['Satzbau sehr vielfältig, Strukturen immer passend gewählt', 'Satzbau meist vielfältig, Strukturen meist passend', 'Satzbau mit einiger Abwechslung, Strukturen insgesamt passend', 'Satzbau eintönig, Strukturen reichen noch aus', 'Satzbau und Strukturen passen nur selten', 'Satzbau und Strukturen reichen nicht aus']),
    k('iqb-grammatik-k', 'Grammatik: Korrektheit', ['Grammatik fast fehlerfrei, alles klar verständlich', 'wenige Grammatikfehler, sie stören das Verstehen nicht', 'einige Grammatikfehler, das Verstehen leidet kaum', 'mehrere Grammatikfehler, manche Stellen sind schwer verständlich', 'viele Grammatikfehler, der Text ist nur mühsam verständlich', 'durchgehend Grammatikfehler, der Text ist unverständlich']),
    k('iqb-text-a', 'Textgestaltung: Textaufbau', ['klar auf das Ziel hin aufgebaut, Verknüpfungen durchweg sinnvoll', 'meist klar aufgebaut, Verknüpfungen sinnvoll', 'Aufbau insgesamt erkennbar, Verknüpfungen überwiegend sinnvoll', 'Aufbau nur in Ansätzen, Verknüpfungen helfen wenig', 'Aufbau kaum erkennbar, kaum Verknüpfungen', 'weder Aufbau noch Verknüpfungen']),
    k('iqb-text-s', 'Textgestaltung: Angemessenheit', ['Textsorte, Situation und Adressat sehr gut getroffen, sehr eigenständig formuliert', 'Textsorte, Situation und Adressat meist getroffen, meist eigenständig formuliert', 'Textsorte, Situation und Adressat insgesamt getroffen, insgesamt eigenständig formuliert', 'Textsorte, Situation und Adressat nur in Ansätzen getroffen, in Ansätzen eigenständig', 'Textsorte, Situation und Adressat kaum getroffen, wenig eigenständig', 'Textsorte, Situation und Adressat verfehlt, nichts eigenständig formuliert']),
  ],
}

/** Übliche Aufteilungen des Inhaltsteils */
export const inhaltVorschlaege = (fach: string): string[][] => (/franz|fran[cç]ais/i.test(fach)
  ? [['Résumé', 'Analyse', 'Commentaire'], ['Compréhension orale', 'Analyse', 'Commentaire']]
  : [['Summary', 'Analysis', 'Comment'], ['Listening', 'Analysis', 'Comment']])

let zaehler = 0
export const neueTeilnote = (titel = '', gewicht = 1): RasterKriterium =>
  ({ id: `t${Date.now().toString(36)}${zaehler++}`, titel, bereich: 'inhalt', gewicht, ebene: 'einzeln', frei: true, stufen: ['', '', '', '', '', ''] })

/** Sprache 60 % (IQB oder die eigene angepasste Fassung davon), Inhalt 40 % mit drei Teilnoten */
export function kursarbeitRaster(fach: string, sprache: RasterDef = IQB_SPRACHE): RasterDef {
  const a = anteile(sprache)
  return {
    name: 'Sprache (IQB) und Inhalt',
    sperrklausel: true,
    bereiche: [{ id: 'sprache', name: 'Sprache', prozent: 60 }, { id: 'inhalt', name: 'Inhalt', prozent: 40 }],
    kriterien: [
      ...sprache.kriterien.map((x, i) => ({ ...x, bereich: 'sprache', gewicht: sprache.bereiche.length > 1 ? a[i] : x.gewicht })),
      ...inhaltVorschlaege(fach)[0].map((t) => neueTeilnote(t)),
    ],
  }
}

/** Der Inhaltsteil hat mindestens eine zählende Teilnote, alle haben verschiedene Namen */
export function teilnotenFehler(r: RasterDef): string | undefined {
  const t = r.kriterien.filter((x) => x.frei)
  const namen = t.map((x) => x.titel.trim().toLowerCase())
  if (namen.some((n) => !n)) return 'Bitte jede Teilnote benennen.'
  if (new Set(namen).size < namen.length) return 'Zwei Teilnoten heißen gleich.'
  if (!t.some((x) => x.gewicht > 0) && (r.bereiche.find((b) => b.id === 'inhalt')?.prozent ?? 0) > 0) return 'Mindestens eine Teilnote muss zählen.'
  return undefined
}

/** IQB: Zu geringe Bandbreite lässt sich nicht durch Korrektheit ausgleichen. Das Dokument nennt keine Formel, deshalb nur ein Hinweis. */
export function bandbreiteHinweise(r: RasterDef, wahl: RasterWahl): string[] {
  const w = (id: string) => wahl[r.kriterien.findIndex((x) => x.id === id)]
  return (['lexik', 'grammatik'] as const).flatMap((x) => {
    const b = w(`iqb-${x}-b`), c = w(`iqb-${x}-k`)
    return b != null && c != null && b >= 4 && c < b ? [`${x === 'lexik' ? 'Lexik' : 'Grammatik'}: Nach IQB gleicht gute Korrektheit eine zu geringe Bandbreite nicht aus. Bitte die Stufe bei Korrektheit prüfen.`] : []
  })
}
