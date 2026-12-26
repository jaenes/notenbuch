import { useState } from 'react'
import { store, useDaten } from '../daten/store'
import type { Schluesselvorlage } from '../daten/modell'
import { Blatt, Gruppe, ZahlFeld, Zeile, bestaetigen, useBlatt } from './basis'
import { parseNote, skalaName, standardRegeln, zahlText, type Notenskala, type Rechenregeln } from '../kern/notenformat'
import { RUNDUNG_NAME, mindestpunkte, sortiert, type Notenschluessel, type Rundung } from '../kern/schluessel'
import type { Vorlage, VorlageStufe } from '../kern/vorlagen'

// ---------- Tabelle wie im Bewertungsschlüssel: Note | % | rechn. Grenze | Grenze ----------

export function SchluesselTabelle({ s, gesamt, rundung, regeln, setze, anzeigeNote }: {
  s: Notenschluessel
  gesamt: number
  rundung: Rundung
  regeln: Rechenregeln
  /** wenn gesetzt: Prozent und Punktgrenzen sind änderbar */
  setze?: (s: Notenschluessel) => void
  anzeigeNote: (wert: number) => string
}) {
  const reihen = sortiert(s)
  const mp = gesamt > 0 ? mindestpunkte(reihen, gesamt, rundung) : []
  const aendern = (i: number, a: Partial<Notenschluessel[number]>) => {
    if (!setze) return
    const ziel = reihen[i]
    setze(s.map((x) => (x === ziel ? { ...x, ...a } : x)))
  }
  const vonHand = reihen.some((x) => x.abPunkte != null)
  return (
    <div className="schluessel-wrap">
      <table className="schluessel">
        <thead>
          <tr><th>{regeln.skala === 'punkte15' ? 'Punkte' : 'Note'}</th><th>% Grenze</th>{gesamt > 0 && <><th>rechn. Grenze</th><th>Grenze</th></>}</tr>
        </thead>
        <tbody>
          {reihen.map((x, i) => (
            <tr key={i}>
              <th>{anzeigeNote(x.wert)}</th>
              <td>{setze
                ? <ZahlFeld wert={x.abProzent} setze={(p) => p != null && p >= 0 && p <= 100 && aendern(i, { abProzent: p })} className="zahl" />
                : `${zahlText(x.abProzent)} %`}</td>
              {gesamt > 0 && <>
                <td className="klein">{zahlText(Math.round(mp[i].rechnerisch * 100) / 100)}</td>
                <td className={mp[i].vonHand ? 'von-hand' : ''}>{setze
                  ? <ZahlFeld wert={mp[i].abPunkte} setze={(p) => aendern(i, { abPunkte: p == null ? undefined : p })} className="zahl" />
                  : zahlText(mp[i].abPunkte)}</td>
              </>}
            </tr>
          ))}
        </tbody>
      </table>
      <div className="sehrklein" style={{ padding: '6px 4px 0' }}>
        Grenzen {RUNDUNG_NAME[rundung]}. Eine Stufe gilt ab der Grenze (einschließlich).
        {setze && gesamt > 0 && ' Eine Punktgrenze kannst du auch direkt von Hand setzen (blau markiert).'}
        {setze && vonHand && <> {' '}<button className="link sehrklein" onClick={() => setze!(s.map(({ abPunkte: _, ...x }) => x))}>Hand-Grenzen zurücksetzen</button></>}
      </div>
    </div>
  )
}

// ---------- Auswahl einer Vorlage ----------

export function VorlagenAuswahl({ skala, aktuell, waehle }: { skala: Notenskala; aktuell?: Vorlage; waehle: (v: Vorlage) => void }) {
  const q = useDaten()
  const liste = q.vorlagen(skala)
  return (
    <select value={aktuell?.id ?? ''} onChange={(e) => { const v = liste.find((x) => x.id === e.target.value); if (v) waehle(v) }}>
      {!aktuell && <option value="">eigener / angepasst</option>}
      {liste.map((v) => <option key={v.id} value={v.id}>{v.name}{v.fest ? '' : ' (eigene)'}</option>)}
    </select>
  )
}

// ---------- Verwaltung der Vorlagen ----------

export function VorlagenBlatt() {
  const q = useDaten()
  const { oeffnen, schliessen } = useBlatt()
  const alle = q.vorlagen()
  const zeile = (v: Vorlage) => (
    <div key={v.id} className="zeile klickbar" onClick={() => oeffnen(<VorlageEditor vorlage={v} />)}>
      <div className="label"><strong>{v.name}</strong>
        <div className="sehrklein">{skalaName[v.skala]} · {v.stufen.length} Stufen · beste ab {zahlText(Math.max(...v.stufen.map((x) => x.abProzent)))} % · {RUNDUNG_NAME[v.rundung]}</div></div>
      <span className="klein">›</span>
    </div>
  )
  return (
    <Blatt titel="Notenschlüssel" rechts={<button className="knopf flach" onClick={schliessen}>Fertig</button>}>
      <Gruppe titel="Mitgeliefert">{alle.filter((v) => v.fest).map(zeile)}</Gruppe>
      <Gruppe titel="Eigene" unter="Eigene Vorlagen werden mit deinen Geräten synchronisiert. Zuweisen kannst du sie pro Lerngruppe (Einstellungen → Notenschlüssel) oder pro Leistung.">
        {alle.filter((v) => !v.fest).map(zeile)}
        <div className="zeile"><button className="link" onClick={() => oeffnen(<VorlageEditor neu="note1bis6" />)}>＋ Neuer Schlüssel (Noten 1–6)</button></div>
        <div className="zeile"><button className="link" onClick={() => oeffnen(<VorlageEditor neu="punkte15" />)}>＋ Neuer Schlüssel (Punkte 0–15)</button></div>
      </Gruppe>
    </Blatt>
  )
}

const LEER: Record<Notenskala, VorlageStufe[]> = {
  note1bis6: [['1', 85], ['2', 70], ['3', 55], ['4', 40], ['5', 20], ['6', 0]].map(([note, abProzent]) => ({ note: String(note), abProzent: Number(abProzent) })),
  punkte15: Array.from({ length: 16 }, (_, i) => ({ note: String(15 - i), abProzent: [95, 90, 85, 80, 75, 70, 65, 60, 55, 50, 45, 40, 33, 27, 20, 0][i] })),
}

export function VorlageEditor({ vorlage, neu }: { vorlage?: Vorlage; neu?: Notenskala }) {
  const { schliessen, oeffnen } = useBlatt()
  const skala: Notenskala = vorlage?.skala ?? neu ?? 'note1bis6'
  const regeln: Rechenregeln = { ...standardRegeln, skala }
  const fest = !!vorlage?.fest
  /** bestehende eigene Vorlage (nicht Kopie, nicht neu) */
  const vorhanden = !!vorlage && !fest && !!vorlage.id
  const [name, setName] = useState(vorlage?.name ?? '')
  const [rundung, setRundung] = useState<Rundung>(vorlage?.rundung ?? 'halb')
  const [stufen, setStufen] = useState<VorlageStufe[]>(vorlage?.stufen ?? LEER[skala])
  const [probe, setProbe] = useState<number | undefined>(31)
  const ungueltig = stufen.filter((x) => parseNote(x.note, regeln) == null)
  const doppelt = new Set(stufen.map((x) => x.note)).size !== stufen.length
  const ok = !fest && name.trim() && !ungueltig.length && !doppelt && stufen.length >= 2

  const sichern = () => {
    const daten = { name: name.trim(), skala, rundung, stufen: [...stufen].sort((a, b) => b.abProzent - a.abProzent) }
    if (vorhanden) store.aendern(store.getSnapshot().get<Schluesselvorlage>(vorlage!.id)!, daten)
    else store.anlegen<Schluesselvorlage>({ typ: 'schluesselvorlage', ...daten })
    schliessen()
  }
  const setzeS = (i: number, a: Partial<VorlageStufe>) => setStufen(stufen.map((x, j) => (j === i ? { ...x, ...a } : x)))
  const vorschau: Notenschluessel = stufen.map((x) => ({ wert: parseNote(x.note, regeln) ?? NaN, abProzent: x.abProzent })).filter((x) => !Number.isNaN(x.wert))
  const anz = (w: number) => stufen.find((x) => parseNote(x.note, regeln) === w)?.note ?? zahlText(w)

  return (
    <Blatt titel={fest ? vorlage!.name : vorhanden ? 'Schlüssel bearbeiten' : 'Neuer Notenschlüssel'}
      links={<button className="knopf flach" onClick={schliessen}>{fest ? 'Zurück' : 'Abbrechen'}</button>}
      rechts={fest ? undefined : <button className="knopf flach" disabled={!ok} onClick={sichern}>Sichern</button>}>
      {fest && (
        <Gruppe unter="Mitgelieferte Schlüssel kannst du nicht ändern – kopiere ihn und passe die Kopie an.">
          <div className="zeile"><button className="knopf primaer" onClick={() => { schliessen(); oeffnen(<VorlageEditor vorlage={{ ...vorlage!, id: '', fest: false, name: `${vorlage!.name} (Kopie)` }} />) }}>Als eigenen Schlüssel kopieren</button></div>
        </Gruppe>
      )}
      {!fest && (
        <Gruppe>
          <Zeile><input className="links" autoFocus={!vorhanden} value={name} onChange={(e) => setName(e.target.value)} placeholder="Name, z. B. BF Mathe" /></Zeile>
          <Zeile label="Skala"><span className="klein">{skalaName[skala]}</span></Zeile>
          <Zeile label="Punktgrenzen">
            <select value={rundung} onChange={(e) => setRundung(e.target.value as Rundung)}>
              {(Object.keys(RUNDUNG_NAME) as Rundung[]).map((r) => <option key={r} value={r}>{RUNDUNG_NAME[r]}</option>)}
            </select>
          </Zeile>
        </Gruppe>
      )}
      {!fest && (
        <Gruppe titel="Stufen" unter={skala === 'note1bis6' ? 'Note als „1+“, „2“, „2-“ … eintragen. Die unterste Stufe (z. B. 6) beginnt bei 0 %.' : 'Notenpunkte 15 … 0. Die unterste Stufe beginnt bei 0 %.'}>
          {stufen.map((x, i) => (
            <div key={i} className="zeile">
              <input className={'feld' + (parseNote(x.note, regeln) == null ? ' ungueltig' : '')} style={{ width: 60 }} value={x.note} onChange={(e) => setzeS(i, { note: e.target.value.trim() })} aria-label="Note" />
              <span className="klein" style={{ flex: 1 }}>ab</span>
              <ZahlFeld wert={x.abProzent} setze={(p) => p != null && setzeS(i, { abProzent: p })} className="zahl" />
              <span className="klein">%</span>
              <button className="symbol" style={{ color: 'var(--rot)' }} aria-label="Stufe entfernen" onClick={() => setStufen(stufen.filter((_, j) => j !== i))}>✕</button>
            </div>
          ))}
          <div className="zeile"><button className="link" onClick={() => setStufen([...stufen, { note: '', abProzent: 0 }])}>＋ Stufe</button></div>
          {doppelt && <div className="zeile"><span className="sehrklein" style={{ color: 'var(--rot)' }}>Eine Note kommt doppelt vor.</span></div>}
        </Gruppe>
      )}
      <Gruppe titel="Probe" unter="So sehen die Grenzen bei dieser Gesamtpunktzahl aus.">
        <Zeile label="Punktzahl"><ZahlFeld wert={probe} setze={setProbe} className="zahl" /></Zeile>
        <SchluesselTabelle s={vorschau} gesamt={probe ?? 0} rundung={fest ? vorlage!.rundung : rundung} regeln={regeln} anzeigeNote={anz} />
      </Gruppe>
      {vorhanden && (
        <Gruppe>
          <Zeile><button className="link" style={{ color: 'var(--rot)' }} onClick={() => {
            if (bestaetigen(`Schlüssel „${vorlage.name}“ löschen? Bereits angelegte Leistungen behalten ihren Schlüssel.`)) { store.loeschen(vorlage.id); schliessen() }
          }}>Schlüssel löschen</button></Zeile>
        </Gruppe>
      )}
    </Blatt>
  )
}
