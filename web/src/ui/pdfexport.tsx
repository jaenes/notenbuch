import { useEffect, useState } from 'react'
import { store, useDaten } from '../daten/store'
import { FARBEN, type Lerngruppe } from '../daten/modell'
import { dateiname, klassenliste, notenblatt } from '../daten/notenblatt'
import { Blatt, Gruppe, Schalter, Segment, Zeile, useBlatt, zeigeHinweis } from './basis'
import { geordnet } from '../kern/namen'
import { useOrdnung } from './namen'

type Art = 'blatt' | 'liste'
interface Fertig { datei: File; url: string }

/** Auf iPad und iPhone öffnet sich das Teilen-Menü (Drucken, In Dateien sichern, Mail), sonst wird heruntergeladen. */
const kannTeilen = (f: File) => matchMedia('(pointer: coarse)').matches && !!navigator.canShare?.({ files: [f] })

export function PdfExport({ lgId, hj: hjStart, schuelerId }: { lgId: string; hj: 1 | 2; schuelerId?: string }) {
  const q = useDaten()
  const { schliessen } = useBlatt()
  const ordnung = useOrdnung()
  const [art, setArt] = useState<Art>('blatt')
  const [hj, setHj] = useState<1 | 2>(hjStart)
  const [wer, setWer] = useState(schuelerId ?? '')
  const [begruendungen, setBegruendungen] = useState(true)
  const [gesamt, setGesamt] = useState(true)
  const [laeuft, setLaeuft] = useState(false)
  const [fertig, setFertig] = useState<Fertig | null>(null)
  // Andere Auswahl oder geänderte Daten: das fertige PDF passt nicht mehr
  useEffect(() => setFertig(null), [art, hj, wer, begruendungen, gesamt, q])
  useEffect(() => () => { if (fertig) setTimeout(() => URL.revokeObjectURL(fertig.url), 60000) }, [fertig])
  const lg = q.get<Lerngruppe>(lgId)
  if (!lg) return <Blatt titel="–"><p>Nicht gefunden.</p></Blatt>
  const alle = geordnet(q.schueler(lg.id), ordnung)

  const laden = (f: Fertig) => {
    const a = document.createElement('a')
    a.href = f.url; a.download = f.datei.name
    a.click()
    zeigeHinweis('PDF heruntergeladen')
  }
  const erstellen = async () => {
    setLaeuft(true)
    try {
      const pdf = await import('./pdf')
      const jetzt = store.getSnapshot()
      const farbe = FARBEN[lg.farbe] ?? FARBEN.blau
      const liste = wer ? alle.filter((s) => s.id === wer) : alle
      const blob = art === 'liste'
        ? await pdf.klassenlistePdf(klassenliste(jetzt, lg, alle, hj), lg.skala, farbe)
        : await pdf.notenblaetterPdf(liste.map((s) => notenblatt(jetzt, lg, s, hj, { begruendungen, gesamt })), lg.skala, farbe)
      const name = dateiname(art === 'liste' ? 'Notenliste' : wer ? 'Notenblatt' : 'Notenblätter', lg.name, lg.fach, `${hj}. HJ`, art === 'blatt' && wer ? `${liste[0].vorname} ${liste[0].nachname}` : '')
      const datei = new File([blob], name, { type: 'application/pdf' })
      const f = { datei, url: URL.createObjectURL(blob) }
      setFertig(f)
      if (!kannTeilen(datei)) laden(f)
    } catch (e) {
      console.error(e)
      zeigeHinweis('Das PDF konnte nicht erstellt werden. Bitte noch einmal versuchen.')
    } finally { setLaeuft(false) }
  }
  const teilen = async (f: Fertig) => {
    try { await navigator.share({ files: [f.datei] }) } catch (e) { if ((e as Error).name !== 'AbortError') laden(f) }
  }

  return (
    <Blatt titel="PDF exportieren" rechts={<button className="knopf flach" onClick={schliessen}>Fertig</button>}>
      <Gruppe unter={art === 'blatt' ? 'Alle Noten eines Schülers auf einem Blatt, zum Beispiel für Elterngespräche. Jeder Schüler beginnt auf einer neuen Seite.' : 'Die ganze Klasse als Tabelle im Querformat, zum Beispiel für die Notenkonferenz.'}>
        <div style={{ padding: 10 }}><Segment breit werte={[['blatt', 'Notenblätter'], ['liste', 'Klassenliste']]} wert={art} setze={setArt} /></div>
        <div style={{ padding: '0 10px 10px' }}><Segment breit werte={[[1, '1. Halbjahr'], [2, '2. Halbjahr']]} wert={hj} setze={setHj} /></div>
        {art === 'blatt' && (
          <Zeile label="Für"><select aria-label="Schüler" value={wer} onChange={(e) => setWer(e.target.value)}>
            <option value="">alle {alle.length} Schüler</option>
            {alle.map((s) => <option key={s.id} value={s.id}>{ordnung === 'vorname' ? `${s.vorname} ${s.nachname}` : `${s.nachname}, ${s.vorname}`}</option>)}
          </select></Zeile>
        )}
      </Gruppe>
      {art === 'blatt' && (
        <Gruppe unter="Deine Kommentare stehen dann wörtlich im PDF. Die private Notiz zum Schüler kommt nie hinein.">
          <Schalter label="Begründungen und Kommentare" wert={begruendungen} setze={setBegruendungen} />
          <Schalter label="Schnitt und Gesamtnote" wert={gesamt} setze={setGesamt} />
        </Gruppe>
      )}
      <Gruppe unter="Das PDF entsteht auf deinem Gerät und ist nicht verschlüsselt. Es enthält Namen und Noten, also gut aufbewahren.">
        <div className="zeile">
          {fertig && kannTeilen(fertig.datei)
            ? <button className="knopf primaer" onClick={() => void teilen(fertig)}>Teilen, sichern oder drucken …</button>
            : <button className="knopf primaer" disabled={laeuft || !alle.length} onClick={() => void erstellen()}>{laeuft ? 'Wird erstellt …' : 'PDF erstellen'}</button>}
          {fertig && <a className="link" href={fertig.url} target="_blank" rel="noreferrer">Ansehen</a>}
        </div>
      </Gruppe>
    </Blatt>
  )
}
