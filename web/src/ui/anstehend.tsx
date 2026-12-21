import { useDaten } from '../daten/store'
import { useState } from 'react'
import { Gruppe, Segment, useBlatt } from './basis'
import { tageBis, heuteISO, kurzDatum, type Punkt } from '../kern/notenschluss'
import type { Lerngruppe, Schuljahr } from '../daten/modell'
import { geheZu } from '../App'
import { SchuljahrFormular } from './formulare'
import { LeistungDetail, LeistungFormular } from './leistung'

const SYMBOL = ['ℹ︎', '🕒', '⚠️', '⛔️']

export function PunktZeile({ p }: { p: Punkt }) {
  return <div className="hinweis"><span aria-hidden>{SYMBOL[p.dringlichkeit]}</span><span>{p.text}</span></div>
}

export function aktuellesHalbjahr(notenschlussHJ1?: string): 1 | 2 {
  if (notenschlussHJ1) return tageBis(notenschlussHJ1, heuteISO()) < -14 ? 2 : 1
  const m = new Date().getMonth() + 1
  return m >= 2 && m <= 7 ? 2 : 1
}

const datumLang = (iso: string) => new Date(iso + 'T12:00').toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' })

export function GesamtAnstehend({ zurueck }: { zurueck: boolean }) {
  const q = useDaten()
  const sj = q.schuljahre()[0]
  return (
    <>
      <div className="kopf">
        {zurueck && <button className="symbol" onClick={() => geheZu({ seite: 'start' })} aria-label="Zurück">‹</button>}
        <h1>Anstehend</h1>
      </div>
      <div className="inhalt">
        <div className="seite">
          {!sj ? (
            <div className="leer"><div style={{ fontSize: 44 }}>📒</div><h3>Willkommen im Notenbuch</h3>
              <p>Lege links ein Schuljahr und deine Lerngruppen an – oder probiere es erst mit Beispieldaten aus.</p></div>
          ) : (() => {
            const hj = aktuellesHalbjahr(sj.notenschlussHJ1)
            return (
              <>
                <Gruppe titel={`Schuljahr ${sj.name}`}>
                  <Countdown sj={sj} hj={hj} />
                </Gruppe>
                {q.lerngruppen(sj.id).map((lg) => {
                  const punkte = q.anstehend(lg, hj).slice(1).filter((p) => p.dringlichkeit >= 1)
                  return (
                    <Gruppe key={lg.id} titel={<button className="link" onClick={() => geheZu({ seite: 'lg', id: lg.id })}>{lg.name}{lg.fach ? ` · ${lg.fach}` : ''} ›</button>}>
                      {punkte.length ? punkte.map((p, i) => <PunktZeile key={i} p={p} />)
                        : <div className="hinweis"><span>✅</span><span style={{ color: 'var(--gruen)' }}>Alles erledigt</span></div>}
                    </Gruppe>
                  )
                })}
              </>
            )
          })()}
        </div>
      </div>
    </>
  )
}

export function Countdown({ sj, hj }: { sj: Schuljahr; hj: 1 | 2 }) {
  const q = useDaten()
  const { oeffnen } = useBlatt()
  const ns = hj === 1 ? sj.notenschlussHJ1 : sj.notenschlussHJ2
  if (!ns) {
    return (
      <div style={{ padding: '14px 16px' }} className="klein">
        Für das {hj}. Halbjahr ist kein Notenschluss eingetragen.{' '}
        <button className="link" onClick={() => oeffnen(<SchuljahrFormular schuljahr={sj} />)}>Jetzt eintragen</button>
      </div>
    )
  }
  const heute = heuteISO()
  const kal = q.kalender(sj)
  const kalTage = tageBis(ns, heute)
  const st = kal.schultageBis(heute, ns)
  const stufe = kalTage < 0 ? 3 : st <= 5 ? 2 : st <= 15 ? 1 : 0
  const ferien = kal.ferienBis(heute, ns)
  const heuteFrei = kal.art(heute)
  const ohneFerien = !(sj.ferien?.length)
  return (
    <div style={{ padding: '14px 16px' }}>
      {kalTage < 0 ? (
        <div className="klein">Notenschluss {hj}. Halbjahr war am {datumLang(ns)}.</div>
      ) : (
        <>
          <div className={`countdown d${stufe}`}>
            <span className="zahl-gross">{st}</span>
            <span>{st === 1 ? 'Schultag' : 'Schultage'} bis zum Notenschluss</span>
          </div>
          <div className="klein" style={{ marginTop: 6 }}>
            {hj}. Halbjahr · {datumLang(ns)} · {kalTage === 0 ? 'heute' : `${kalTage} Kalendertage`}
            {heuteFrei.schultag ? ' · heute mitgezählt' : ` · heute frei (${heuteFrei.grund})`}
          </div>
          {ferien.length > 0 && (
            <div className="ferien-chips">
              {ferien.map((f, i) => <span key={i} className="ferien-chip">🏖 {f.name} {kurzDatum(f.von)}–{kurzDatum(f.bis)}</span>)}
            </div>
          )}
          {ohneFerien && (
            <div className="sehrklein" style={{ marginTop: 8 }}>
              ⚠️ Noch keine Ferien eingetragen – nur Wochenenden und Feiertage sind abgezogen.{' '}
              <button className="link sehrklein" onClick={() => oeffnen(<SchuljahrFormular schuljahr={sj} />)}>Ferien laden</button>
            </div>
          )}
        </>
      )}
    </div>
  )
}

export function AnstehendTab({ lg, aktuell }: { lg: Lerngruppe; aktuell: 1 | 2 }) {
  const q = useDaten()
  const [hj, setHj] = useState<1 | 2>(aktuell)
  const { oeffnen } = useBlatt()
  const sj = q.get<Schuljahr>(lg.schuljahrId)
  const geplant = q.leistungen(lg.id, hj).filter((l) => l.geplant)
  return (
    <div className="seite">
      <div style={{ marginBottom: 12 }}><Segment breit werte={[[1, '1. Halbjahr'], [2, '2. Halbjahr']]} wert={hj} setze={setHj} /></div>
      {sj && (
        <Gruppe>
          <Countdown sj={sj} hj={hj} />
          <div className="zeile"><button className="link" onClick={() => oeffnen(<SchuljahrFormular schuljahr={sj} />)}>Notenschluss und Ferien ändern</button></div>
        </Gruppe>
      )}
      <Gruppe titel="Was noch ansteht">{q.anstehend(lg, hj).slice(1).map((p, i) => <PunktZeile key={i} p={p} />)}</Gruppe>
      {geplant.length > 0 && (
        <Gruppe titel="Geplante Leistungen">
          {geplant.map((l) => (
            <div key={l.id} className="zeile klickbar" onClick={() => oeffnen(<LeistungDetail id={l.id} />)}>
              <div className="label">{l.titel}</div><span className="klein">{l.datum.split('-').reverse().join('.')}</span>
            </div>
          ))}
        </Gruppe>
      )}
      <Gruppe>
        <div className="zeile"><button className="link" onClick={() => oeffnen(<LeistungFormular lg={lg} hj={hj} geplant />)}>＋ Leistung planen</button></div>
      </Gruppe>
    </div>
  )
}
