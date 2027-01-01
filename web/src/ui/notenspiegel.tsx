import type { ReactNode } from 'react'
import { useDaten } from '../daten/store'
import type { Leistung, Lerngruppe } from '../daten/modell'
import { Blatt, Gruppe, useBlatt, zeigeHinweis } from './basis'
import { bildKopieren, spiegelBild } from './spiegelbild'
import { dezimal, zahlText, type Rechenregeln } from '../kern/notenformat'
import { notenspiegel } from '../kern/notenspiegel'
import { kurzDatum } from '../kern/notenschluss'
import { statusKurz, zaehlt } from '../kern/rechner'
import { RasterExport } from './pdfexport'
import { LeistungDetail, LeistungFormular } from './leistung'

const prozent = (x: number) => `${Math.round(x)} %`

/** Notenspiegel als Tabelle. Bei 1–6 klassisch quer (Note / Anzahl / Anteil), bei Notenpunkten längs. */
export function SpiegelTabelle({ werte, regeln, zusatz }: { werte: number[]; regeln: Rechenregeln; zusatz?: ReactNode }) {
  const sp = notenspiegel(werte, regeln.skala)
  const quer = regeln.skala === 'note1bis6'
  return (
    <>
      <Gruppe titel={`Notenspiegel · ${sp.anzahl} ${sp.anzahl === 1 ? 'Note' : 'Noten'}`}>
        {quer ? (
          <div className="spiegel-wrap">
            <table className="spiegel quer">
              <tbody>
                <tr><th>Note</th>{sp.stufen.map((s) => <th key={s.label} className={s.schwach ? 'schwach' : ''}>{s.label}</th>)}</tr>
                <tr><th>Anzahl</th>{sp.stufen.map((s) => <td key={s.label} className={'gross' + (s.anzahl === 0 ? ' null' : '')}>{s.anzahl}</td>)}</tr>
                <tr><th>Anteil</th>{sp.stufen.map((s) => <td key={s.label} className="sehrklein">{sp.anzahl ? prozent(s.anteil) : '–'}</td>)}</tr>
              </tbody>
            </table>
          </div>
        ) : (
          <table className="spiegel laengs">
            <thead><tr><th>Punkte</th><th>Note</th><th>Anzahl</th><th>Anteil</th></tr></thead>
            <tbody>
              {sp.stufen.map((s) => (
                <tr key={s.label} className={s.anzahl === 0 ? 'null' : ''}>
                  <th className={s.schwach ? 'schwach' : ''}>{s.label}</th>
                  <td className="sehrklein">{s.wort}</td>
                  <td><strong>{s.anzahl}</strong></td>
                  <td className="sehrklein">{sp.anzahl ? prozent(s.anteil) : '–'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Gruppe>
      <Gruppe>
        <div className="zeile"><div className="label">Durchschnitt</div>
          {sp.schnitt != null ? <strong className="gross-zahl">{dezimal(sp.schnitt)}</strong> : <span className="klein">–</span>}
        </div>
        {sp.schnittGanz != null && (
          <div className="zeile"><div className="label">Durchschnitt aus ganzen Noten<div className="sehrklein">wie auf dem klassischen Notenspiegel (2- zählt als 2, 3+ als 3)</div></div>
            <strong>{dezimal(sp.schnittGanz)}</strong></div>
        )}
        <div className="zeile"><div className="label">{quer ? 'Mangelhaft und ungenügend' : 'Unter 5 Punkten'}</div>
          <span style={sp.schwachAnteil > 33.3 ? { color: 'var(--rot)', fontWeight: 600 } : undefined}>{sp.schwach}{sp.anzahl ? ` (${prozent(sp.schwachAnteil)})` : ''}</span></div>
        {zusatz}
      </Gruppe>
    </>
  )
}

/** Blatt, das beim Tippen auf einen Spaltenkopf aufgeht. */
export function SpiegelBlatt({ titel, untertitel, werte, regeln, zusatz, aktionen }: {
  titel: string; untertitel?: string; werte: number[]; regeln: Rechenregeln; zusatz?: ReactNode; aktionen?: ReactNode
}) {
  const { schliessen } = useBlatt()
  return (
    <Blatt titel={titel} rechts={<button className="knopf flach" onClick={schliessen}>Fertig</button>}>
      {untertitel && <p className="klein" style={{ margin: '0 4px 12px' }}>{untertitel}</p>}
      <SpiegelTabelle werte={werte} regeln={regeln} zusatz={zusatz} />
      <Gruppe>
        <div className="zeile">
          <button className="knopf primaer" disabled={werte.length === 0} onClick={() => {
            void bildKopieren(spiegelBild(titel, untertitel, werte, regeln), `Notenspiegel ${titel}`)
              .then((r) => zeigeHinweis(r === 'kopiert' ? 'Notenspiegel als Bild kopiert – einfach einfügen (⌘V / Strg+V).' : 'Kopieren geht hier nicht – das Bild wurde heruntergeladen.'))
              .catch(() => zeigeHinweis('Bild konnte nicht kopiert werden.'))
          }}>📋 Als Bild kopieren</button>
        </div>
        {aktionen}
      </Gruppe>
    </Blatt>
  )
}

/** Notenspiegel einer Leistung (Klassenarbeit, Test …). */
export function LeistungSpiegel({ id }: { id: string }) {
  const q = useDaten()
  const { oeffnen } = useBlatt()
  const l = q.get<Leistung>(id)
  const lg = q.get<Lerngruppe>(l?.lerngruppeId)
  if (!l || !lg) return <Blatt titel="–"><p>Gelöscht.</p></Blatt>
  const regeln = q.regeln(lg)
  const ein = q.eintraegeZaehlend(l)
  const zaehlende = ein.filter((e) => zaehlt(e.status))
  const werte = zaehlende.map((e) => q.wirksamerWert(e, l, lg)).filter((w): w is number => w != null)
  const punkte = l.art === 'punkte' ? ein.filter((e) => e.status === 'gewertet').map((e) => e.punkte).filter((p): p is number => p != null) : []
  const anzahl = (st: string) => ein.filter((e) => e.status === st).length
  const entsch = anzahl('fehlt'), nf = anzahl('nichtGewertet'), nf6 = anzahl('unentschuldigt')
  const nt = ein.filter((e) => e.status === 'gewertet' && e.nachtermin).length
  const ohne = q.schueler(lg.id).length - ein.length + (l.art === 'help' ? zaehlende.length - werte.length : 0)
  const kuerzel = statusKurz('unentschuldigt', regeln.skala)
  const pSchnitt = punkte.length ? punkte.reduce((a, b) => a + b, 0) / punkte.length : undefined
  return (
    <SpiegelBlatt titel={l.titel} regeln={regeln} werte={werte}
      untertitel={`${l.halbjahr}. Halbjahr · ${kurzDatum(l.datum)}${l.art === 'punkte' ? ` · ${zahlText(l.maxPunkte)} Punkte` : ''}${l.geplant ? ' · geplant' : ''}`}
      zusatz={<>
        {pSchnitt != null && (
          <div className="zeile"><div className="label">Durchschnittliche Punktzahl</div>
            <span>{dezimal(pSchnitt, 1)} von {zahlText(l.maxPunkte)} ({l.maxPunkte > 0 ? prozent((pSchnitt / l.maxPunkte) * 100) : '–'})</span></div>
        )}
        {nf6 > 0 && <div className="zeile"><div className="label">davon {kuerzel} (unentschuldigt)</div><span>{nf6}</span></div>}
        {nt > 0 && <div className="zeile"><div className="label">davon aus Nachtermin</div><span>{nt}</span></div>}
        {(entsch > 0 || nf > 0 || ohne > 0) && (
          <div className="zeile"><div className="label">Nicht im Spiegel</div>
            <span className="klein">{[entsch ? `${entsch} entschuldigt (Nachtermin offen)` : '', nf ? `${nf} NF` : '', ohne ? `${ohne} ohne Eintrag` : ''].filter(Boolean).join(' · ')}</span></div>
        )}
      </>}
      aktionen={<>
        <div className="zeile"><button className="link" onClick={() => oeffnen(<LeistungDetail id={l.id} />)}>{l.peer ? 'Teams, Peer-Punkte und Noten eintragen ›' : `${l.art === 'punkte' ? 'Punkte' : 'Noten'} eintragen und Details ›`}</button></div>
        {l.art === 'raster' && <div className="zeile"><button className="link" onClick={() => oeffnen(<RasterExport leistungId={l.id} />)}>Ausgefüllte Raster als PDF ›</button></div>}
        <div className="zeile"><button className="link" onClick={() => oeffnen(<LeistungFormular lg={lg} hj={l.halbjahr} leistung={l} />)}>Leistung bearbeiten ›</button></div>
      </>} />
  )
}
