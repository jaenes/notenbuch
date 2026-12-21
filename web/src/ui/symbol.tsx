import { useState } from 'react'

export const SYMBOLE = [
  '📐', '➗', '📖', '✍️', '🇬🇧', '🇫🇷', '🇪🇸', '🏛️', '🌍', '🗺️', '🧪', '🧬',
  '⚛️', '🔭', '💻', '🎨', '🎵', '⚽️', '⛪️', '⚖️', '💶', '🌱', '🎭', '📊',
  '🧠', '🏫', '⭐️', '🚀', '🦉', '🍎', '📚', '🔬',
]

const VORSCHLAG: [RegExp, string][] = [
  [/mathe/i, '📐'], [/deutsch/i, '📖'], [/engl/i, '🇬🇧'], [/franz/i, '🇫🇷'], [/span/i, '🇪🇸'], [/latein|griech/i, '🏛️'],
  [/erdkunde|geo/i, '🌍'], [/gesch/i, '🏛️'], [/chem/i, '🧪'], [/bio/i, '🧬'], [/phys/i, '⚛️'], [/inform/i, '💻'],
  [/kunst/i, '🎨'], [/musik/i, '🎵'], [/sport/i, '⚽️'], [/relig|ethik/i, '⛪️'], [/politik|powi|sozial|gemeinschaft/i, '⚖️'],
  [/wirtschaft/i, '💶'], [/darstell|theater/i, '🎭'], [/nawi|natur/i, '🔬'],
]

/** Symbol passend zum Fach vorschlagen (oder leer). */
export function symbolVorschlag(fach: string): string | undefined {
  return VORSCHLAG.find(([re]) => re.test(fach))?.[1]
}

/** Auswahl eines Symbols; eigenes Emoji kann man auch eintippen. */
export function SymbolWahl({ wert, setze }: { wert?: string; setze: (s: string | undefined) => void }) {
  const [eigen, setEigen] = useState('')
  return (
    <div className="symbol-wahl">
      <div className="symbol-gitter">
        <button className={'sym' + (!wert ? ' gewaehlt' : '')} onClick={() => setze(undefined)} aria-label="Kein Symbol">–</button>
        {SYMBOLE.map((s) => (
          <button key={s} className={'sym' + (wert === s ? ' gewaehlt' : '')} onClick={() => setze(s)} aria-label={`Symbol ${s}`}>{s}</button>
        ))}
        {wert && !SYMBOLE.includes(wert) && <button className="sym gewaehlt">{wert}</button>}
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
