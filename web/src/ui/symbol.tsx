import { useState, type ReactNode } from 'react'

// Gespeichert wird weiterhin das Emoji (ältere Geräte und die Beispieldaten kennen es), gezeichnet wird eine eigene Grafik.

const F = (d: string) => <path className="sf" d={d} />
const L = (d: string) => <path d={d} />
const K = (cx: number, cy: number, r: number, f = false) => <circle className={f ? 'sf' : undefined} cx={cx} cy={cy} r={r} />
const punkt = (cx: number, cy: number, r = 1.2) => <circle className="sp" cx={cx} cy={cy} r={r} />
const sprache = (t: string) => <>
  {F('M5 4h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-6.5L8 20.5V17H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z')}
  <text className="st" x="12" y="13.6" textAnchor="middle" fontSize="8.6">{t}</text>
</>

const GRAFIK: Record<string, [name: string, bild: ReactNode]> = {
  '📐': ['Geodreieck', <>{F('M4 20V4.5L19.5 20z')}{L('M8 16v-3.4l3.4 3.4z')}{L('M4 9h1.6M4 13h1.6')}</>],
  '➗': ['Rechnen', <>{L('M5 12h14')}{punkt(12, 6.5, 1.8)}{punkt(12, 17.5, 1.8)}</>],
  '📖': ['Aufgeschlagenes Buch', <>{F('M12 6.5C10 5 7 4.5 3.5 5v13.5c3.5-.5 6.5 0 8.5 1.5 2-1.5 5-2 8.5-1.5V5C17 4.5 14 5 12 6.5z')}{L('M12 6.5V20')}</>],
  '✍️': ['Stift', <>{F('M4 20l1-4.5L16 4.5 19.5 8 8.5 19z')}{L('M13.5 7l3.5 3.5M13.5 20H20')}</>],
  '🇬🇧': ['Englisch', sprache('EN')],
  '🇫🇷': ['Französisch', sprache('FR')],
  '🇪🇸': ['Spanisch', sprache('ES')],
  '🏛️': ['Tempel', <>{F('M3.5 9.5L12 4l8.5 5.5z')}{L('M6 10v7M10 10v7M14 10v7M18 10v7M4.5 17h15M3.5 20h17')}</>],
  '🌍': ['Globus', <>{K(12, 12, 8.5, true)}{L('M3.5 12h17M12 3.5c3.6 3.4 3.6 13.6 0 17M12 3.5c-3.6 3.4-3.6 13.6 0 17')}</>],
  '🗺️': ['Landkarte', <>{F('M3.5 6.5l5.5-2 6 2 5.5-2v13l-5.5 2-6-2-5.5 2z')}{L('M9 4.5v13M15 6.5v13')}</>],
  '🧪': ['Erlenmeyerkolben', <>{F('M7 14.5h10l2.2 4a1.4 1.4 0 0 1-1.3 2H6.1a1.4 1.4 0 0 1-1.3-2z')}{L('M8.5 3.5h7M9.7 3.5v6L4.8 18.3a1.5 1.5 0 0 0 1.3 2.2h11.8a1.5 1.5 0 0 0 1.3-2.2L14.3 9.5v-6')}</>],
  '🧬': ['DNA', <>{L('M7 3.5c0 6.5 10 10.5 10 17M17 3.5c0 6.5-10 10.5-10 17M7.7 6.5h8.6M7.7 17.5h8.6M10 9.5h4M10 14.5h4')}</>],
  '⚛️': ['Atom', <>{[0, 60, 120].map((w) => <ellipse key={w} cx="12" cy="12" rx="9" ry="3.6" transform={`rotate(${w} 12 12)`} />)}{punkt(12, 12, 1.7)}</>],
  '🔭': ['Teleskop', <>{F('M3.5 13.5L15 7l2.3 4.2-11.5 6.3z')}{L('M15 7l3-1.7 2.7 4.8-3.4 1.1M11.2 14.8L8 21M12.5 14l3.7 7')}</>],
  '💻': ['Laptop', <>{F('M6.5 5h11A1.5 1.5 0 0 1 19 6.5V15H5V6.5A1.5 1.5 0 0 1 6.5 5z')}{L('M2.8 18.5h18.4M10.5 8.5L8.5 10l2 1.5M13.5 8.5l2 1.5-2 1.5')}</>],
  '🎨': ['Farbpalette', <>{F('M12 3.5a8.5 8.5 0 1 0 0 17c1.6 0 2-1 1.6-2.2-.5-1.5.4-2.8 2-2.8h2.2c1.6 0 2.7-1.2 2.7-3 0-5.2-3.8-9-8.5-9z')}{punkt(8, 9.5)}{punkt(12.3, 7.3)}{punkt(16.3, 9.7)}{punkt(7.4, 14)}</>],
  '🎵': ['Noten', <>{L('M9 17.5V6l10-2v11.5M9 9.5l10-2')}{K(6.5, 17.5, 2.5, true)}{K(16.5, 15.5, 2.5, true)}</>],
  '⚽️': ['Ball', <>{K(12, 12, 8.5)}{F('M12 8l3.7 2.7-1.4 4.3H9.7l-1.4-4.3z')}{L('M12 8V3.5M15.7 10.7L20 9.3M14.3 15l2.6 3.9M9.7 15l-2.6 3.9M8.3 10.7L4 9.3')}</>],
  '⛪️': ['Kirche', <>{F('M5.5 20.5V13L12 8l6.5 5v7.5z')}{L('M12 8V2.5M10 4.5h4M10 20.5v-3.5a2 2 0 0 1 4 0v3.5')}</>],
  '💭': ['Nachdenken', <>{F('M12 3.5c5 0 8.7 2.9 8.7 6.7S17 17 12 17c-1 0-2-.1-2.9-.3L5 19.5l.7-4C4.2 14.2 3.3 12.3 3.3 10.2 3.3 6.4 7 3.5 12 3.5z')}{L('M10 8.3a2 2 0 1 1 2.9 1.8c-.6.3-.9.7-.9 1.4')}{punkt(12, 13.8, 0.9)}</>],
  '⚖️': ['Waage', <>{L('M12 4v16M8 20h8M5 7h14')}{F('M5.5 7L3 13.5a2.7 2.7 0 0 0 5 0z')}{F('M18.5 7L16 13.5a2.7 2.7 0 0 0 5 0z')}</>],
  '💶': ['Euro', <>{K(12, 12, 8.5, true)}{L('M15.5 8.7a4.6 4.6 0 1 0 0 6.6M7 11h6M7 13.2h5')}</>],
  '🌱': ['Keimling', <>{L('M12 20.5V11')}{F('M12 14c0-4.5-3-6.5-7.5-6.5C4.5 12 7.5 14 12 14z')}{F('M12 11c0-4.5 3-7 7.5-7 0 4.5-3 7-7.5 7z')}</>],
  '🎭': ['Theatermaske', <>{F('M5 4.5c4.5 1.5 9.5 1.5 14 0v7c0 5-3.5 8-7 9-3.5-1-7-4-7-9z')}{L('M8 10h2.3M13.7 10H16M9 14.3c1.8 1.7 4.2 1.7 6 0')}</>],
  '📊': ['Diagramm', <>{F('M5.5 12.5h3v7h-3z')}{F('M10.5 8h3v11.5h-3z')}{F('M15.5 4h3v15.5h-3z')}{L('M3.5 20.5h17')}</>],
  '🧠': ['Gehirn', <>{F('M12 5.5a3 3 0 0 0-5.6.8A3.2 3.2 0 0 0 4.6 11.2a3.3 3.3 0 0 0 1.6 5A3 3 0 0 0 12 18z')}{F('M12 5.5a3 3 0 0 1 5.6.8 3.2 3.2 0 0 1 1.8 4.9 3.3 3.3 0 0 1-1.6 5A3 3 0 0 1 12 18z')}{L('M7.8 10.5c1.5 0 2.2.8 2.2 2M16.2 10.5c-1.5 0-2.2.8-2.2 2')}</>],
  '🏫': ['Schule', <>{F('M3.5 20.5V12.5H8l4-4 4 4h4.5v8z')}{L('M12 8.5V3.5h4V6h-4M10.3 20.5v-4h3.4v4M6.3 15.7v1.3M17.7 15.7v1.3')}</>],
  '⭐️': ['Stern', F('M12 3.6l2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z')],
  '🚀': ['Rakete', <>{F('M12 2.8c3.6 2.6 4.7 7.2 3.6 12.2H8.4C7.3 10 8.4 5.4 12 2.8z')}{K(12, 9, 1.6)}{L('M8.1 11.5L5 15v3.5L8.4 16M15.9 11.5L19 15v3.5L15.6 16M12 17.5V21')}</>],
  '🦉': ['Eule', <>{F('M5.5 4L8 6h8l2.5-2v10a6.5 6.5 0 0 1-13 0z')}{K(9.3, 10.3, 1.9)}{K(14.7, 10.3, 1.9)}{L('M11.3 13.3l.7 1.2.7-1.2M10 17.5h4')}</>],
  '🍎': ['Apfel', <>{F('M12 8c-2-1.5-7.5-1.5-7.5 4.5 0 4.5 3 8 5 8 1 0 1.5-.5 2.5-.5s1.5.5 2.5.5c2 0 5-3.5 5-8C19.5 6.5 14 6.5 12 8z')}{L('M12 8c0-2.5 1-4 3-4.5')}</>],
  '📚': ['Bücher', <>{F('M4 5h4v15H4z')}{L('M8 8h4v12H8z')}{F('M13.3 7.2l3.7-1 3.5 12.8-3.7 1z')}{L('M4 8.5h4M8 11.5h4')}</>],
  '🔬': ['Mikroskop', <>{F('M8.5 4.5h4v8h-4z')}{L('M10.5 4.5V2.8M12.5 7a6.2 6.2 0 0 1 2.5 11.5M7 15.5h7M4.5 20.5h15')}</>],
}

/** Bilder für die Werkzeuge in der Seitenleiste */
const WERKZEUG = {
  tabelle: <>{F('M4 5h16v4.5H4z')}{L('M5 4.5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-13a1 1 0 0 1 1-1zM4 9.5h16M4 14.5h16M10 9.5v10')}</>,
  personen: <>{K(9, 8.5, 3.3, true)}{L('M3 19.5c0-3.5 2.6-5.7 6-5.7s6 2.2 6 5.7M15.5 5.6a3.2 3.2 0 0 1 0 5.8M17.3 14.3c2.3.7 3.7 2.6 3.7 5.2')}</>,
  person: <>{K(10, 8.5, 3.5, true)}{L('M3.5 20c0-3.7 2.8-6 6.5-6 1.5 0 2.9.4 4 1.1M18 14.5v6M15 17.5h6')}</>,
  glocke: <>{F('M12 4a5.5 5.5 0 0 0-5.5 5.5c0 4-1.5 5.5-2 7h15c-.5-1.5-2-3-2-7A5.5 5.5 0 0 0 12 4z')}{L('M10 19.5a2.2 2.2 0 0 0 4 0M12 4V2.5')}</>,
  haken: <>{F('M6 4h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z')}{L('M8 12.3l2.8 2.8L16 9.5')}</>,
  zahnrad: <>{F('M10.4 3h3.2l.5 2.5 1.7.7 2.1-1.4 2.3 2.3-1.4 2.1.7 1.7 2.5.5v3.2l-2.5.5-.7 1.7 1.4 2.1-2.3 2.3-2.1-1.4-1.7.7-.5 2.5h-3.2l-.5-2.5-1.7-.7-2.1 1.4-2.3-2.3 1.4-2.1-.7-1.7L2 14.6v-3.2l2.5-.5.7-1.7-1.4-2.1 2.3-2.3 2.1 1.4 1.7-.7z')}{K(12, 13, 2.8)}</>,
  stift: <>{F('M4 20l1-4.5L16 4.5 19.5 8 8.5 19z')}{L('M13.5 7l3.5 3.5')}</>,
  ziel: <>{K(12, 12, 8.5)}{K(12, 12, 4.5, true)}{punkt(12, 12, 1.3)}</>,
  buecher: <>{F('M4 5h4v15H4z')}{L('M8 8h4v12H8z')}{F('M13.3 7.2l3.7-1 3.5 12.8-3.7 1z')}</>,
  kalender: <>{F('M4 6.5h16V10H4z')}{L('M5.5 5h13A1.5 1.5 0 0 1 20 6.5v12a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 18.5v-12A1.5 1.5 0 0 1 5.5 5zM8 3v4M16 3v4M4 10h16')}{punkt(8.5, 14.5)}{punkt(12, 14.5)}</>,
  funken: <>{F('M11 4l1.9 5.1L18 11l-5.1 1.9L11 18l-1.9-5.1L4 11l5.1-1.9z')}{L('M18.5 3v4M16.5 5h4M19 16v4M17 18h4')}</>,
  lineal: <>{F('M3.5 16.5l13-13 4 4-13 13z')}{L('M7 13l2 2M10 10l1.3 1.3M13 7l2 2')}</>,
  puzzle: F('M4.5 8h4a2.2 2.2 0 1 1 4 0h4v4a2.2 2.2 0 1 1 0 4v4h-12z'),
  laden: <>{F('M7.5 2.8h9A1.5 1.5 0 0 1 18 4.3v15.4a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 6 19.7V4.3a1.5 1.5 0 0 1 1.5-1.5z')}{L('M12 7.5v6.5M9.3 11.5L12 14.2l2.7-2.7M10.5 18h3')}</>,
}

/** Ohne gewähltes Symbol steht der Anfangsbuchstabe auf der Kachel. */
export const ersatzSymbol = (lg: { fach: string; name: string }) => ([...(lg.fach || lg.name).trim()][0] ?? '?').toUpperCase()

const ohneVariante = (s: string) => s.replace(/\uFE0F/g, '')
const NACH_ZEICHEN = new Map(Object.entries(GRAFIK).map(([k, v]) => [ohneVariante(k), v]))
export const grafikFuer = (s: string | undefined) => (s ? NACH_ZEICHEN.get(ohneVariante(s)) : undefined)

export const SYMBOLE = Object.keys(GRAFIK)

const Svg = ({ children }: { children: ReactNode }) => <svg viewBox="0 0 24 24" className="sym-svg" aria-hidden>{children}</svg>

export const WerkzeugBild = ({ art }: { art: keyof typeof WERKZEUG }) => <span className="sl-symbol sl-werkzeug"><Svg>{WERKZEUG[art]}</Svg></span>

/** Fachsymbol als farbige Kachel; eigene Emojis und Kürzel erscheinen als Text darauf. */
export function SymbolBild({ symbol, farbe, groesse = 28 }: { symbol: string; farbe?: string; groesse?: number }) {
  const g = grafikFuer(symbol)
  return (
    <span className={'sym-kachel' + (g ? '' : ' eigen')} aria-hidden style={{ width: groesse, height: groesse, borderRadius: groesse * 0.29, fontSize: groesse * ([...symbol].length > 2 ? 0.36 : 0.52), ['--kachel' as string]: farbe }}>
      {g ? <Svg>{g[1]}</Svg> : symbol}
    </span>
  )
}

const VORSCHLAG: [RegExp, string][] = [
  [/mathe/i, '📐'], [/deutsch/i, '📖'], [/engl/i, '🇬🇧'], [/franz/i, '🇫🇷'], [/span/i, '🇪🇸'], [/latein|griech/i, '🏛️'],
  [/erdkunde|geo/i, '🌍'], [/gesch/i, '🏛️'], [/chem/i, '🧪'], [/bio/i, '🧬'], [/phys/i, '⚛️'], [/inform/i, '💻'],
  [/kunst/i, '🎨'], [/musik/i, '🎵'], [/sport/i, '⚽️'], [/ethik|philo/i, '💭'], [/relig/i, '⛪️'], [/politik|powi|sozial|gemeinschaft/i, '⚖️'],
  [/wirtschaft|bwl|vwl/i, '💶'], [/darstell|theater/i, '🎭'], [/nawi|natur/i, '🔬'],
]

/** Symbol passend zum Fach vorschlagen (oder leer). */
export function symbolVorschlag(fach: string): string | undefined {
  return VORSCHLAG.find(([re]) => re.test(fach))?.[1]
}

/** Auswahl eines Symbols; eigenes Emoji kann man auch eintippen. */
export function SymbolWahl({ wert, setze, farbe }: { wert?: string; setze: (s: string | undefined) => void; farbe?: string }) {
  const [eigen, setEigen] = useState('')
  const an = (s: string) => !!wert && ohneVariante(wert) === ohneVariante(s)
  return (
    <div className="symbol-wahl">
      <div className="symbol-gitter">
        <button className={'sym' + (!wert ? ' gewaehlt' : '')} onClick={() => setze(undefined)} aria-label="Kein Symbol">–</button>
        {SYMBOLE.map((s) => (
          <button key={s} className={'sym' + (an(s) ? ' gewaehlt' : '')} onClick={() => setze(s)} aria-label={`Symbol ${GRAFIK[s][0]}`} title={GRAFIK[s][0]}><SymbolBild symbol={s} farbe={farbe} groesse={34} /></button>
        ))}
        {wert && !grafikFuer(wert) && <button className="sym gewaehlt"><SymbolBild symbol={wert} farbe={farbe} groesse={34} /></button>}
      </div>
      <div className="symbol-eigen">
        <input className="links" value={eigen} placeholder="Eigenes Emoji oder Kürzel (max. 3 Zeichen)" maxLength={8}
          onChange={(e) => setEigen(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && eigen.trim()) { setze([...eigen.trim()].slice(0, 3).join('')); setEigen('') } }} />
        <button className="knopf" disabled={!eigen.trim()} onClick={() => { setze([...eigen.trim()].slice(0, 3).join('')); setEigen('') }}>Übernehmen</button>
      </div>
    </div>
  )
}
