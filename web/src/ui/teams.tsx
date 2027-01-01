// Raster-Bewertung je Schüler (mit Rasterwahl) und Teams: Teamkriterien einmal für alle, Einzelkriterien je Person.

import { useState } from 'react'
import { store, useDaten } from '../daten/store'
import type { Eintrag, Leistung, Lerngruppe, Schueler } from '../daten/modell'
import { Blatt, Gruppe, Note, NotenFeld, Schnellwahl, Zeile, bestaetigen, useBlatt } from './basis'
import { RasterBewertung, RasterErgebnis, RasterTabelle } from './raster'
import { PeerHilfeLink, PeerVerteilung } from './peer'
import { PeerZettelExport, RasterExport } from './pdfexport'
import { hatRaster } from '../daten/notenblatt'
import { GewichtungZeile, RasterGewichtungBlatt } from './rastergewichtung'
import { anteile, ebeneVon, mitTeilnoten, offeneKriterien, rasterNote, type RasterTeam } from '../kern/raster'
import { dezimal, zahlText, type Notenskala } from '../kern/notenformat'
import { neuesTeam, noteVon, peerStandVon, peerVon, rechenwegVon, rasterHinzufuegen, rasterListe, schuelerRasterSetzen, teamLoeschen, teamSpeichern, teamVon, wirksam } from '../daten/rasterbewertung'

const peerZeile = (l: Leistung, sid: string, e: Eintrag | undefined, skala: Notenskala) => {
  const p = peerVon(l, sid, skala)
  return p ? [`Peer-Bewertung: ${zahlText(p.eigene)} Punkte, gleich verteilt wären es ${zahlText(p.soll)}.`, ...(rechenwegVon(l, sid, e, skala) ?? [])] : []
}

/** Rasterauswahl: Raster der Spalte oder ein weiteres aus den Vorlagen */
function RasterWahlFeld({ l, nr, setze, gesperrt }: { l: Leistung; nr: number; setze: (nr: number) => void; gesperrt?: boolean }) {
  const q = useDaten()
  const liste = rasterListe(l)
  const vorlagen = q.rastervorlagen().filter((v) => !liste.some((r) => r.name === v.name))
  return (
    <select value={String(nr)} disabled={gesperrt} onChange={(e) => {
      const v = e.target.value
      if (v.startsWith('v:')) {
        const t = vorlagen.find((x) => x.id === v.slice(2))
        if (t) setze(rasterHinzufuegen(l, { name: t.name, quelle: t.quelle, methodeId: t.methodeId, bereiche: t.bereiche, kriterien: t.kriterien }))
      } else setze(Number(v))
    }}>
      <optgroup label="In dieser Spalte">
        {liste.map((r, i) => <option key={i} value={i}>{r.name}{i === 0 ? ' (Standard)' : ''}</option>)}
      </optgroup>
      {vorlagen.length > 0 && <optgroup label="Anderes Raster hinzufügen">
        {vorlagen.map((v) => <option key={v.id} value={`v:${v.id}`}>{v.name}</option>)}
      </optgroup>}
    </select>
  )
}

/** Im Eintragsblatt: Raster wählen, Team anzeigen, Kriterien anklicken */
export function RasterEintrag({ l, lg, s, nachtermin, fertig }: { l: Leistung; lg: Lerngruppe; s: Schueler; nachtermin: boolean; fertig: () => void }) {
  const q = useDaten()
  const { oeffnen } = useBlatt()
  const regeln = q.regeln(lg)
  const e = q.eintrag(l.id, s.id)
  const w = wirksam(l, s.id, e)
  const extra = nachtermin ? { status: 'gewertet' as const, nachtermin: true } : {}
  const teilnoten = mitTeilnoten(w.r)
  const hatEinzeln = w.r.kriterien.some((k) => ebeneVon(k) === 'einzeln')
  return (
    <>
      <Gruppe titel={nachtermin ? 'Bewertung aus dem Nachtermin' : 'Raster'}
        unter={w.team ? `Im ${w.team.name} mit ${w.team.mitglieder.filter((m) => m !== s.id).map((m) => q.get<Schueler>(m)?.vorname).join(', ') || 'niemandem'}: Teamkriterien kommen vom Team (blass). ${hatEinzeln ? 'Einzelkriterien bewertest du hier. ' : ''}Ein Klick auf eine andere Stufe bewertet diesen Schüler abweichend.` : undefined}>
        {!teilnoten && <Zeile label="Raster">
          <RasterWahlFeld l={l} nr={w.nr} gesperrt={!!w.team} setze={(nr) => {
            if (nr === w.nr) return
            if (e?.rasterWahl?.some((x) => x != null) && !bestaetigen('Anderes Raster wählen? Die bisherige Auswahl dieses Schülers wird verworfen.')) return
            schuelerRasterSetzen(store.getSnapshot().get<Leistung>(l.id)!, lg, s.id, { rasterNr: nr, wahl: [], punkte: [] })
          }} />
        </Zeile>}
        <GewichtungZeile leistungId={l.id} r={w.r} nr={w.nr} />
        {hatRaster(q, l, s) && <Zeile label="Ausgefülltes Raster"><button className="link" onClick={() => oeffnen(<RasterExport leistungId={l.id} schuelerId={s.id} />)}>Als PDF ›</button></Zeile>}
        {!teilnoten && <Zeile label="Team">
          {w.team
            ? <button className="link" onClick={() => oeffnen(<TeamBlatt leistungId={l.id} teamId={w.team!.id} />)}>👥 {w.team.name} ›</button>
            : <TeamBildenKnopf l={l} lg={lg} s={s} nr={w.nr} />}
        </Zeile>}
      </Gruppe>
      <RasterBewertung r={w.r} wahl={e?.rasterWahl ?? []} punkte={e?.rasterPunkte ?? []} skala={regeln.skala} regeln={regeln} anzeige={w}
        note={noteVon(l, s.id, e, regeln.skala)} zusatz={peerZeile(l, s.id, e, regeln.skala)}
        setze={(wahl, punkte) => { schuelerRasterSetzen(l, lg, s.id, { wahl, punkte: regeln.skala === 'punkte15' ? punkte : teilnoten ? punkte.map((p, i) => (w.r.kriterien[i]?.frei ? p : null)) : [] }, extra); fertig() }} />
      <div className="raster-fuss">{w.team ? 'Einzelkriterien für diese Person anklicken. Teamwerte sind blass hinterlegt – ein Klick auf eine andere Stufe bewertet sie für diese Person abweichend.' : 'Pro Zeile die zutreffende Stufe anklicken. Erneuter Klick nimmt die Wahl zurück.'}</div>
    </>
  )
}

function MitgliederWahl({ l, lg, team, setze }: { l: Leistung; lg: Lerngruppe; team: RasterTeam; setze: (mitglieder: string[]) => void }) {
  const q = useDaten()
  return (
    <div className="team-chips karte-flach">
      {q.schueler(lg.id).map((s) => {
        const drin = team.mitglieder.includes(s.id)
        const anderes = !drin ? teamVon(l, s.id) : undefined
        return (
          <button key={s.id} className={'team-chip' + (drin ? ' an' : '') + (anderes ? ' woanders' : '')} title={anderes ? `bisher in ${anderes.name}` : undefined}
            onClick={() => setze(drin ? team.mitglieder.filter((m) => m !== s.id) : [...team.mitglieder, s.id])}>
            {s.vorname} {s.nachname}{anderes && <span className="sehrklein"> · {anderes.name}</span>}
          </button>
        )
      })}
    </div>
  )
}

export function TeamBlatt(props: { leistungId: string; teamId?: string }) {
  return useDaten().get<Leistung>(props.leistungId)?.art === 'note' ? <NotenTeamBlatt {...props} /> : <RasterTeamBlatt {...props} />
}

/** Team einer Leistung ohne Raster: Gruppennote und Peer-Bewertung */
function NotenTeamBlatt({ leistungId, teamId }: { leistungId: string; teamId?: string }) {
  const q = useDaten()
  const { schliessen } = useBlatt()
  const l = q.get<Leistung>(leistungId)
  const lg = q.get<Lerngruppe>(l?.lerngruppeId)
  const [id] = useState(() => teamId ?? (l ? neuesTeam(l).id : ''))
  const [mitgliederOffen, setMitgliederOffen] = useState(() => (l?.teams?.find((t) => t.id === teamId)?.mitglieder.length ?? 0) < 2)
  if (!l || !lg) return <Blatt titel="–"><p>Nicht gefunden.</p></Blatt>
  const regeln = q.regeln(lg)
  const team: RasterTeam = l.teams?.find((t) => t.id === id) ?? { ...neuesTeam(l), id }
  const speichern = (a: Partial<RasterTeam>) => teamSpeichern(q.get<Leistung>(l.id)!, lg, { ...team, ...a })
  return (
    <Blatt titel={`👥 ${team.name}`} links={<button className="knopf flach" onClick={schliessen}>Fertig</button>}>
      <div className="bew-kopf">
        <input className="feld" value={team.name} onChange={(e) => speichern({ name: e.target.value })} placeholder="Teamname" style={{ width: 160 }} />
        <button className="knopf" onClick={() => setMitgliederOffen(!mitgliederOffen)}>{mitgliederOffen ? 'Mitglieder fertig' : 'Mitglieder bearbeiten'}</button>
        <span style={{ flex: 1 }} />
        <button className="knopf gefahr" onClick={() => {
          if (bestaetigen(`${team.name} auflösen? Gruppennote, Peer-Punkte und die daraus berechneten Noten gehen verloren.`)) { teamLoeschen(l, lg, team.id); schliessen() }
        }}>Team auflösen</button>
      </div>
      {mitgliederOffen ? <MitgliederWahl l={l} lg={lg} team={team} setze={(mitglieder) => speichern({ mitglieder })} />
        : <p className="klein" style={{ margin: '0 4px 12px' }}>{team.mitglieder.map((m) => q.get<Schueler>(m)).filter(Boolean).map((s) => `${s!.vorname} ${s!.nachname}`).join(', ') || 'Noch niemand im Team'}</p>}
      {team.mitglieder.length > 0 && <>
        <Gruppe titel="Gruppennote">
          <Schnellwahl regeln={regeln} gewaehlt={team.gruppennote} waehle={(w) => speichern({ gruppennote: team.gruppennote != null && Math.abs(team.gruppennote - w) < 1e-6 ? undefined : w })} />
          <Zeile label="Freie Eingabe"><NotenFeld regeln={regeln} wert={team.gruppennote} setze={(w) => speichern({ gruppennote: w })} platzhalter={regeln.skala === 'note1bis6' ? 'z. B. 2,3' : '0–15'} /></Zeile>
        </Gruppe>
        <PeerVerteilung l={l} lg={lg} team={team} speichern={speichern} />
      </>}
    </Blatt>
  )
}

/** Team bewerten wie in der Methodenbox: Reiter „👥 Team“ und je Mitglied */
function RasterTeamBlatt({ leistungId, teamId }: { leistungId: string; teamId?: string }) {
  const q = useDaten()
  const { schliessen, oeffnen } = useBlatt()
  const l = q.get<Leistung>(leistungId)
  const lg = q.get<Lerngruppe>(l?.lerngruppeId)
  const [id] = useState(() => teamId ?? (l ? neuesTeam(l).id : ''))
  const [reiter, setReiter] = useState<string>('team')
  const [mitgliederOffen, setMitgliederOffen] = useState(!teamId)
  if (!l || !lg) return <Blatt titel="–"><p>Nicht gefunden.</p></Blatt>
  const regeln = q.regeln(lg)
  const skala = regeln.skala
  const team: RasterTeam = l.teams?.find((t) => t.id === id) ?? { ...neuesTeam(l), id }
  const r = rasterListe(l)[team.rasterNr] ?? l.raster!
  const speichern = (a: Partial<RasterTeam>) => teamSpeichern(q.get<Leistung>(l.id)!, lg, { ...team, ...a })
  const a = anteile(r)
  const anteilTeam = r.kriterien.reduce((sum, k, i) => sum + (ebeneVon(k) === 'gruppe' ? a[i] : 0), 0)
  const teamOffen = offeneKriterien(r, team.wahl, 'gruppe')
  const person = (sid: string) => {
    const e = q.eintrag(l.id, sid)
    const w = wirksam(l, sid, e)
    const nur = (eb: 'gruppe' | 'einzeln') => rasterNote(r, w.wahl.map((x, i) => (ebeneVon(r.kriterien[i]) === eb ? x : null)), skala, w.punkte)
    return { e, w, note: e && e.status !== 'gewertet' ? undefined : noteVon(l, sid, e, skala), offen: offeneKriterien(r, w.wahl),
      abw: w.art.filter((x) => x === 'abweichend').length, nG: nur('gruppe'), nE: nur('einzeln') }
  }
  const nt = (n?: number) => (n == null ? '–' : skala === 'punkte15' ? String(Math.round(n)) : n.toFixed(2).replace('.', ','))
  const aktiv = reiter !== 'team' && team.mitglieder.includes(reiter) ? reiter : 'team'
  const sAktiv = aktiv !== 'team' ? q.get<Schueler>(aktiv) : undefined
  const pAktiv = aktiv !== 'team' ? person(aktiv) : undefined

  return (
    <Blatt breit titel={`👥 ${team.name}`} links={<button className="knopf flach" onClick={schliessen}>Fertig</button>}>
      <div className="bew-kopf">
        <input className="feld" value={team.name} onChange={(e) => speichern({ name: e.target.value })} placeholder="Teamname" style={{ width: 160 }} />
        <RasterWahlFeld l={l} nr={team.rasterNr} setze={(nr) => {
          if (nr !== team.rasterNr && team.wahl.some((x) => x != null) && !bestaetigen('Anderes Raster für das Team? Die bisherigen Teamwerte werden verworfen.')) return
          speichern({ rasterNr: nr, wahl: [], punkte: [] })
        }} />
        <button className="knopf" onClick={() => oeffnen(<RasterGewichtungBlatt leistungId={l.id} nr={team.rasterNr} />)}>Gewichtung anpassen</button>
        <button className="knopf" onClick={() => setMitgliederOffen(!mitgliederOffen)}>{mitgliederOffen ? 'Mitglieder fertig' : 'Mitglieder bearbeiten'}</button>
        <span style={{ flex: 1 }} />
        <button className="knopf gefahr" onClick={() => {
          if (bestaetigen(`${team.name} auflösen? Die Teamwerte gehen verloren, eigene Bewertungen der Mitglieder bleiben.`)) { teamLoeschen(l, lg, team.id); schliessen() }
        }}>Team auflösen</button>
      </div>
      {mitgliederOffen && <MitgliederWahl l={l} lg={lg} team={team} setze={(mitglieder) => speichern({ mitglieder })} />}
      <div className="segment bew-reiter">
        <button className={aktiv === 'team' ? 'an' : ''} onClick={() => setReiter('team')}>👥 Team</button>
        {team.mitglieder.map((sid) => { const s = q.get<Schueler>(sid); return s && <button key={sid} className={aktiv === sid ? 'an' : ''} onClick={() => setReiter(sid)}>{s.vorname} {s.nachname}<small>{nt(person(sid).note)}</small></button> })}
      </div>
      {aktiv === 'team' ? (
        <>
          <RasterErgebnis titel="Teamkriterien" note={rasterNote(r, r.kriterien.map((k, i) => (ebeneVon(k) === 'gruppe' ? team.wahl[i] ?? null : null)), skala, team.punkte)} skala={skala}
            zeilen={[teamOffen ? `Noch ${teamOffen} ${teamOffen > 1 ? 'Teamkriterien' : 'Teamkriterium'} offen` : 'Alle Teamkriterien bewertet',
              `Zählt mit ${dezimal(anteilTeam, 0)} % in die Note jeder Person. Die Einzelkriterien (${dezimal(100 - anteilTeam, 0)} %) bewertest du in den Reitern der Schüler.`]}
            zuruecksetzen={team.wahl.some((x) => x != null) ? () => speichern({ wahl: [], punkte: [] }) : undefined} />
          <RasterTabelle r={r} wahl={team.wahl} punkte={team.punkte} skala={skala} nur="gruppe" setze={(wahl, punkte) => speichern({ wahl, punkte })} />
          <div className="raster-fuss">Hier nur die Teamkriterien anklicken – sie gelten für alle Mitglieder. Ausgegraute Zeilen werden einzeln bewertet.</div>
          <PeerVerteilung l={l} lg={lg} team={team} speichern={speichern} />
          {team.mitglieder.length > 0 && (
            <Gruppe titel="Übersicht">
              <div style={{ padding: '6px 10px' }}>
                <table className="liste"><thead><tr><th>Name</th><th>{skala === 'punkte15' ? 'Punkte' : 'Note'}</th><th>Offen</th><th>Abweichend</th></tr></thead>
                  <tbody>{team.mitglieder.map((sid) => { const s = q.get<Schueler>(sid); const p = person(sid); return s && (
                    <tr key={sid}><td><button className="link" onClick={() => setReiter(sid)}>{s.vorname} {s.nachname}</button></td><td><b>{nt(p.note)}</b></td><td>{p.offen || '–'}</td><td>{p.abw || '–'}</td></tr>) })}</tbody></table>
              </div>
            </Gruppe>
          )}
        </>
      ) : sAktiv && pAktiv && (
        pAktiv.e && pAktiv.e.status !== 'gewertet'
          ? <Gruppe><div className="zeile"><span className="klein">{sAktiv.vorname} fehlt ({pAktiv.e.status === 'fehlt' ? 'entschuldigt' : pAktiv.e.status === 'unentschuldigt' ? 'unentschuldigt' : 'NF'}) – das änderst du im Eintrag des Schülers.</span></div></Gruppe>
          : <>
            <RasterErgebnis titel={`${skala === 'punkte15' ? 'Punkte' : 'Note'} für ${sAktiv.vorname} ${sAktiv.nachname}`} note={pAktiv.note} skala={skala}
              zeilen={[pAktiv.offen ? `Noch ${pAktiv.offen} ${pAktiv.offen > 1 ? 'Kriterien' : 'Kriterium'} offen` : 'Alle Kriterien bewertet',
                `Teamkriterien ${dezimal(anteilTeam, 0)} %: ${nt(pAktiv.nG)} · Einzelkriterien ${dezimal(100 - anteilTeam, 0)} %: ${nt(pAktiv.nE)}.`, ...peerZeile(l, aktiv, pAktiv.e, skala)]}
              zuruecksetzen={pAktiv.e?.rasterWahl?.some((x) => x != null) ? () => schuelerRasterSetzen(l, lg, aktiv, { wahl: [], punkte: [] }) : undefined} />
            <RasterTabelle r={r} wahl={pAktiv.e?.rasterWahl ?? []} punkte={pAktiv.e?.rasterPunkte ?? []} skala={skala} anzeige={pAktiv.w}
              setze={(wahl, punkte) => schuelerRasterSetzen(l, lg, aktiv, { wahl, punkte })} />
            <div className="raster-fuss">Einzelkriterien für diese Person anklicken. Teamwerte sind blass hinterlegt – ein Klick auf eine andere Stufe bewertet sie für diese Person abweichend.</div>
          </>
      )}
    </Blatt>
  )
}

function TeamBildenKnopf({ l, lg, s, nr = 0 }: { l: Leistung; lg: Lerngruppe; s: Schueler; nr?: number }) {
  const { oeffnen } = useBlatt()
  return <button className="link" onClick={() => { const t = { ...neuesTeam(l, nr), mitglieder: [s.id] }; teamSpeichern(l, lg, t); oeffnen(<TeamBlatt leistungId={l.id} teamId={t.id} />) }}>＋ Team bilden</button>
}
export const TeamBilden = (p: { l: Leistung; lg: Lerngruppe; s: Schueler }) => <Zeile label="Team"><TeamBildenKnopf {...p} /></Zeile>

/** Im Eintragsblatt ohne Raster: Die Note kommt aus dem Team */
export function TeamNote({ l, lg, s }: { l: Leistung; lg: Lerngruppe; s: Schueler }) {
  const q = useDaten()
  const { oeffnen } = useBlatt()
  const regeln = q.regeln(lg)
  const team = teamVon(l, s.id)!
  const p = peerVon(l, s.id, regeln.skala)
  const weg = rechenwegVon(l, s.id, q.eintrag(l.id, s.id), regeln.skala)
  return (
    <Gruppe titel="Note aus dem Team" unter="Gruppennote und Peer-Punkte änderst du im Team. Nur diese eine Note änderst du unten mit „Note von Hand überschreiben“.">
      <Zeile label="Team"><button className="link" onClick={() => oeffnen(<TeamBlatt leistungId={l.id} teamId={team.id} />)}>👥 {team.name} ›</button></Zeile>
      <Zeile label="Gruppennote"><Note wert={team.gruppennote} regeln={regeln} /></Zeile>
      <Zeile label="Peer-Punkte"><span className="klein">{p ? `${zahlText(p.eigene)} (gleich verteilt wären es ${zahlText(p.soll)})` : 'noch nicht vollständig verteilt'}</span></Zeile>
      {weg && <div className="zeile peer-weg"><div className="label">Rechenweg</div><div className="klein">{weg.map((z) => <div key={z}>{z}</div>)}</div></div>}
      <Zeile label="Einzelnote"><Note wert={noteVon(l, s.id, q.eintrag(l.id, s.id), regeln.skala)} regeln={regeln} /></Zeile>
    </Gruppe>
  )
}

/** Übersicht der Teams in der Leistung */
export function TeamListe({ l, lg }: { l: Leistung; lg: Lerngruppe }) {
  const q = useDaten()
  const { oeffnen } = useBlatt()
  const regeln = q.regeln(lg)
  return (
    <Gruppe titel="Teams" unter={l.art === 'note' ? 'Jedes Team bekommt eine Gruppennote. Daraus und aus den Peer-Punkten ergeben sich die Einzelnoten.' : 'Teamkriterien bewertest du einmal fürs ganze Team, Einzelkriterien (z. B. Vortrag, verbales Verhalten) je Person.'}>
      {(l.teams ?? []).map((t) => {
        const r = rasterListe(l)[t.rasterNr] ?? l.raster
        const st = peerStandVon(l, t, regeln.skala)
        return (
          <div key={t.id} className="zeile klickbar" onClick={() => oeffnen(<TeamBlatt leistungId={l.id} teamId={t.id} />)}>
            <div className="label"><strong>👥 {t.name}</strong>
              <div className="sehrklein">{t.mitglieder.map((m) => q.get<Schueler>(m)?.vorname).filter(Boolean).join(', ') || 'noch niemand'}{rasterListe(l).length > 1 ? ` · ${r?.name}` : ''}{st && t.mitglieder.length > 0 ? st.zuviel ? ' · zu viele Peer-Punkte verteilt' : st.gilt ? ' · Peer-Punkte ✓' : ' · Peer-Punkte fehlen' : ''}</div></div>
            <span style={{ display: 'flex', gap: 4 }}>{t.mitglieder.map((m) => { const e = q.eintrag(l.id, m); return e?.status === 'gewertet' && e.wert != null ? <Note key={m} wert={q.wirksamerWert(e, l, lg)} regeln={regeln} /> : null })}</span>
            <span className="klein">›</span>
          </div>
        )
      })}
      <div className="zeile"><button className="link" onClick={() => oeffnen(<TeamBlatt leistungId={l.id} />)}>＋ Team bilden</button></div>
      {l.peer && <>
        <div className="zeile"><button className="link" onClick={() => oeffnen(<PeerZettelExport leistungId={l.id} />)}>Zettel für die Peer-Bewertung drucken …</button></div>
        <div className="zeile"><PeerHilfeLink /></div>
      </>}
    </Gruppe>
  )
}
