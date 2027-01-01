import { useEffect, useState } from 'react'
import { store, useDaten } from '../daten/store'
import { FARBEN, type Leistung, type Lerngruppe } from '../daten/modell'
import { dateiname, hatRaster, klassenliste, notenblatt, peerzettel, rasterblatt } from '../daten/notenblatt'
import { Blatt, Gruppe, Schalter, Segment, Zeile, useBlatt, zeigeHinweis } from './basis'
import { geordnet } from '../kern/namen'
import { useOrdnung } from './namen'

type Art = 'blatt' | 'liste'
interface Fertig { dateien: File[]; laden: File; url: string }

/** Auf iPad und iPhone öffnet sich das Teilen-Menü (Drucken, In Dateien sichern, Mail), sonst wird heruntergeladen. */
const kannTeilen = (f: File[]) => matchMedia('(pointer: coarse)').matches && !!navigator.canShare?.({ files: f })

/** Knopf „PDF erstellen“ mit Herunterladen bzw. Teilen. auswahl = alles, wovon der Inhalt abhängt */
function Ausgabe({ auswahl, gesperrt, erzeugen, hinweis }: { auswahl: unknown[]; gesperrt: boolean; hinweis?: string; erzeugen: () => Promise<{ dateien: File[]; zip?: string }> }) {
  const [laeuft, setLaeuft] = useState(false)
  const [fertig, setFertig] = useState<Fertig | null>(null)
  // Andere Auswahl oder geänderte Daten: das fertige PDF passt nicht mehr
  useEffect(() => setFertig(null), auswahl)
  useEffect(() => () => { if (fertig) setTimeout(() => URL.revokeObjectURL(fertig.url), 60000) }, [fertig])

  const laden = (f: Fertig) => {
    const a = document.createElement('a')
    a.href = f.url; a.download = f.laden.name
    a.click()
    zeigeHinweis(f.dateien.length > 1 ? `${f.dateien.length} PDFs als ZIP-Datei heruntergeladen` : 'PDF heruntergeladen')
  }
  const erstellen = async () => {
    setLaeuft(true)
    try {
      const { dateien, zip } = await erzeugen()
      const teilbar = kannTeilen(dateien)
      const eine = dateien.length > 1 ? new File([await (await import('./pdf')).alsZip(dateien)], zip ?? 'Notenbuch.zip', { type: 'application/zip' }) : dateien[0]
      const f = { dateien, laden: eine, url: URL.createObjectURL(eine) }
      setFertig(f)
      if (!teilbar) laden(f)
    } catch (e) {
      console.error(e)
      zeigeHinweis('Das PDF konnte nicht erstellt werden. Bitte noch einmal versuchen.')
    } finally { setLaeuft(false) }
  }
  const teilen = async (f: Fertig) => {
    try { await navigator.share({ files: f.dateien }) } catch (e) { if ((e as Error).name !== 'AbortError') laden(f) }
  }
  return (
    <Gruppe unter={hinweis ?? 'Das PDF entsteht auf deinem Gerät und ist nicht verschlüsselt. Es enthält Namen und Noten, also gut aufbewahren.'}>
      <div className="zeile">
        {fertig && kannTeilen(fertig.dateien)
          ? <button className="knopf primaer" onClick={() => void teilen(fertig)}>Teilen, sichern oder drucken …</button>
          : <button className="knopf primaer" disabled={laeuft || gesperrt} onClick={() => void erstellen()}>{laeuft ? 'Wird erstellt …' : 'PDF erstellen'}</button>}
        {fertig?.dateien.length === 1 && <a className="link" href={fertig.url} target="_blank" rel="noreferrer">Ansehen</a>}
      </div>
    </Gruppe>
  )
}

const alsPdf = (b: Blob, name: string) => new File([b], name, { type: 'application/pdf' })

export function PdfExport({ lgId, hj: hjStart, schuelerId }: { lgId: string; hj: 1 | 2; schuelerId?: string }) {
  const q = useDaten()
  const { schliessen } = useBlatt()
  const ordnung = useOrdnung()
  const [art, setArt] = useState<Art>('blatt')
  const [hj, setHj] = useState<1 | 2>(hjStart)
  const [wer, setWer] = useState(schuelerId ?? '')
  const [begruendungen, setBegruendungen] = useState(true)
  const [gesamt, setGesamt] = useState(true)
  const lg = q.get<Lerngruppe>(lgId)
  if (!lg) return <Blatt titel="–"><p>Nicht gefunden.</p></Blatt>
  const alle = geordnet(q.schueler(lg.id), ordnung)

  const erzeugen = async () => {
    const pdf = await import('./pdf')
    const jetzt = store.getSnapshot()
    const farbe = FARBEN[lg.farbe] ?? FARBEN.blau
    const liste = wer ? alle.filter((s) => s.id === wer) : alle
    const blob = art === 'liste'
      ? await pdf.klassenlistePdf(klassenliste(jetzt, lg, alle, hj), lg.skala, farbe)
      : await pdf.notenblaetterPdf(liste.map((s) => notenblatt(jetzt, lg, s, hj, { begruendungen, gesamt })), lg.skala, farbe)
    return { dateien: [alsPdf(blob, dateiname(art === 'liste' ? 'Notenliste' : wer ? 'Notenblatt' : 'Notenblätter', lg.name, lg.fach, `${hj}. HJ`, art === 'blatt' && wer ? `${liste[0].vorname} ${liste[0].nachname}` : ''))] }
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
      <Ausgabe auswahl={[art, hj, wer, begruendungen, gesamt, q]} gesperrt={!alle.length} erzeugen={erzeugen} />
    </Blatt>
  )
}

/** Zettel zum Aushandeln der Peer-Punkte: je Team eine Seite, ohne Teams ein leerer Zettel */
export function PeerZettelExport({ leistungId, teamId }: { leistungId: string; teamId?: string }) {
  const q = useDaten()
  const { schliessen } = useBlatt()
  const l = q.get<Leistung>(leistungId)
  const lg = q.get<Lerngruppe>(l?.lerngruppeId)
  const teams = (l?.teams ?? []).filter((t) => t.mitglieder.length && (!teamId || t.id === teamId))
  const [leer, setLeer] = useState(!teams.length)
  if (!l?.peer || !lg) return <Blatt titel="–"><p>Nicht gefunden.</p></Blatt>
  const erzeugen = async () => {
    const pdf = await import('./pdf')
    const blob = await pdf.peerZettelPdf((leer ? [undefined] : teams).map((t) => peerzettel(store.getSnapshot(), lg, l, t)), FARBEN[lg.farbe] ?? FARBEN.blau)
    return { dateien: [alsPdf(blob, dateiname('Peer-Bewertung', l.titel, lg.name, !leer && teams.length === 1 ? teams[0].name : ''))] }
  }
  return (
    <Blatt titel="Zettel drucken" rechts={<button className="knopf flach" onClick={schliessen}>Fertig</button>}>
      <Gruppe titel={l.titel} unter={leer ? 'Ein leerer Zettel zum Kopieren. Die Gruppe trägt ihre Namen selbst ein.' : `Mit Namen ausgefüllt, ${teams.length === 1 ? 'eine Seite' : `${teams.length} Seiten, für jedes Team eine`}. Alle tragen ihren Beitrag und ihre Punkte ein und unterschreiben.`}>
        {teams.length > 0 ? <Schalter label="Leerer Zettel ohne Namen" wert={leer} setze={setLeer} /> : <Zeile><span className="klein">Es gibt noch keine Teams.</span></Zeile>}
      </Gruppe>
      {!leer && l.peer.basis === 'note' && <p className="klein" style={{ margin: '0 4px 12px' }}>Bei dieser Variante steht die Gruppennote auf dem Zettel, sobald sie eingetragen ist.</p>}
      <Ausgabe auswahl={[leer, q]} gesperrt={false} erzeugen={erzeugen} hinweis={leer ? 'Das PDF entsteht auf deinem Gerät und enthält keine Namen.' : undefined} />
    </Blatt>
  )
}

/** Ausgefüllte Raster einer Spalte, für alle bewerteten oder einzelne Schüler */
export function RasterExport({ leistungId, schuelerId }: { leistungId: string; schuelerId?: string }) {
  const q = useDaten()
  const { schliessen } = useBlatt()
  const ordnung = useOrdnung()
  const [weg, setWeg] = useState<Set<string>>(() => new Set(schuelerId ? q.schueler(q.get<Leistung>(leistungId)?.lerngruppeId ?? '').map((s) => s.id).filter((i) => i !== schuelerId) : []))
  const [einzeln, setEinzeln] = useState(false)
  const [note, setNote] = useState(true)
  const [kommentar, setKommentar] = useState(true)
  const l = q.get<Leistung>(leistungId)
  const lg = q.get<Lerngruppe>(l?.lerngruppeId)
  if (!l || !lg) return <Blatt titel="–"><p>Nicht gefunden.</p></Blatt>
  const alle = geordnet(q.schueler(lg.id), ordnung)
  const bewertet = alle.filter((s) => hatRaster(q, l, s))
  const gewaehlt = bewertet.filter((s) => !weg.has(s.id))
  const ohne = alle.length - bewertet.length
  const erzeugen = async () => {
    const pdf = await import('./pdf')
    const jetzt = store.getSnapshot()
    const jeSchueler = einzeln && gewaehlt.length > 1
    const blobs = await pdf.rasterPdf(gewaehlt.map((s) => rasterblatt(jetzt, lg, l, s, { note, kommentar })), lg.skala, FARBEN[lg.farbe] ?? FARBEN.blau, jeSchueler)
    const name = (i?: number) => dateiname(l.titel, lg.name, i == null ? 'Raster' : `${gewaehlt[i].nachname} ${gewaehlt[i].vorname}`)
    return { dateien: blobs.map((b, i) => alsPdf(b, name(jeSchueler || gewaehlt.length === 1 ? i : undefined))), zip: name().replace(/\.pdf$/, '.zip') }
  }
  return (
    <Blatt titel="Raster als PDF" rechts={<button className="knopf flach" onClick={schliessen}>Fertig</button>}>
      <Gruppe titel={l.titel} unter="Das ausgefüllte Raster mit allen Beschreibungen, die erreichten Stufen sind markiert.">
        <Schalter label="Note" wert={note} setze={setNote} />
        <Schalter label="Kommentar" wert={kommentar} setze={setKommentar} />
        {gewaehlt.length > 1 && <Schalter label={<>Eigene Datei für jeden Schüler<div className="sehrklein">{einzeln ? 'zum einzelnen Verschicken' : 'aus: alle in einem PDF, gut zum Drucken'}</div></>} wert={einzeln} setze={setEinzeln} />}
      </Gruppe>
      <Ausgabe auswahl={[weg, einzeln, note, kommentar, q]} gesperrt={!gewaehlt.length} erzeugen={erzeugen} />
      <Gruppe titel={`${gewaehlt.length} von ${bewertet.length} ausgewählt`}
        rechts={bewertet.length > 1 && <button className="link" onClick={() => setWeg(gewaehlt.length === bewertet.length ? new Set(bewertet.map((s) => s.id)) : new Set())}>{gewaehlt.length === bewertet.length ? 'Keine' : 'Alle'}</button>}
        unter={ohne ? `${ohne} Schüler ${ohne === 1 ? 'hat' : 'haben'} hier kein ausgefülltes Raster, zum Beispiel wegen NF6 oder weil die Bewertung noch fehlt.` : undefined}>
        {!bewertet.length && <Zeile><span className="klein">Noch niemand bewertet.</span></Zeile>}
        {bewertet.map((s) => (
          <Schalter key={s.id} label={ordnung === 'vorname' ? `${s.vorname} ${s.nachname}` : `${s.nachname}, ${s.vorname}`} wert={!weg.has(s.id)}
            setze={(an) => setWeg((x) => { const n = new Set(x); if (an) n.delete(s.id); else n.add(s.id); return n })} />
        ))}
      </Gruppe>
    </Blatt>
  )
}
