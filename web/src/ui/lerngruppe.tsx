import { useState } from 'react'
import { useDaten } from '../daten/store'
import { FARBEN, type Lerngruppe, type Schuljahr } from '../daten/modell'
import { Menue, Segment, useBlatt } from './basis'
import { geheZu } from '../App'
import { Tabelle } from './tabelle'
import { SchuelerListe } from './schueler'
import { AnstehendTab } from './anstehend'
import { Einstellungen } from './gewichtung'
import { SymbolBild } from './symbol'
import { LeistungFormular } from './leistung'
import { LerngruppeFormular, SchuelerHinzufuegen } from './formulare'
import { OrgaTab } from './orga'
import { DateiImport } from './importe'
import { KiBlatt } from './ki'
import { NamenLeiste } from './namen'

type Tab = 'tabelle' | 'schueler' | 'anstehend' | 'einstellungen' | 'orga'

export function LerngruppeSeite({ id, zurueck }: { id: string; zurueck: boolean }) {
  const q = useDaten()
  const lg = q.get<Lerngruppe>(id)
  const { oeffnen } = useBlatt()
  const [tab, setTab] = useState<Tab>('tabelle')
  const [filter, setFilter] = useState({ id, text: '' })
  const suche = filter.id === id ? filter.text : ''
  const hj = lg ? q.halbjahrVon(lg) : 1

  if (!lg) {
    return (
      <div className="leer"><h3>Lerngruppe nicht gefunden</h3>
        <button className="knopf" onClick={() => geheZu({ seite: 'start' })}>Zur Übersicht</button></div>
    )
  }
  const faecher = q.klasse(lg)
  const sj = q.get<Schuljahr>(lg.schuljahrId)
  const leitet = q.istKlassenlehrer(lg)
  const zeige: Tab = tab === 'orga' && !leitet ? 'tabelle' : tab
  return (
    <>
      <div className="kopf">
        {zurueck && <button className="symbol" onClick={() => geheZu({ seite: 'start' })} aria-label="Zurück">‹</button>}
        <h1>{lg.symbol && <span className="lg-symbol"><SymbolBild symbol={lg.symbol} farbe={FARBEN[lg.farbe]} groesse={28} /></span>}{lg.name}{lg.fach ? ` · ${lg.fach}` : ''}</h1>
        <Menue knopf="＋" eintraege={[
          ['📝 Leistung / Klassenarbeit', () => oeffnen(<LeistungFormular lg={lg} hj={hj} />)],
          ...(lg.skala === 'note1bis6' ? [['🎯 HeLP-Plan (Könnensnachweise)', () => oeffnen(<LeistungFormular lg={lg} hj={hj} art="help" />)] as [string, () => void]] : []),
          ['✨ Noten mit KI eintragen', () => oeffnen(<KiBlatt lg={lg} />)],
          ['👤 Schüler hinzufügen', () => oeffnen(<SchuelerHinzufuegen lg={lg} />)],
          ...(sj ? [['📚 Weiteres Fach in dieser Klasse', () => oeffnen(<LerngruppeFormular schuljahr={sj} klasseVon={lg} />)] as [string, () => void]] : []),
          ...(lg.prozessnoten ? [['⬇︎ Prozessnoten aus HeLP Desk (JSON) …', () => oeffnen(<DateiImport lg={lg} hj={hj} art="helpdesk" />)] as [string, () => void]] : []),
          ['⬇︎ Ergebnisse aus Correcto / CSV …', () => oeffnen(<DateiImport lg={lg} hj={hj} art="csv" />)],
        ]} />
        {faecher.length > 1 && <div className="faecher" role="navigation" aria-label={`Fächer der ${lg.name}`}>
          {faecher.map((x) => <button key={x.id} className={'fach' + (x.id === lg.id ? ' an' : '')} aria-current={x.id === lg.id || undefined} onClick={() => geheZu({ seite: 'lg', id: x.id })}>{x.symbol && <SymbolBild symbol={x.symbol} farbe={FARBEN[x.farbe]} groesse={22} />}{x.fach || 'ohne Fach'}</button>)}
        </div>}
        <div style={{ width: '100%' }}>
          <Segment breit wert={zeige} setze={setTab} werte={[
            ['tabelle', 'Notenbuch'], ['schueler', 'Schüler'], ['anstehend', 'Anstehend'], ...(leitet ? [['orga', 'Orga'] as [Tab, string]] : []), ['einstellungen', 'Einstellungen'],
          ]} />
        </div>
        {(zeige === 'tabelle' || zeige === 'schueler' || zeige === 'orga') && <NamenLeiste suche={suche} setze={(text) => setFilter({ id, text })} />}
      </div>
      <div className="inhalt">
        {zeige === 'tabelle' && <Tabelle lg={lg} aktuell={hj} suche={suche} />}
        {zeige === 'schueler' && <SchuelerListe lg={lg} aktuell={hj} suche={suche} />}
        {zeige === 'anstehend' && <AnstehendTab lg={lg} aktuell={hj} />}
        {zeige === 'einstellungen' && <Einstellungen lg={lg} />}
        {zeige === 'orga' && <OrgaTab lg={lg} suche={suche} />}
      </div>
    </>
  )
}
