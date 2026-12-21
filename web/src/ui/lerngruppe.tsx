import { useState } from 'react'
import { useDaten } from '../daten/store'
import type { Lerngruppe, Schuljahr } from '../daten/modell'
import { Menue, Segment, useBlatt } from './basis'
import { geheZu } from '../App'
import { Tabelle } from './tabelle'
import { SchuelerListe } from './schueler'
import { AnstehendTab, aktuellesHalbjahr } from './anstehend'
import { Gewichtung } from './gewichtung'
import { LeistungFormular } from './leistung'
import { SchuelerHinzufuegen } from './formulare'
import { DateiImport } from './importe'

type Tab = 'tabelle' | 'schueler' | 'anstehend' | 'gewichtung'

export function LerngruppeSeite({ id, zurueck }: { id: string; zurueck: boolean }) {
  const q = useDaten()
  const lg = q.get<Lerngruppe>(id)
  const sj = q.get<Schuljahr>(lg?.schuljahrId)
  const { oeffnen } = useBlatt()
  const [tab, setTab] = useState<Tab>('tabelle')
  const [hj, setHjRoh] = useState<1 | 2>(() => {
    const gemerkt = Number(localStorage.getItem(`hj.${id}`))
    return gemerkt === 1 || gemerkt === 2 ? gemerkt : aktuellesHalbjahr(sj?.notenschlussHJ1)
  })
  const setHj = (h: 1 | 2) => { setHjRoh(h); localStorage.setItem(`hj.${id}`, String(h)) }

  if (!lg) {
    return (
      <div className="leer"><h3>Lerngruppe nicht gefunden</h3>
        <button className="knopf" onClick={() => geheZu({ seite: 'start' })}>Zur Übersicht</button></div>
    )
  }
  return (
    <>
      <div className="kopf">
        {zurueck && <button className="symbol" onClick={() => geheZu({ seite: 'start' })} aria-label="Zurück">‹</button>}
        <h1>{lg.name}{lg.fach ? ` · ${lg.fach}` : ''}</h1>
        <Segment werte={[[1, '1. HJ'], [2, '2. HJ']]} wert={hj} setze={setHj} />
        <Menue knopf="＋" eintraege={[
          ['📝 Leistung / Klassenarbeit', () => oeffnen(<LeistungFormular lg={lg} hj={hj} />)],
          ['👤 Schüler hinzufügen', () => oeffnen(<SchuelerHinzufuegen lg={lg} />)],
          ['⬇︎ Prozessnoten aus HeLP Desk (JSON) …', () => oeffnen(<DateiImport lg={lg} hj={hj} art="helpdesk" />)],
          ['⬇︎ Ergebnisse aus Correcto / CSV …', () => oeffnen(<DateiImport lg={lg} hj={hj} art="csv" />)],
        ]} />
        <div style={{ width: '100%' }}>
          <Segment breit wert={tab} setze={setTab} werte={[
            ['tabelle', 'Notenbuch'], ['schueler', 'Schüler'], ['anstehend', 'Anstehend'], ['gewichtung', 'Gewichtung'],
          ]} />
        </div>
      </div>
      <div className="inhalt">
        {tab === 'tabelle' && <Tabelle lg={lg} hj={hj} />}
        {tab === 'schueler' && <SchuelerListe lg={lg} hj={hj} />}
        {tab === 'anstehend' && <AnstehendTab lg={lg} hj={hj} />}
        {tab === 'gewichtung' && <Gewichtung lg={lg} />}
      </div>
    </>
  )
}
