// Bewertung aus der Methodenbox übernehmen (Link #/uebernahme/…)

import { useEffect, useMemo, useState } from 'react'
import { store, useDaten } from '../daten/store'
import { neueId, type Datensatz, type Eintrag, type Leistung, type Lerngruppe } from '../daten/modell'
import { Blatt, Gruppe, Note, Segment, Zeile, useBlatt, zeigeHinweis } from './basis'
import { finde, normalisiert } from '../kern/importe'
import { heuteISO } from '../kern/notenschluss'
import { uebergabeLesen, uebergabeNote, type Uebergabe } from '../kern/raster'
import { geheZu } from '../App'

const SPEICHER = 'notenbuch-uebernahme'

/** Vor dem ersten Rendern: Daten aus der Adresse nehmen (Namen sollen nicht in Verlauf/Lesezeichen bleiben). */
export function uebernahmeAusAdresse() {
  const m = /^#\/uebernahme\/(.+)$/.exec(location.hash)
  if (!m) return
  try { sessionStorage.setItem(SPEICHER, m[1]) } catch { /* privat */ }
  history.replaceState(null, '', location.pathname + location.search + '#/')
}

/** Öffnet das Übernahme-Blatt, wenn eine Übergabe wartet. */
export function UebernahmeWaechter() {
  const { oeffnen } = useBlatt()
  useEffect(() => {
    let b64: string | null = null
    try { b64 = sessionStorage.getItem(SPEICHER); sessionStorage.removeItem(SPEICHER) } catch { /* privat */ }
    if (!b64) return
    const u = uebergabeLesen(b64)
    if (!u) { zeigeHinweis('Der Link aus der Methodenbox ist unvollständig – bitte dort noch einmal „Ins Notenbuch übernehmen“.'); return }
    oeffnen(<UebernahmeBlatt u={u} />)
  }, [oeffnen])
  return null
}

export function UebernahmeBlatt({ u }: { u: Uebergabe }) {
  const q = useDaten()
  const { schliessen } = useBlatt()
  const gruppen = q.schuljahre().flatMap((sj) => q.lerngruppen(sj.id).map((lg) => ({ lg, sj })))
  const vorschlag = gruppen.find(({ lg }) => u.gruppe && normalisiert(lg.name) === normalisiert(u.gruppe))?.lg
    ?? gruppen.find(({ lg }) => u.gruppe && normalisiert(u.gruppe).includes(normalisiert(lg.name)))?.lg
  const [lgId, setLgId] = useState(vorschlag?.id ?? '')
  const lg = q.get<Lerngruppe>(lgId)
  const [hj, setHj] = useState<1 | 2>(lg ? q.halbjahrVon(lg) : 1)
  const kats = lg ? q.kategorien(lg.id) : []
  const [katId, setKatId] = useState('')
  const kat = kats.find((k) => k.id === katId) ?? kats.find((k) => /sonst|m[üu]ndl|produkt|projekt/i.test(k.name)) ?? kats[kats.length - 1]
  const [titel, setTitel] = useState(u.titel || u.raster.name.replace(/^\p{Extended_Pictographic}\s*/u, ''))
  const schueler = lg ? q.schueler(lg.id) : []
  const auto = useMemo(() => u.personen.map((p) => finde('', p.name, undefined, schueler) ?? ''), [lgId, schueler.length]) // eslint-disable-line react-hooks/exhaustive-deps
  const [manuell, setManuell] = useState<Record<number, string>>({})
  const zuordnung = u.personen.map((_, i) => manuell[i] ?? auto[i])
  const regeln = lg ? q.regeln(lg) : undefined
  const doppelt = zuordnung.filter(Boolean).length !== new Set(zuordnung.filter(Boolean)).size
  const anzahl = zuordnung.filter(Boolean).length

  useEffect(() => { if (lg) setHj(q.halbjahrVon(lg)) }, [lgId]) // eslint-disable-line react-hooks/exhaustive-deps

  const uebernehmen = () => {
    if (!lg || !kat || !regeln) return
    const l: Leistung = {
      typ: 'leistung', id: neueId(), geaendert: 0, lerngruppeId: lg.id, kategorieId: kat.id, titel: titel.trim() || u.raster.name,
      datum: u.datum ?? heuteISO(), halbjahr: hj, art: 'raster', maxPunkte: 0, gewicht: 1, geplant: false,
      raster: u.raster, quelle: 'Methodenbox', notiz: u.gruppe && u.gruppe !== lg.name ? `Gruppe in der Methodenbox: ${u.gruppe}` : '',
    }
    const neu: Datensatz[] = [l]
    u.personen.forEach((p, i) => {
      const sid = zuordnung[i]
      if (!sid) return
      neu.push({
        typ: 'eintrag', id: neueId(), geaendert: 0, leistungId: l.id, schuelerId: sid, status: 'gewertet', kommentar: '',
        rasterWahl: p.wahl, rasterPunkte: regeln.skala === 'punkte15' && u.skala === 'punkte15' ? p.punkte : undefined,
        wert: uebergabeNote(u, p, regeln.skala),
      } as Eintrag)
    })
    store.alleSchreiben(neu)
    zeigeHinweis(`„${l.titel}“ mit ${anzahl} Bewertung${anzahl === 1 ? '' : 'en'} übernommen`)
    schliessen()
    geheZu({ seite: 'lg', id: lg.id })
  }

  return (
    <Blatt titel="Aus der Methodenbox" links={<button className="knopf flach" onClick={schliessen}>Abbrechen</button>}
      rechts={<button className="knopf flach" disabled={!lg || !kat || !anzahl || doppelt} onClick={uebernehmen}>Übernehmen</button>}>
      <Gruppe unter={`${u.personen.length} Bewertung${u.personen.length === 1 ? '' : 'en'} mit dem Raster „${u.raster.name}“ (${u.raster.kriterien.length} Kriterien). Wird als neue Leistung der Art „Raster“ angelegt – die Stufen bleiben erhalten und lassen sich im Notenbuch ändern.`}>
        <Zeile><input className="links" value={titel} onChange={(e) => setTitel(e.target.value)} placeholder="Titel der Leistung" /></Zeile>
        <Zeile label="Lerngruppe">
          <select value={lgId} onChange={(e) => { setLgId(e.target.value); setManuell({}); setKatId('') }}>
            <option value="">bitte wählen …</option>
            {gruppen.map(({ lg: x, sj }) => <option key={x.id} value={x.id}>{x.name}{x.fach ? ` · ${x.fach}` : ''} ({sj.name})</option>)}
          </select>
        </Zeile>
        {lg && <>
          <Zeile label="Halbjahr"><Segment werte={[[1, '1. HJ'], [2, '2. HJ']]} wert={hj} setze={setHj} /></Zeile>
          <Zeile label="Kategorie">
            <select value={kat?.id ?? ''} onChange={(e) => setKatId(e.target.value)}>
              {kats.map((k) => <option key={k.id} value={k.id}>{k.name}</option>)}
            </select>
          </Zeile>
        </>}
      </Gruppe>
      {lg && regeln && (
        <Gruppe titel="Schüler zuordnen" unter={doppelt ? <span style={{ color: 'var(--rot)' }}>Ein Schüler ist zweimal zugeordnet.</span>
          : u.skala !== regeln.skala ? 'Die Methodenbox hat mit einer anderen Skala bewertet – die Noten werden aus den Stufen neu berechnet.' : 'Nicht zugeordnete Personen werden nicht übernommen.'}>
          {u.personen.map((p, i) => (
            <div key={i} className="zeile">
              <div className="label">{p.name}</div>
              <Note wert={uebergabeNote(u, p, regeln.skala)} regeln={regeln} />
              <select value={zuordnung[i]} onChange={(e) => setManuell({ ...manuell, [i]: e.target.value })} style={{ maxWidth: 170 }}>
                <option value="">– nicht übernehmen –</option>
                {schueler.map((s) => <option key={s.id} value={s.id}>{s.nachname}, {s.vorname}</option>)}
              </select>
            </div>
          ))}
        </Gruppe>
      )}
    </Blatt>
  )
}
