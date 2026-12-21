import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { anzeige, dezimal, guete, leseZahl, parseNote, schnellwerte, zahlText, type Notenskala, type Rechenregeln } from '../kern/notenformat'
import type { Schueler } from '../daten/modell'

// ---------- Blätter (Dialoge) als Stapel ----------

interface BlattCtx { oeffnen: (inhalt: ReactNode) => void; schliessen: () => void }
const Ctx = createContext<BlattCtx>({ oeffnen: () => {}, schliessen: () => {} })
export const useBlatt = () => useContext(Ctx)

export function BlattStapel({ children }: { children: ReactNode }) {
  const [stapel, setStapel] = useState<{ key: number; inhalt: ReactNode }[]>([])
  const zaehler = useRef(0)
  const ctx: BlattCtx = {
    oeffnen: (inhalt) => setStapel((s) => [...s, { key: ++zaehler.current, inhalt }]),
    schliessen: () => setStapel((s) => s.slice(0, -1)),
  }
  useEffect(() => {
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)) ctx.schliessen()
    }
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  })
  return (
    <Ctx.Provider value={ctx}>
      {children}
      {stapel.map((b) => (
        <div key={b.key} className="schleier" onMouseDown={(e) => e.target === e.currentTarget && ctx.schliessen()}>
          <Ctx.Provider value={ctx}>{b.inhalt}</Ctx.Provider>
        </div>
      ))}
    </Ctx.Provider>
  )
}

export function Blatt({ titel, links, rechts, children, breit }: { titel: ReactNode; links?: ReactNode; rechts?: ReactNode; children: ReactNode; breit?: boolean }) {
  const { schliessen } = useBlatt()
  return (
    <div className={'blatt' + (breit ? ' breit' : '')} role="dialog" aria-modal="true">
      <div className="blatt-kopf">
        <div style={{ minWidth: 80 }}>{links ?? <button className="knopf flach" onClick={schliessen}>Schließen</button>}</div>
        <div className="titel">{titel}</div>
        <div style={{ minWidth: 80, textAlign: 'right' }}>{rechts}</div>
      </div>
      <div className="blatt-inhalt">{children}</div>
    </div>
  )
}

// ---------- Formular-Bausteine ----------

export function Gruppe({ titel, unter, rechts, children }: { titel?: ReactNode; unter?: ReactNode; rechts?: ReactNode; children: ReactNode }) {
  return (
    <div className="gruppe">
      {(titel || rechts) && <div className="ueber"><span>{titel}</span><span>{rechts}</span></div>}
      <div className="karte">{children}</div>
      {unter && <div className="unter">{unter}</div>}
    </div>
  )
}

export function Zeile({ label, children, onClick }: { label?: ReactNode; children?: ReactNode; onClick?: () => void }) {
  return (
    <div className={'zeile' + (onClick ? ' klickbar' : '')} onClick={onClick}>
      {label != null && <div className="label">{label}</div>}
      {children}
    </div>
  )
}

export function Schalter({ label, wert, setze }: { label: ReactNode; wert: boolean; setze: (b: boolean) => void }) {
  return (
    <Zeile label={label}>
      <input type="checkbox" className="schalter" checked={wert} onChange={(e) => setze(e.target.checked)} />
    </Zeile>
  )
}

export function Segment<T extends string | number>({ werte, wert, setze, breit }: {
  werte: [T, ReactNode][]; wert: T; setze: (t: T) => void; breit?: boolean
}) {
  return (
    <div className={'segment' + (breit ? ' breit' : '')} role="tablist">
      {werte.map(([w, l]) => (
        <button key={String(w)} className={w === wert ? 'an' : ''} onClick={() => setze(w)} role="tab" aria-selected={w === wert}>{l}</button>
      ))}
    </div>
  )
}

/** Markiert beim Antippen den alten Inhalt – dann wird er beim Tippen direkt ersetzt. */
const markieren = (e: React.FocusEvent<HTMLInputElement>) => {
  const el = e.currentTarget
  setTimeout(() => el.select(), 0)
}

/** Dezimalzahl-Feld (Punkte, Gewichte). */
export function ZahlFeld({ wert, setze, platzhalter, className = 'zahl', autoFocus }: {
  wert: number | undefined; setze: (n: number | undefined) => void; platzhalter?: string; className?: string; autoFocus?: boolean
}) {
  const [text, setText] = useState(zahlText(wert))
  const [fokus, setFokus] = useState(false)
  useEffect(() => { if (!fokus) setText(zahlText(wert)) }, [wert, fokus])
  const ungueltig = text.trim() !== '' && leseZahl(text) == null
  return (
    <input className={className + (ungueltig ? ' ungueltig' : '')} inputMode="decimal" value={text} placeholder={platzhalter} autoFocus={autoFocus}
      onFocus={(e) => { setFokus(true); markieren(e) }} onBlur={() => setFokus(false)}
      onChange={(e) => {
        setText(e.target.value)
        const t = e.target.value.trim()
        if (t === '') setze(undefined)
        else { const v = leseZahl(t); if (v != null) setze(v) }
      }} />
  )
}

/** Notenfeld: akzeptiert „2+“, „2-“, „2,3“, „1-2“ bzw. Notenpunkte. */
export function NotenFeld({ wert, setze, regeln, platzhalter }: {
  wert: number | undefined; setze: (n: number | undefined) => void; regeln: Rechenregeln; platzhalter?: string
}) {
  const [text, setText] = useState(wert != null ? anzeige(wert, regeln) : '')
  const [fokus, setFokus] = useState(false)
  useEffect(() => { if (!fokus) setText(wert != null ? anzeige(wert, regeln) : '') }, [wert, fokus, regeln])
  const ungueltig = text.trim() !== '' && parseNote(text, regeln) == null
  return (
    <input className={'zahl' + (ungueltig ? ' ungueltig' : '')} value={text} placeholder={platzhalter} inputMode="text" autoCapitalize="off"
      onFocus={(e) => { setFokus(true); markieren(e) }} onBlur={() => setFokus(false)}
      onChange={(e) => {
        setText(e.target.value)
        const t = e.target.value.trim()
        if (t === '') setze(undefined)
        else { const v = parseNote(t, regeln); if (v != null) setze(v) }
      }} />
  )
}

// ---------- Noten ----------

export function notenKlasse(wert: number | undefined, skala: Notenskala): string {
  if (wert == null) return 'n-leer'
  const g = guete(wert, skala)
  return g >= 0.75 ? 'n-gruen' : g >= 0.55 ? 'n-teal' : g >= 0.4 ? 'n-orange' : 'n-rot'
}

export function Note({ wert, regeln, dezimal: dez, markiert, gross }: {
  wert: number | undefined; regeln: Rechenregeln; dezimal?: boolean; markiert?: boolean; gross?: boolean
}) {
  if (wert == null) return <span className="n-leer">–</span>
  return (
    <span className={'note ' + notenKlasse(wert, regeln.skala)} style={gross ? { fontSize: 20 } : undefined}>
      {dez ? dezimal(wert) : anzeige(wert, regeln)}
      {markiert && <span className="marke" title="von Hand überschrieben">✎</span>}
    </span>
  )
}

export function Schnellwahl({ regeln, gewaehlt, waehle }: { regeln: Rechenregeln; gewaehlt?: number; waehle: (w: number) => void }) {
  return (
    <div className={'schnellwahl' + (regeln.skala === 'punkte15' ? ' punkte' : '')}>
      {schnellwerte(regeln).map((w) => {
        const an = gewaehlt != null && Math.abs(gewaehlt - w) < 1e-6
        const k = notenKlasse(w, regeln.skala)
        return (
          <button key={w} className={k} onClick={() => waehle(w)}
            style={{ background: an ? 'currentColor' : 'rgba(127,127,127,0.1)' }}>
            <span style={{ color: an ? '#fff' : undefined }}>{anzeige(w, regeln)}</span>
          </button>
        )
      })}
    </div>
  )
}

export function Avatar({ s, groesse = 32 }: { s: Schueler; groesse?: number }) {
  return (
    <span className="avatar" style={{ width: groesse, height: groesse, fontSize: groesse * 0.38 }}>
      {s.foto ? <img src={s.foto} alt="" /> : `${s.vorname[0] ?? ''}${s.nachname[0] ?? ''}`.toUpperCase()}
    </span>
  )
}

// ---------- Menü ----------

export function Menue({ knopf, eintraege }: { knopf: ReactNode; eintraege: [ReactNode, () => void][] }) {
  const [offen, setOffen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!offen) return
    const zu = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOffen(false) }
    document.addEventListener('mousedown', zu)
    return () => document.removeEventListener('mousedown', zu)
  }, [offen])
  return (
    <div className="menue" ref={ref}>
      <button className="symbol" onClick={() => setOffen(!offen)} aria-haspopup="menu">{knopf}</button>
      {offen && (
        <div className="menue-liste" role="menu">
          {eintraege.map(([l, f], i) => <button key={i} role="menuitem" onClick={() => { setOffen(false); f() }}>{l}</button>)}
        </div>
      )}
    </div>
  )
}

// ---------- Hinweis-Toast ----------

let toastSetzen: ((t: string | null) => void) | null = null
export function zeigeHinweis(text: string) { toastSetzen?.(text) }
export function Toast() {
  const [text, setText] = useState<string | null>(null)
  useEffect(() => { toastSetzen = setText; return () => { toastSetzen = null } }, [])
  useEffect(() => {
    if (!text) return
    const t = setTimeout(() => setText(null), 3500)
    return () => clearTimeout(t)
  }, [text])
  return text ? <div className="toast" role="status">{text}</div> : null
}

export function bestaetigen(text: string) {
  return window.confirm(text)
}

export function useBreit(px = 900) {
  const [breit, setBreit] = useState(() => window.innerWidth >= px)
  useEffect(() => {
    const f = () => setBreit(window.innerWidth >= px)
    window.addEventListener('resize', f)
    return () => window.removeEventListener('resize', f)
  }, [px])
  return breit
}
