// Raster-Bewertung je Schüler (mit Rasterwahl) und Teams: Teamkriterien einmal für alle, Einzelkriterien je Person.

import { useState } from 'react'
import { store, useDaten } from '../daten/store'
import type { Leistung, Lerngruppe, Schueler } from '../daten/modell'
import { Avatar, Blatt, Gruppe, Note, Zeile, bestaetigen, useBlatt } from './basis'
import { RasterBewertung } from './raster'
import { ebeneVon, rasterNote, type RasterTeam } from '../kern/raster'
import { neuesTeam, rasterHinzufuegen, rasterListe, schuelerRasterSetzen, teamLoeschen, teamSpeichern, teamVon, wirksam } from '../daten/rasterbewertung'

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
  const hatEinzeln = w.r.kriterien.some((k) => ebeneVon(k) === 'einzeln')
  return (
    <>
      <Gruppe titel={nachtermin ? 'Bewertung aus dem Nachtermin' : 'Raster'}
        unter={w.team ? `Im ${w.team.name} mit ${w.team.mitglieder.filter((m) => m !== s.id).map((m) => q.get<Schueler>(m)?.vorname).join(', ') || 'niemandem'}: Teamkriterien kommen vom Team (blass). ${hatEinzeln ? 'Einzelkriterien bewertest du hier. ' : ''}Ein Klick auf eine andere Stufe bewertet diesen Schüler abweichend.` : undefined}>
        <Zeile label="Raster">
          <RasterWahlFeld l={l} nr={w.nr} gesperrt={!!w.team} setze={(nr) => {
            if (nr === w.nr) return
            if (e?.rasterWahl?.some((x) => x != null) && !bestaetigen('Anderes Raster wählen? Die bisherige Auswahl dieses Schülers wird verworfen.')) return
            schuelerRasterSetzen(store.getSnapshot().get<Leistung>(l.id)!, lg, s.id, { rasterNr: nr, wahl: [], punkte: [] })
          }} />
        </Zeile>
        <Zeile label="Team">
          {w.team
            ? <button className="link" onClick={() => oeffnen(<TeamBlatt leistungId={l.id} teamId={w.team!.id} />)}>👥 {w.team.name} ›</button>
            : <button className="link" onClick={() => { const t = { ...neuesTeam(l, w.nr), mitglieder: [s.id] }; teamSpeichern(l, lg, t); oeffnen(<TeamBlatt leistungId={l.id} teamId={t.id} />) }}>＋ Team bilden</button>}
        </Zeile>
      </Gruppe>
      <Gruppe titel={w.r.name}>
        <RasterBewertung r={w.r} wahl={e?.rasterWahl ?? []} punkte={e?.rasterPunkte ?? []} skala={regeln.skala} anzeige={w}
          setze={(wahl, punkte) => { schuelerRasterSetzen(l, lg, s.id, { wahl, punkte: regeln.skala === 'punkte15' ? punkte : [] }, extra); fertig() }} />
      </Gruppe>
    </>
  )
}

/** Team bearbeiten: Name, Mitglieder, Raster, Teamkriterien; darunter je Mitglied die Einzelkriterien */
export function TeamBlatt({ leistungId, teamId }: { leistungId: string; teamId?: string }) {
  const q = useDaten()
  const { schliessen } = useBlatt()
  const l = q.get<Leistung>(leistungId)
  const lg = q.get<Lerngruppe>(l?.lerngruppeId)
  const [id] = useState(() => teamId ?? (l ? neuesTeam(l).id : ''))
  if (!l || !lg) return <Blatt titel="–"><p>Nicht gefunden.</p></Blatt>
  const regeln = q.regeln(lg)
  const team: RasterTeam = l.teams?.find((t) => t.id === id) ?? { ...neuesTeam(l), id }
  const r = rasterListe(l)[team.rasterNr] ?? l.raster!
  const speichern = (a: Partial<RasterTeam>) => teamSpeichern(q.get<Leistung>(l.id)!, lg, { ...team, ...a })
  const alle = q.schueler(lg.id)
  const einzelKriterien = r.kriterien.some((k) => ebeneVon(k) === 'einzeln')
  return (
    <Blatt titel={`👥 ${team.name}`} links={<button className="knopf flach" onClick={schliessen}>Fertig</button>}>
      <Gruppe>
        <Zeile><input className="links" value={team.name} onChange={(e) => speichern({ name: e.target.value })} placeholder="Teamname" /></Zeile>
        <Zeile label="Raster"><RasterWahlFeld l={l} nr={team.rasterNr} setze={(nr) => {
          if (nr !== team.rasterNr && (team.wahl.some((x) => x != null)) && !bestaetigen('Anderes Raster für das Team? Die bisherigen Teamwerte werden verworfen.')) return
          speichern({ rasterNr: nr, wahl: [], punkte: [] })
        }} /></Zeile>
      </Gruppe>
      <Gruppe titel="Mitglieder" unter="Ein Schüler kann nur in einem Team sein – wer schon in einem anderen ist, wechselt hierher.">
        <div className="team-chips">
          {alle.map((s) => {
            const drin = team.mitglieder.includes(s.id)
            const anderes = !drin ? teamVon(l, s.id) : undefined
            return (
              <button key={s.id} className={'team-chip' + (drin ? ' an' : '') + (anderes ? ' woanders' : '')} title={anderes ? `bisher in ${anderes.name}` : undefined}
                onClick={() => speichern({ mitglieder: drin ? team.mitglieder.filter((m) => m !== s.id) : [...team.mitglieder, s.id] })}>
                {s.vorname} {s.nachname.slice(0, 1)}.{anderes && <span className="sehrklein"> · {anderes.name}</span>}
              </button>
            )
          })}
        </div>
      </Gruppe>
      <Gruppe titel="Teamkriterien – gelten für alle">
        <RasterBewertung r={r} wahl={team.wahl} punkte={team.punkte} skala={regeln.skala} nur="gruppe" ergebnis={false}
          setze={(wahl, punkte) => speichern({ wahl, punkte })} />
        <div className="rb-ergebnis"><span>Teamnote (nur Teamkriterien)</span><strong>{(() => {
          const n = rasterNote({ ...r, kriterien: r.kriterien }, r.kriterien.map((k, i) => (ebeneVon(k) === 'gruppe' ? team.wahl[i] ?? null : null)), regeln.skala, team.punkte)
          return n == null ? '–' : regeln.skala === 'punkte15' ? `${n} P` : n.toFixed(2).replace('.', ',')
        })()}</strong></div>
      </Gruppe>
      {team.mitglieder.map((sid) => {
        const s = q.get<Schueler>(sid)
        if (!s) return null
        const e = q.eintrag(l.id, sid)
        const w = wirksam(l, sid, e)
        return (
          <Gruppe key={sid} titel={<span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}><Avatar s={s} groesse={22} />{s.vorname} {s.nachname}</span>}
            rechts={e && e.status === 'gewertet' ? <Note wert={q.wirksamerWert(e, l, lg)} regeln={regeln} /> : undefined}>
            {e && e.status !== 'gewertet'
              ? <div className="zeile"><span className="klein">Fehlt ({e.status === 'fehlt' ? 'entschuldigt' : e.status === 'unentschuldigt' ? 'unentschuldigt' : 'NF'}) – im Eintrag des Schülers ändern.</span></div>
              : einzelKriterien
                ? <RasterBewertung r={w.r} wahl={e?.rasterWahl ?? []} punkte={e?.rasterPunkte ?? []} skala={regeln.skala} anzeige={w} nur="einzeln"
                    setze={(wahl, punkte) => schuelerRasterSetzen(l, lg, sid, { wahl, punkte })} />
                : <div className="zeile"><span className="klein">Keine Einzelkriterien – Note = Teamnote. Abweichungen im Eintrag des Schülers.</span></div>}
          </Gruppe>
        )
      })}
      <Gruppe>
        <Zeile><button className="link" style={{ color: 'var(--rot)' }} onClick={() => {
          if (bestaetigen(`${team.name} auflösen? Die Teamwerte gehen verloren, eigene Bewertungen der Mitglieder bleiben.`)) { teamLoeschen(l, lg, team.id); schliessen() }
        }}>Team auflösen</button></Zeile>
      </Gruppe>
    </Blatt>
  )
}

/** Übersicht der Teams in der Leistung */
export function TeamListe({ l, lg }: { l: Leistung; lg: Lerngruppe }) {
  const q = useDaten()
  const { oeffnen } = useBlatt()
  const regeln = q.regeln(lg)
  return (
    <Gruppe titel="Teams" unter="Teamkriterien bewertest du einmal fürs ganze Team, Einzelkriterien (z. B. Vortrag, verbales Verhalten) je Person.">
      {(l.teams ?? []).map((t) => {
        const r = rasterListe(l)[t.rasterNr] ?? l.raster!
        return (
          <div key={t.id} className="zeile klickbar" onClick={() => oeffnen(<TeamBlatt leistungId={l.id} teamId={t.id} />)}>
            <div className="label"><strong>👥 {t.name}</strong>
              <div className="sehrklein">{t.mitglieder.map((m) => q.get<Schueler>(m)?.vorname).filter(Boolean).join(', ') || 'noch niemand'}{rasterListe(l).length > 1 ? ` · ${r.name}` : ''}</div></div>
            <span style={{ display: 'flex', gap: 4 }}>{t.mitglieder.map((m) => { const e = q.eintrag(l.id, m); return e?.status === 'gewertet' && e.wert != null ? <Note key={m} wert={q.wirksamerWert(e, l, lg)} regeln={regeln} /> : null })}</span>
            <span className="klein">›</span>
          </div>
        )
      })}
      <div className="zeile"><button className="link" onClick={() => oeffnen(<TeamBlatt leistungId={l.id} />)}>＋ Team bilden</button></div>
    </Gruppe>
  )
}
