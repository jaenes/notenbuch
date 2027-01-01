import { useDaten } from '../daten/store'
import { useVerbindung } from '../daten/verbindung'
import { geheZu } from '../App'
import { Gruppe, Segment, Zeile } from './basis'
import { DesignWahl } from './design'
import { StartWahl } from './start'
import { setzeOrdnung, useOrdnung } from './namen'
import { InstallierenZeile } from './installieren'
import { HinweisZeile } from './ersterstart'
import { VersionZeile } from './update'
import { WerkzeugBild } from './symbol'

/** Alles, was die App selbst betrifft. Einstellungen einer Lerngruppe stehen in deren Reiter „Einstellungen“. */
export function AppEinstellungen({ zurueck }: { zurueck: boolean }) {
  const v = useVerbindung()
  const o = useOrdnung()
  useDaten()
  return (
    <>
      <div className="kopf">
        {zurueck && <button className="symbol" onClick={() => geheZu({ seite: 'start' })} aria-label="Zurück">‹</button>}
        <h1 className="mit-bild"><WerkzeugBild art="zahnrad" />App-Einstellungen</h1>
      </div>
      <div className="inhalt">
        <div className="seite">
          <div className="gruppe">
            <div className="ueber"><span>Design</span></div>
            <DesignWahl />
          </div>
          <StartWahl />
          <Gruppe titel="Schülerlisten">
            <Zeile label="Sortieren nach"><Segment wert={o} setze={setzeOrdnung} werte={[['vorname', 'Vorname'], ['nachname', 'Nachname']]} /></Zeile>
          </Gruppe>
          <Gruppe titel="App" unter="Design, Startspruch und Sortierung gelten nur für dieses Gerät.">
            <Zeile label="Konto und Synchronisation" onClick={() => geheZu({ seite: 'sync' })}><span className="klein">{v.email && v.entsperrt ? 'angemeldet' : 'nur auf diesem Gerät'} ›</span></Zeile>
            <InstallierenZeile />
            <HinweisZeile />
          </Gruppe>
          <VersionZeile />
        </div>
      </div>
    </>
  )
}
