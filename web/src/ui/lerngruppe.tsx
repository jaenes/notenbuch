import { useLayoutEffect, useState, type ReactNode } from 'react'
import { useDaten } from '../daten/store'
import { FARBEN, type Lerngruppe, type Schuljahr } from '../daten/modell'
import { Menue, useBlatt } from './basis'
import { geheZu } from '../App'
import { Tabelle } from './tabelle'
import { SchuelerListe } from './schueler'
import { AnstehendTab } from './anstehend'
import { Einstellungen } from './gewichtung'
import { SymbolBild, WerkzeugBild, ersatzSymbol } from './symbol'
import { LeistungFormular } from './leistung'
import { LerngruppeFormular, SchuelerHinzufuegen } from './formulare'
import { OrgaTab } from './orga'
import { DateiImport } from './importe'
import { IdoceoImport } from './csvimport'
import { PdfExport } from './pdfexport'
import { KiBlatt } from './ki'
import { NamenLeiste } from './namen'

type Tab = 'tabelle' | 'schueler' | 'anstehend' | 'einstellungen' | 'orga'

const REITER = [
  ['tabelle', 'Notenbuch', 'tabelle'], ['schueler', 'Schüler', 'personen'], ['anstehend', 'Anstehend', 'glocke'], ['orga', 'Orga', 'haken'], ['einstellungen', 'Einstellungen', 'zahnrad'],
] as const

export function LerngruppeSeite({ id, zurueck }: { id: string; zurueck: boolean }) {
  const q = useDaten()
  const lg = q.get<Lerngruppe>(id)
  const { oeffnen } = useBlatt()
  const [tab, setTab] = useState<Tab>('tabelle')
  const [filter, setFilter] = useState({ id, text: '' })
  const suche = filter.id === id ? filter.text : ''
  const hj = lg ? q.halbjahrVon(lg) : 1
  const fachfarbe = FARBEN[lg?.farbe ?? 'blau'] ?? FARBEN.blau
  // für die Statusleiste auf dem Handy, siehe stil.css
  useLayoutEffect(() => {
    document.body.style.setProperty('--kopf-fach', fachfarbe)
    return () => { document.body.style.removeProperty('--kopf-fach') }
  }, [fachfarbe])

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
      <div className="kopf lg-kopf" style={{ ['--fach' as string]: fachfarbe }}>
        <div className="lg-oben">
        {zurueck && <button className="symbol" onClick={() => geheZu({ seite: 'start' })} aria-label="Zurück">‹</button>}
        <SymbolBild symbol={lg.symbol || ersatzSymbol(lg)} farbe={FARBEN[lg.farbe]} groesse={46} />
        <div className="lg-titel">
          <h1>{lg.name}</h1>
          <span className="klein">{[lg.fach, `${q.schueler(lg.id).length} Schüler`, `${hj}. Halbjahr`, leitet && 'Klassenlehrer'].filter(Boolean).join(' · ')}</span>
        </div>
        {faecher.length > 1 && <div className="faecher" role="navigation" aria-label={`Fächer der ${lg.name}`}>
          {faecher.map((x) => <button key={x.id} className={'fach' + (x.id === lg.id ? ' an' : '')} aria-current={x.id === lg.id || undefined} onClick={() => geheZu({ seite: 'lg', id: x.id })}><SymbolBild symbol={x.symbol || ersatzSymbol(x)} farbe={FARBEN[x.farbe]} groesse={24} />{x.fach || 'ohne Fach'}</button>)}
        </div>}
        <Menue knopf={<span aria-label="Hinzufügen">＋</span>} eintraege={[
          [<><WerkzeugBild art="stift" />Leistung / Klassenarbeit</>, () => oeffnen(<LeistungFormular lg={lg} hj={hj} />)],
          ...(/engl|franz|fran[cç]ais|^(e|en|f|fr|frz)( |$)/i.test(lg.fach) ? [[<><WerkzeugBild art="tabelle" />Kursarbeit Sprache + Inhalt (IQB)</>, () => oeffnen(<LeistungFormular lg={lg} hj={hj} art="raster" kursarbeit />)] as [ReactNode, () => void]] : []),
          ...(lg.skala === 'note1bis6' ? [[<><WerkzeugBild art="ziel" />HeLP-Plan Mathe BF1 (Könnensnachweise)</>, () => oeffnen(<LeistungFormular lg={lg} hj={hj} art="help" />)] as [ReactNode, () => void]] : []),
          [<><WerkzeugBild art="funken" />Noten mit KI eintragen</>, () => oeffnen(<KiBlatt lg={lg} />)],
          [<><WerkzeugBild art="person" />Schüler hinzufügen / CSV-Liste …</>, () => oeffnen(<SchuelerHinzufuegen lg={lg} />)],
          ...(sj ? [[<><WerkzeugBild art="buecher" />Weiteres Fach in dieser Klasse</>, () => oeffnen(<LerngruppeFormular schuljahr={sj} klasseVon={lg} />)] as [ReactNode, () => void]] : []),
          ...(lg.prozessnoten ? [[<><WerkzeugBild art="laden" />Prozessnoten aus HeLP Desk (JSON) …</>, () => oeffnen(<DateiImport lg={lg} hj={hj} art="helpdesk" />)] as [ReactNode, () => void]] : []),
          [<><WerkzeugBild art="laden" />Ergebnisse aus Correcto / CSV …</>, () => oeffnen(<DateiImport lg={lg} hj={hj} art="csv" />)],
          [<><WerkzeugBild art="laden" />Noten aus iDoceo (CSV) …</>, () => oeffnen(<IdoceoImport lg={lg} hj={hj} />)],
          [<><WerkzeugBild art="laden" />Als PDF exportieren …</>, () => oeffnen(<PdfExport lgId={lg.id} hj={hj} />)],
        ]} />
        </div>
        <div className="lg-unten">
        <div className="reiter" role="tablist" aria-label="Bereiche der Lerngruppe">
          {REITER.filter(([k]) => k !== 'orga' || leitet).map(([k, name, bild]) => (
            <button key={k} role="tab" aria-selected={zeige === k} className={zeige === k ? 'an' : ''} onClick={() => setTab(k)}><WerkzeugBild art={bild} /><span>{name}</span></button>
          ))}
        </div>
        {(zeige === 'tabelle' || zeige === 'schueler' || zeige === 'orga') && <NamenLeiste suche={suche} setze={(text) => setFilter({ id, text })} />}
        </div>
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
