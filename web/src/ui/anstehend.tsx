import { useDaten } from '../daten/store'
import { Gruppe, useBlatt } from './basis'
import { tageBis, heuteISO, type Punkt } from '../kern/notenschluss'
import type { Lerngruppe } from '../daten/modell'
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
            const ns = hj === 1 ? sj.notenschlussHJ1 : sj.notenschlussHJ2
            const t = ns ? tageBis(ns, heuteISO()) : undefined
            return (
              <>
                <Gruppe titel={`Schuljahr ${sj.name}`}>
                  <div style={{ padding: '14px 16px' }}>
                    {ns ? (
                      <>
                        <div style={{ fontSize: 48, fontWeight: 700 }}>{t! >= 0 ? t : '–'}</div>
                        <div className="klein">{t! >= 0 ? `Tage bis zum Notenschluss (${hj}. Halbjahr, ${datumLang(ns)})` : `Notenschluss ${hj}. Halbjahr ist vorbei`}</div>
                      </>
                    ) : <div className="klein">Für das {hj}. Halbjahr ist kein Notenschluss eingetragen (links beim Schuljahr auf „Notenschluss“).</div>}
                  </div>
                </Gruppe>
                {q.lerngruppen(sj.id).map((lg) => {
                  const punkte = q.anstehend(lg, hj).filter((p) => p.dringlichkeit >= 1 && !p.text.includes('Notenschluss'))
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

export function AnstehendTab({ lg, hj }: { lg: Lerngruppe; hj: 1 | 2 }) {
  const q = useDaten()
  const { oeffnen } = useBlatt()
  const sj = q.get<import('../daten/modell').Schuljahr>(lg.schuljahrId)
  const ns = hj === 1 ? sj?.notenschlussHJ1 : sj?.notenschlussHJ2
  const geplant = q.leistungen(lg.id, hj).filter((l) => l.geplant)
  return (
    <div className="seite">
      <Gruppe>
        {ns && <div className="zeile"><div className="label">Notenschluss {hj}. Halbjahr</div><span className="klein">{datumLang(ns)}</span></div>}
        <div className="zeile"><button className="link" onClick={() => sj && oeffnen(<SchuljahrFormular schuljahr={sj} />)}>Notenschluss eintragen/ändern</button></div>
      </Gruppe>
      <Gruppe titel="Was noch ansteht">{q.anstehend(lg, hj).map((p, i) => <PunktZeile key={i} p={p} />)}</Gruppe>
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
