// Updates wie bei HeLP Desk: Liegt eine neue Version bereit, erscheint eine Karte
// „Neue Version vom Notenbuch“ mit „Was ist neu?“, „Jetzt aktualisieren“ und „Später“.
// Die Liste der Neuerungen entsteht beim Bauen aus den Commit-Nachrichten (neuigkeiten.json).

import { useSyncExternalStore, useState } from 'react'
import { registerSW } from 'virtual:pwa-register'
import { Blatt, Gruppe, useBlatt, zeigeHinweis } from './basis'

export type Neuigkeit = { id: string; datum: string; text: string; punkte: string[] }

const EIGENE: Neuigkeit[] = typeof __NEUIGKEITEN__ !== 'undefined' ? __NEUIGKEITEN__ : []
export const VERSION: string = typeof __VERSION__ !== 'undefined' ? __VERSION__ : 'lokal'

interface Zustand { bereit: boolean; neu: Neuigkeit[] | null; ausgeblendet: boolean }
let zustand: Zustand = { bereit: false, neu: null, ausgeblendet: false }
const hoerer = new Set<() => void>()
const setze = (z: Partial<Zustand>) => { zustand = { ...zustand, ...z }; hoerer.forEach((h) => h()) }
let aktualisieren: ((neuLaden?: boolean) => Promise<void>) | null = null
let registrierung: ServiceWorkerRegistration | undefined

/** Neuerungen der bereitliegenden Version, die diese Version noch nicht kennt */
async function neuerungenLaden(): Promise<{ version?: string; neu: Neuigkeit[] } | null> {
  try {
    const r = await fetch(`${import.meta.env.BASE_URL}neuigkeiten.json`, { cache: 'no-store' })
    if (!r.ok) return null
    const d = (await r.json()) as { version: string; neuigkeiten: Neuigkeit[] }
    const bekannt = new Set(EIGENE.map((n) => n.id))
    return { version: d.version, neu: d.neuigkeiten.filter((n) => !bekannt.has(n.id)) }
  } catch { return null }
}

export function updateStarten() {
  if (!('serviceWorker' in navigator)) return
  aktualisieren = registerSW({
    immediate: true,
    async onNeedRefresh() {
      setze({ bereit: true, ausgeblendet: false })
      const n = await neuerungenLaden()
      setze({ neu: n?.neu ?? null })
    },
    onRegisteredSW(_url, reg) {
      registrierung = reg
      // Bei längerer Nutzung (Tab bleibt offen) stündlich nachsehen
      if (reg) setInterval(() => { if (navigator.onLine) void reg.update() }, 60 * 60 * 1000)
    },
  })
}

export function jetztAktualisieren() {
  // Alle Änderungen liegen schon in IndexedDB – kurz warten, damit laufende Schreibvorgänge fertig sind.
  setTimeout(() => { if (aktualisieren) void aktualisieren(true); else location.reload() }, 300)
}

export async function nachUpdatesSuchen(): Promise<'neu' | 'aktuell' | 'offline'> {
  try {
    if (registrierung) {
      await registrierung.update()
      for (let i = 0; i < 40 && (registrierung.installing || registrierung.waiting) && !zustand.bereit; i++) await new Promise((r) => setTimeout(r, 250))
    }
    if (zustand.bereit) { setze({ ausgeblendet: false }); return 'neu' }
    const n = await neuerungenLaden()
    if (!n) return 'offline'
    return n.version && n.version !== VERSION && VERSION !== 'lokal' ? 'neu' : 'aktuell'
  } catch { return 'offline' }
}

const useZustand = () => useSyncExternalStore((h) => { hoerer.add(h); return () => { hoerer.delete(h) } }, () => zustand)

const datumLang = (d: string) => new Date(d + 'T12:00').toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' })

export function NeuigkeitenListe({ liste }: { liste: Neuigkeit[] }) {
  const tage = new Map<string, Neuigkeit[]>()
  liste.forEach((n) => tage.set(n.datum, [...(tage.get(n.datum) ?? []), n]))
  return (
    <div className="neuigkeiten">
      {[...tage].map(([d, l]) => (
        <div key={d}>
          <h4>{datumLang(d)}</h4>
          <ul>
            {l.map((n) => {
              const m = /^([^:]{2,40}):\s+(.+)$/.exec(n.text)
              const fix = m && /^fix$/i.test(m[1].trim())
              return (
                <li key={n.id}>
                  {m ? <><span className={'neu-tag' + (fix ? ' fix' : '')}>{fix ? 'Behoben' : m[1]}</span>{m[2]}</> : n.text}
                  {n.punkte.length > 0 && <ul className="neu-punkte">{n.punkte.map((p, i) => <li key={i}>{p}</li>)}</ul>}
                </li>
              )
            })}
          </ul>
        </div>
      ))}
    </div>
  )
}

function WasIstNeuBlatt({ liste, update }: { liste: Neuigkeit[]; update: boolean }) {
  const { schliessen } = useBlatt()
  return (
    <Blatt titel="Was ist neu?" links={<button className="knopf flach" onClick={schliessen}>{update ? 'Später' : 'Schließen'}</button>}
      rechts={update ? <button className="knopf flach" onClick={jetztAktualisieren}>Aktualisieren</button> : undefined}>
      <Gruppe unter={update ? 'Deine Noten bleiben erhalten – sie liegen auf dem Gerät und werden beim Aktualisieren nicht angefasst.' : undefined}>
        <div style={{ padding: '4px 14px 10px' }}>{liste.length ? <NeuigkeitenListe liste={liste} /> : <p className="klein">Keine Einträge.</p>}</div>
      </Gruppe>
    </Blatt>
  )
}

/** Karte unten rechts, sobald eine neue Version bereitliegt */
export function UpdateKarte() {
  const z = useZustand()
  const { oeffnen } = useBlatt()
  if (!z.bereit || z.ausgeblendet) return null
  const n = z.neu?.length ?? 0
  return (
    <div className="update-karte" role="status">
      <b>Neue Version vom Notenbuch</b>
      <span>{n ? `${n === 1 ? 'Eine Neuerung' : `${n} Neuerungen`} – schau sie dir an, bevor du aktualisierst.` : 'Eine neue Version ist bereit.'}</span>
      <div>
        {n > 0 && <button className="knopf" onClick={() => oeffnen(<WasIstNeuBlatt liste={z.neu!} update />)}>Was ist neu?</button>}
        <button className="knopf primaer" onClick={jetztAktualisieren}>Jetzt aktualisieren</button>
        <button className="knopf flach" title="Die neue Version lädt beim nächsten Start von selbst" onClick={() => { setze({ ausgeblendet: true }); zeigeHinweis('Die neue Version lädt beim nächsten Start von selbst.') }}>Später</button>
      </div>
    </div>
  )
}

/** Version und „Nach Updates suchen“ (Seitenleiste) */
export function VersionZeile() {
  const { oeffnen } = useBlatt()
  const [sucht, setSucht] = useState(false)
  const stand = EIGENE[0] ? new Date(EIGENE[0].datum + 'T12:00').toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' }) : null
  return (
    <div className="version-zeile">
      <span>Notenbuch {stand ? <>Stand {stand} <span title="Technische Version – bei Fehlermeldungen hilfreich">· {VERSION}</span></> : VERSION}</span>
      <span>
        <button className="link" disabled={sucht} onClick={async () => {
          setSucht(true)
          const e = await nachUpdatesSuchen()
          setSucht(false)
          if (e === 'aktuell') zeigeHinweis('Du hast die neueste Version vom Notenbuch.')
          if (e === 'offline') zeigeHinweis('Nach Updates suchen hat nicht geklappt – bist du online?')
          if (e === 'neu' && !zustand.bereit) zeigeHinweis('Eine neue Version ist da – sie lädt beim nächsten Start.')
        }}>{sucht ? 'Suche …' : 'Nach Updates suchen'}</button>
        {EIGENE.length > 0 && <> · <button className="link" onClick={() => oeffnen(<WasIstNeuBlatt liste={EIGENE.slice(0, 25)} update={false} />)}>Was ist neu?</button></>}
      </span>
    </div>
  )
}
