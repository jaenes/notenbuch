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
  const t = inhaltTeile(r)
  const namen = t.map((x) => x.name.trim().toLowerCase())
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

// ---------- Inhaltsraster: Statt einer Note je Teilnote die Stufen je Kriterium ----------
// Kriterien nach IQB „Hinweise zur Bewertung der inhaltlichen Leistung“ (08.11.2021), dort je Teilaufgabe und für Sprachmittlung.
// Stufentexte sind eigene Kurzfassungen. Dass die Kriterien einer Teilnote gleich viel zählen, ist eine Festlegung der App.

export const IQB_INHALT_URL = 'https://www.iqb.hu-berlin.de/media/documents/E_Hinweise_zur_Bewertung_der_inhaltlichen_Leistung.pdf'

export type InhaltArt = 'verstehen' | 'analyse' | 'stellung' | 'kreativ' | 'mediation'
type Krit = [id: string, titel: string, stufen: string[]]

const AUFGABE: Krit = ['aufgabe', 'Aufgabenerfüllung', ['Aufgabe vollständig und richtig gelöst', 'fast alle wichtigen Punkte genannt, fast alles richtig', 'mehrere wichtige Punkte genannt, überwiegend richtig', 'nur wenige wichtige Punkte genannt, teilweise richtig', 'kaum wichtige Punkte genannt, passt kaum zur Aufgabe', 'Aufgabe verfehlt oder fast nichts Brauchbares genannt']]
const AUFBAU: Krit = ['aufbau', 'Aufbau', ['klar gegliedert, ohne Wiederholungen, durchweg logisch', 'gegliedert, kaum Wiederholungen, meist logisch', 'Gliederung und Gedankengang insgesamt erkennbar', 'Gliederung in Ansätzen, mehrere Wiederholungen, Zusammenhang noch erkennbar', 'kaum gegliedert, viele Wiederholungen, schwer zu folgen', 'ohne Gliederung und Zusammenhang']]
const FOKUS: Krit = ['fokus', 'Blick für das Wesentliche', ['durchweg auf das Wesentliche beschränkt, sehr gut verallgemeinert', 'meist auf das Wesentliche beschränkt, gut verallgemeinert', 'insgesamt beim Wesentlichen, Einzelheiten stören kaum', 'Wesentliches nur in Ansätzen von Einzelheiten getrennt', 'Wesentliches kaum erkannt, bleibt an Einzelheiten hängen', 'Wesentliches nicht erkannt']]
const BELEGE: Krit = ['bezuege', 'Beispiele und Bezüge', ['Beispiele und Bezüge zu Material und Thema passen durchweg', 'Beispiele und Bezüge passen meistens', 'einige passende Beispiele und Bezüge', 'wenige Beispiele und Bezüge, manche passen nicht', 'sehr wenige Beispiele und Bezüge, die meisten passen nicht', 'keine oder falsche Beispiele und Bezüge']]
const ADRESSAT: Krit = ['adressat', 'Situation und Adressat', ['Textsorte, Situation und Adressat durchweg getroffen', 'Textsorte, Situation und Adressat meist getroffen', 'Textsorte, Situation und Adressat insgesamt getroffen', 'Textsorte, Situation und Adressat in Ansätzen beachtet', 'Textsorte, Situation und Adressat kaum beachtet', 'Textsorte, Situation und Adressat verfehlt']]

const INHALT: Record<InhaltArt, { en: string; fr: string; muster: RegExp; kriterien: Krit[] }> = {
  mediation: { en: 'Mediation', fr: 'Médiation', muster: /m[eé]diation|sprachmittlung/i, kriterien: [AUFGABE, FOKUS, ['adressat', 'Situation und Adressat', ['Situation und Adressat durchweg getroffen, nötige Erklärungen zur Kultur klar', 'Situation und Adressat meist getroffen, nötige Erklärungen meist klar', 'Situation und Adressat insgesamt getroffen, Erklärungen insgesamt verständlich', 'Situation und Adressat in Ansätzen beachtet, Erklärungen lückenhaft', 'Situation und Adressat kaum beachtet, Erklärungen fehlen oder sind unklar', 'Situation und Adressat verfehlt, Erklärungen fehlen oder sind falsch']], AUFBAU] },
  kreativ: { en: 'Creative writing', fr: 'Écriture créative', muster: /creative|cr[eé]ati|kreativ|gestalt|letter|lettre|speech|discours|diary|journal|story|article/i, kriterien: [AUFGABE, ['ideen', 'Ideen', ['Ideen überzeugen durchweg', 'Ideen überzeugen meistens', 'Ideen passen insgesamt', 'Ideen passen in Ansätzen', 'Ideen passen wenig', 'keine oder unpassende Ideen']], ADRESSAT, BELEGE, AUFBAU] },
  stellung: { en: 'Comment / Discussion', fr: 'Commentaire / Discussion', muster: /comment|discuss|discut|diskus|diskut|erörter|evaluat|assess|stellungnahme|opinion/i, kriterien: [AUFGABE, ['argumentation', 'Argumentation', ['durchweg schlüssig und genau, klare eigene Position', 'meist schlüssig und treffend, eigene Position begründet', 'insgesamt nachvollziehbar, eigene Position erkennbar', 'noch nachvollziehbar, Position teilweise unklar', 'wenig nachvollziehbar, Position lückenhaft oder unklar', 'keine Argumentation oder ohne Bezug zum Thema']], BELEGE, AUFBAU] },
  analyse: { en: 'Analysis', fr: 'Analyse', muster: /analy/i, kriterien: [AUFGABE, ['deutung', 'Deutung und Gestaltungsmittel', ['Deutung durchweg schlüssig, Wirkung der Gestaltungsmittel genau erklärt', 'Deutung meist schlüssig, Wirkung der Gestaltungsmittel erklärt', 'Deutung nachvollziehbar, Gestaltungsmittel insgesamt einbezogen', 'Deutung noch nachvollziehbar, Gestaltungsmittel in Ansätzen einbezogen', 'Deutung kaum nachvollziehbar, Gestaltungsmittel kaum erklärt', 'keine nachvollziehbare Deutung']], ['textbezug', 'Textbezug und Belege', ['durchweg genau am Text, Belege passen und stützen die Aussage', 'meist genau am Text, Belege passen meistens', 'insgesamt treffend am Text, Belege überwiegend passend', 'Textbezug in Ansätzen, Belege noch brauchbar', 'kaum Textbezug, Belege passen selten', 'Textbezug falsch oder fehlend, Belege unbrauchbar']], AUFBAU] },
  verstehen: { en: 'Comprehension / Summary', fr: 'Compréhension / Résumé', muster: /summar|comprehen|compr[eé]hen|r[eé]sum|outline|reading|zusammenfass/i, kriterien: [AUFGABE, FOKUS, AUFBAU] },
}
const istFranz = (fach: string) => /franz|fran[cç]ais/i.test(fach)

export const inhaltArten = (fach: string): [InhaltArt, string][] => (['verstehen', 'analyse', 'stellung', 'kreativ', 'mediation'] as const).map((x) => [x, INHALT[x][istFranz(fach) ? 'fr' : 'en']])

/** Passendes Raster zum Namen der Teilnote. Hörverstehen hat keins, dort zählen Punkte. */
export const artAusName = (name: string): InhaltArt | undefined =>
  /listen|hör|orale|viewing/i.test(name) ? undefined : (Object.keys(INHALT) as InhaltArt[]).find((x) => INHALT[x].muster.test(name))

const DISKUSSION = /discuss|discut|diskus|diskut|erörter/i

/** Kriterien einer Teilnote mit Raster; zusammen haben sie das Gewicht der Teilnote */
function teilKriterien(id: string, name: string, art: InhaltArt, gewicht: number): RasterKriterium[] {
  const ks = INHALT[art].kriterien
  return ks.map(([kid, titel, stufen]) => ({
    // Bei einer Discussion gehört das Abwägen zur Aufgabe (Ergänzung der App, steht so nicht beim IQB)
    id: `${id}-${kid}`, titel: `${name}: ${titel}${kid === 'aufgabe' && art === 'stellung' && DISKUSSION.test(name) ? ' (Pro und Contra abgewogen)' : ''}`,
    bereich: 'inhalt', gewicht: gewicht / ks.length, ebene: 'einzeln', stufen, teil: { id, name, art },
  }))
}

export interface InhaltTeil { id: string; name: string; gewicht: number; art?: InhaltArt; /** Stellen im Raster */ stellen: number[] }

/** Die Teilnoten des Inhalts, mit und ohne Raster */
export function inhaltTeile(r: RasterDef): InhaltTeil[] {
  const liste: InhaltTeil[] = []
  r.kriterien.forEach((x, i) => {
    if (!x.frei && !x.teil) return
    const id = x.teil?.id ?? x.id
    const da = liste.find((t) => t.id === id)
    if (da) { da.gewicht = Math.round((da.gewicht + x.gewicht) * 1e6) / 1e6; da.stellen.push(i) }
    else liste.push({ id, name: x.teil?.name ?? x.titel, gewicht: x.gewicht, art: x.teil?.art as InhaltArt | undefined, stellen: [i] })
  })
  return liste
}

/** Name, Gewicht oder Raster einer Teilnote ändern; art: undefined = Note direkt eintragen */
export function teilAendern(r: RasterDef, id: string, x: Partial<Pick<InhaltTeil, 'name' | 'gewicht' | 'art'>>): RasterDef {
  const alt = inhaltTeile(r).find((t) => t.id === id)
  if (!alt) return r
  const t = { ...alt, ...x }
  const neu = t.art ? teilKriterien(t.id, t.name, t.art, t.gewicht) : [{ ...neueTeilnote(t.name, t.gewicht), id: t.id }]
  return { ...r, kriterien: r.kriterien.flatMap((k, i) => (i === alt.stellen[0] ? neu : alt.stellen.includes(i) ? [] : [k])) }
}

// ---------- Quellenangaben ----------

export interface Quelle { /** Fußnotenzeichen */ zeichen: string; text: string; url: string; /** Bereiche, an denen das Zeichen steht */ bereiche: string[] }

const quelle = (was: string, url: string) => ({
  text: `Kriterien nach: Institut zur Qualitätsentwicklung im Bildungswesen (IQB), Gemeinsame Abituraufgabenpools der Länder, Aufgaben für die Fächer Englisch und Französisch, Hinweise zur Bewertung der ${was} Leistung, Stand 08.11.2021. Stufentexte gekürzt und umformuliert.`, url,
})

/** Quellen der Kriterien, die nach IQB gebaut sind, auch in angepassten Fassungen */
export function rasterQuellen(r: RasterDef): Quelle[] {
  const bereiche = (passt: (k: RasterKriterium) => boolean) => [...new Set(r.kriterien.filter(passt).map((k) => k.bereich))]
  const sprache = bereiche((k) => k.id.startsWith('iqb-')), inhalt = bereiche((k) => !!k.teil)
  return [
    ...(sprache.length ? [{ ...quelle('sprachlichen', IQB_URL), bereiche: sprache }] : []),
    ...(inhalt.length ? [{ ...quelle('inhaltlichen', IQB_INHALT_URL), bereiche: inhalt }] : []),
  ].map((q, i) => ({ ...q, zeichen: '¹²'[i] }))
}
