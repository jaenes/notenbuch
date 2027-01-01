import { useState } from 'react'
import { store, useDaten } from '../daten/store'
import type { Eintrag, Leistung, Lerngruppe, Schueler } from '../daten/modell'
import { Avatar, Blatt, Gruppe, Note, NotenFeld, Schalter, Schnellwahl, Segment, ZahlFeld, Zeile, useBlatt } from './basis'
import { dezimal, zahlText } from '../kern/notenformat'
import { statusKurz, type Eintragsstatus } from '../kern/rechner'
import { zusaetzeVon } from '../kern/help'
import { HelpEintrag } from './help'
import { RasterEintrag, TeamBilden, TeamNote } from './teams'
import { noteAusTeam, teamsNeuRechnen } from '../daten/rasterbewertung'
import { geordnet } from '../kern/namen'
import { useOrdnung } from './namen'

/** Legt den Eintrag beim ersten Ändern an und entfernt ihn wieder, wenn er komplett leer wird. */
export function eintragSetzen(leistungId: string, schuelerId: string, aenderung: Partial<Eintrag>) {
  const q = store.getSnapshot()
  const alt = q.eintrag(leistungId, schuelerId)
  const neu: Eintrag = {
    ...(alt ?? { typ: 'eintrag', id: '', geaendert: 0, leistungId, schuelerId, status: 'gewertet', kommentar: '' }),
    ...aenderung,
  } as Eintrag
  // Note aus dem Nachtermin wieder gelöscht → zurück auf „entschuldigt, Nachtermin offen“
  if (neu.nachtermin && neu.status === 'gewertet' && neu.wert == null && neu.punkte == null && neu.ueberschreibung == null) {
    aenderung = { ...aenderung, status: 'fehlt', nachtermin: undefined }
    neu.status = 'fehlt'
    neu.nachtermin = undefined
  }
  const leer = neu.status === 'gewertet' && neu.wert == null && neu.punkte == null && neu.ueberschreibung == null && !neu.kommentar && !neu.rasterWahl?.some((w) => w != null) && !neu.rasterNr
    && !neu.versuche?.length && !zusaetzeVon(neu).length
  if (alt && leer) store.loeschen(alt.id)
  else if (alt) store.aendern(alt, aenderung)
  else if (!leer) {
    const { id: _, geaendert: __, ...rest } = neu
    store.anlegen<Eintrag>(rest)
  }
}

export function EintragBlatt({ leistungId, schuelerId }: { leistungId: string; schuelerId: string }) {
  const q = useDaten()
  const { schliessen } = useBlatt()
  const [sid, setSid] = useState(schuelerId)
  const ordnung = useOrdnung()
  const l = q.get<Leistung>(leistungId)
  const lg = q.get<Lerngruppe>(l?.lerngruppeId)
  const s = q.get<Schueler>(sid)
  if (!l || !lg || !s) return <Blatt titel="–"><p>Nicht gefunden.</p></Blatt>
  const liste = geordnet(q.schueler(lg.id), ordnung)
  const i = liste.findIndex((x) => x.id === sid)
  const vor = liste[i - 1]
  const nach = liste[i + 1]
  return (
    <Blatt breit={l.art === 'raster'}
      titel={<span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}><Avatar s={s} groesse={26} /><span>{s.vorname} {s.nachname}<br /><span className="sehrklein">{l.titel}</span></span></span>}
      links={<span style={{ display: 'flex' }}>
        <button className="symbol" disabled={!vor} onClick={() => vor && setSid(vor.id)} aria-label="Vorherige">↑</button>
        <button className="symbol" disabled={!nach} onClick={() => nach && setSid(nach.id)} aria-label="Nächste">↓</button>
      </span>}
      rechts={<button className="knopf flach" onClick={schliessen}>Fertig</button>}>
      <EintragEditor key={sid} l={l} lg={lg} s={s} />
      {nach && <div style={{ marginTop: 16 }}><button className="knopf" style={{ width: '100%' }} onClick={() => setSid(nach.id)}>Weiter zu {nach.vorname} {nach.nachname} ↓</button></div>}
    </Blatt>
  )
}

const STATUS_HILFE: Record<Eintragsstatus, (nf6: string) => string | undefined> = {
  gewertet: () => undefined,
  fehlt: () => 'Entschuldigt gefehlt: zählt nicht und steht unter „Anstehend“, bis die Note aus dem Nachtermin eingetragen ist.',
  unentschuldigt: (nf6) => `Unentschuldigt gefehlt: ${nf6} – zählt als ${nf6 === 'NF6' ? 'Note 6' : '0 Punkte'} in den Schnitt.`,
  nichtGewertet: () => 'NF – nicht feststellbar (entschuldigt, Nachtermin nicht möglich): zählt nicht in den Schnitt.',
}

export function EintragEditor({ l, lg, s }: { l: Leistung; lg: Lerngruppe; s: Schueler }) {
  const q = useDaten()
  const regeln = q.regeln(lg)
  const e = q.eintrag(l.id, s.id)
  const status = e?.status ?? 'gewertet'
  const setze = (a: Partial<Eintrag>) => eintragSetzen(l.id, s.id, a)
  const [ntModus, setNtModus] = useState(false)
  const zeigeNote = status === 'gewertet' || (status === 'fehlt' && ntModus)
  /** Note/Punkte setzen; bei Entschuldigten wird daraus die Note aus dem Nachtermin */
  const setzeNote = (a: Partial<Eintrag>) => {
    const hatWert = a.wert != null || a.punkte != null
    setze(status === 'fehlt' ? (hatWert ? { ...a, status: 'gewertet', nachtermin: true } : a) : a)
    if (hatWert) setNtModus(false)
  }
  const berechnet = e ? q.berechneterWert(e, l, lg) : undefined
  return (
    <>
      <Gruppe unter={l.art === 'help' && status === 'fehlt' ? 'Entschuldigt: Der Plan zählt für diesen Schüler nicht, bis du wieder auf „Bewerten“ stellst.' : STATUS_HILFE[status](statusKurz('unentschuldigt', regeln.skala))}>
        <div style={{ padding: 10 }}>
          <Segment breit wert={status} setze={(st: Eintragsstatus) => { setze({ status: st, nachtermin: undefined }); if (st === 'gewertet') teamsNeuRechnen(l.id, s.id) }}
            werte={[['gewertet', l.art === 'help' ? 'Bewerten' : 'Note'], ['fehlt', 'Entschuldigt'], ['unentschuldigt', statusKurz('unentschuldigt', regeln.skala)], ['nichtGewertet', 'NF']]} />
        </div>
      </Gruppe>
      {status === 'fehlt' && l.art !== 'help' && (
        <Gruppe titel="Nachtermin">
          {!ntModus && <div className="zeile"><button className="knopf primaer" onClick={() => setNtModus(true)}>
            {l.art === 'punkte' ? 'Punkte' : l.art === 'raster' ? 'Bewertung' : 'Note'} aus dem Nachtermin eintragen</button></div>}
          <div className="zeile"><button className="link" onClick={() => setze({ status: 'nichtGewertet' })}>Nachtermin nicht möglich → NF (nicht feststellbar)</button></div>
        </Gruppe>
      )}
      {status === 'gewertet' && e?.nachtermin && (
        <Gruppe unter="Wird die Note gelöscht, steht der Eintrag wieder auf „entschuldigt, Nachtermin offen“.">
          <Schalter label="Note aus dem Nachtermin" wert setze={(an) => !an && setze({ nachtermin: undefined })} />
        </Gruppe>
      )}
      {l.art === 'help' ? (status === 'gewertet' && <HelpEintrag l={l} lg={lg} s={s} />) : zeigeNote && l.art === 'raster' && l.raster ? (
        <RasterEintrag l={l} lg={lg} s={s} nachtermin={status === 'fehlt'} fertig={() => setNtModus(false)} />
      ) : zeigeNote && status === 'gewertet' && noteAusTeam(l, s.id, e) ? <TeamNote l={l} lg={lg} s={s} /> : zeigeNote && (l.art === 'note' ? (
        <Gruppe titel={status === 'fehlt' ? 'Note aus dem Nachtermin' : 'Note'}>
          <Schnellwahl regeln={regeln} gewaehlt={e?.wert} waehle={(w) => setzeNote({ wert: e?.wert != null && Math.abs(e.wert - w) < 1e-6 ? undefined : w })} />
          <Zeile label="Freie Eingabe"><NotenFeld regeln={regeln} wert={e?.wert} setze={(w) => setzeNote({ wert: w })} platzhalter={regeln.skala === 'note1bis6' ? 'z. B. 2,3' : '0–15'} /></Zeile>
          {l.peer && status === 'gewertet' && !e?.nachtermin && <TeamBilden l={l} lg={lg} s={s} />}
        </Gruppe>
      ) : (
        <Gruppe titel={status === 'fehlt' ? 'Punkte aus dem Nachtermin' : 'Punkte'} unter={e?.punkte != null && e.punkte > l.maxPunkte ? `Mehr als ${zahlText(l.maxPunkte)} Punkte – es wird mit ${zahlText(l.maxPunkte)} gerechnet.` : undefined}>
          <Zeile label="Erreichte Punkte"><ZahlFeld autoFocus wert={e?.punkte} setze={(p) => setzeNote({ punkte: p })} platzhalter={`von ${zahlText(l.maxPunkte)}`} /></Zeile>
          <Zeile label="Berechnete Note"><Note wert={berechnet} regeln={regeln} /></Zeile>
          {e?.punkte != null && l.maxPunkte > 0 && <Zeile label="Prozent"><span className="klein">{dezimal((Math.min(e.punkte, l.maxPunkte) / l.maxPunkte) * 100, 1)} %</span></Zeile>}
        </Gruppe>
      ))}
      {status === 'gewertet' && (
        <Gruppe unter="Die überschriebene Note zählt statt der berechneten und wird in der Tabelle mit ✎ markiert.">
          <Schalter label="Note von Hand überschreiben" wert={e?.ueberschreibung != null}
            setze={(an) => setze({ ueberschreibung: an ? (berechnet ?? (regeln.skala === 'note1bis6' ? 3 : 8)) : undefined })} />
          {e?.ueberschreibung != null && <Schnellwahl regeln={regeln} gewaehlt={e.ueberschreibung} waehle={(w) => setze({ ueberschreibung: w })} />}
        </Gruppe>
      )}
      <Gruppe titel="Kommentar">
        <Zeile><textarea value={e?.kommentar ?? ''} rows={2} placeholder="z. B. Beobachtung, Absprache …" onChange={(ev) => setze({ kommentar: ev.target.value })} /></Zeile>
      </Gruppe>
    </>
  )
}
