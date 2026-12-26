import { useState } from 'react'
import { useDaten } from '../daten/store'
import type { Lerngruppe } from '../daten/modell'
import { Menue, Segment, useBlatt } from './basis'
import { geheZu } from '../App'
import { Tabelle } from './tabelle'
import { SchuelerListe } from './schueler'
import { AnstehendTab } from './anstehend'
import { Gewichtung } from './gewichtung'
import { LeistungFormular } from './leistung'
import { SchuelerHinzufuegen } from './formulare'
import { DateiImport } from './importe'
import { KiBlatt } from './ki'

type Tab = 'tabelle' | 'schueler' | 'anstehend' | 'gewichtung'

export function LerngruppeSeite({ id, zurueck }: { id: string; zurueck: boolean }) {
  const q = useDaten()
  const lg = q.get<Lerngruppe>(id)
  const { oeffnen } = useBlatt()
  const [tab, setTab] = useState<Tab>('tabelle')
  const hj = lg ? q.halbjahrVon(lg) : 1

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
        <h1>{lg.symbol && <span className="lg-symbol">{lg.symbol}</span>}{lg.name}{lg.fach ? ` · ${lg.fach}` : ''}</h1>
        <Menue knopf="＋" eintraege={[
          ['📝 Leistung / Klassenarbeit', () => oeffnen(<LeistungFormular lg={lg} hj={hj} />)],
          ...(lg.skala === 'note1bis6' ? [['🎯 HeLP-Plan (Könnensnachweise)', () => oeffnen(<LeistungFormular lg={lg} hj={hj} art="help" />)] as [string, () => void]] : []),
          ['✨ Noten mit KI eintragen', () => oeffnen(<KiBlatt lg={lg} />)],
          ['👤 Schüler hinzufügen', () => oeffnen(<SchuelerHinzufuegen lg={lg} />)],
          ...(lg.prozessnoten ? [['⬇︎ Prozessnoten aus HeLP Desk (JSON) …', () => oeffnen(<DateiImport lg={lg} hj={hj} art="helpdesk" />)] as [string, () => void]] : []),
          ['⬇︎ Ergebnisse aus Correcto / CSV …', () => oeffnen(<DateiImport lg={lg} hj={hj} art="csv" />)],
        ]} />
        <div style={{ width: '100%' }}>
          <Segment breit wert={tab} setze={setTab} werte={[
            ['tabelle', 'Notenbuch'], ['schueler', 'Schüler'], ['anstehend', 'Anstehend'], ['gewichtung', 'Gewichtung'],
          ]} />
        </div>
      </div>
      <div className="inhalt">
        {tab === 'tabelle' && <Tabelle lg={lg} aktuell={hj} />}
        {tab === 'schueler' && <SchuelerListe lg={lg} aktuell={hj} />}
        {tab === 'anstehend' && <AnstehendTab lg={lg} aktuell={hj} />}
        {tab === 'gewichtung' && <Gewichtung lg={lg} />}
      </div>
    </>
  )
}
