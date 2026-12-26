// Noten mit KI eintragen: Prompt kopieren, Antwort einfügen, prüfen, übernehmen.
// Claude im Browser kann den Auftrag auch direkt übergeben (window.notenbuchKI). Geschrieben wird erst nach „Übernehmen“.

import { useEffect, useMemo, useState } from 'react'
import { store, useDaten } from '../daten/store'
import type { Datensatz, Lerngruppe } from '../daten/modell'
import { Blatt, Gruppe, Schalter, Zeile, useBlatt, zeigeHinweis } from './basis'
import { KI_FORMAT, kiLesen, type KiAuftrag } from '../kern/ki'
import { kiDatensaetze, kiPlanen, kiPrompt, kiUebernehmbar, kiUebersicht, type KiPlan } from '../daten/ki'
import { kurzDatum } from '../kern/notenschluss'
import { geheZu } from '../App'

let blattOeffnen: ((text: string) => void) | null = null
let textErsetzen: ((text: string) => void) | null = null

/** Auskunft an die KI: nur, was sie selbst geschickt hat, keine vorhandenen Noten und keine vollen Namen */
function vorschlagen(auftrag: unknown) {
  const text = typeof auftrag === 'string' ? auftrag : JSON.stringify(auftrag, null, 2) ?? ''
  const e = kiLesen(text)
  if (!e.ok) return { angenommen: false, fehler: e.fehler }
  if (!(textErsetzen ?? blattOeffnen)) return { angenommen: false, fehler: 'Notenbuch ist noch nicht bereit.' }
  ;(textErsetzen ?? blattOeffnen)!(text)
  const q = store.getSnapshot()
  return {
    angenommen: true,
    hinweis: 'Es ist noch nichts gespeichert. Die Lehrkraft prüft die Vorschau und klickt selbst auf „Übernehmen“.',
    auftraege: e.auftraege.map((a) => {
      const p = kiPlanen(a, q)
      return { lerngruppe: a.lerngruppe, leistung: a.leistung.titel, fehler: p.fehler, hinweise: p.hinweise, neueLeistung: p.leistungNeu,
        eintraege: p.zeilen.map((z) => ({ schueler: z.eingabe, ergebnis: z.art, fehler: z.fehler })) }
    }),
  }
}

/** Schnittstelle für eine KI, die im Browser der Lehrkraft arbeitet. */
export function KiWaechter() {
  const { oeffnen } = useBlatt()
  useEffect(() => { blattOeffnen = (t) => oeffnen(<KiBlatt start={t} />); return () => { blattOeffnen = null } })
  useEffect(() => {
    const api = { hilfe: () => KI_FORMAT, uebersicht: () => kiUebersicht(store.getSnapshot()), vorschlagen }
    Object.assign(window, { notenbuchKI: api })
  }, [])
  return null
}

interface Rueck { vorher: Datensatz[]; neueIds: string[]; anzahl: number; lgId?: string }

export function KiBlatt({ lg, start = '' }: { lg?: Lerngruppe; start?: string }) {
  const q = useDaten()
  const { schliessen } = useBlatt()
  const [text, setTextRoh] = useState(start)
  const [gruppe, setGruppe] = useState(lg?.id ?? '')
  const [lgWahl, setLgWahl] = useState<Record<number, string>>({})
  const [namen, setNamen] = useState<Record<number, Record<number, string>>>({})
  const [ersetzen, setErsetzen] = useState(false)
  const [fertig, setFertig] = useState<Rueck | null>(null)
  const setText = (t: string) => { setTextRoh(t); setLgWahl({}); setNamen({}); setErsetzen(false); setFertig(null) }
  useEffect(() => { textErsetzen = setText; return () => { textErsetzen = null } })

  const gelesen = useMemo(() => (text.trim() ? kiLesen(text) : null), [text])
  const auftraege = gelesen?.ok ? gelesen.auftraege : []
  const plaene = useMemo(() => auftraege.map((a, i) => kiPlanen(a, q, lgWahl[i] || (a.lerngruppe ? undefined : lg?.id), namen[i])), [gelesen, q, lgWahl, namen]) // eslint-disable-line react-hooks/exhaustive-deps
  const anzahl = plaene.reduce((n, p) => n + kiUebernehmbar(p, ersetzen).length, 0)
  const konflikte = plaene.reduce((n, p) => n + p.zeilen.filter((z) => z.art === 'ersetzt').length, 0)
  const gruppen = q.schuljahre().flatMap((sj) => q.lerngruppen(sj.id).map((g) => ({ g, sj })))
  const prompt = kiPrompt(q, q.get<Lerngruppe>(gruppe))

  const kopieren = async () => {
    try { await navigator.clipboard.writeText(prompt); zeigeHinweis('Prompt kopiert. Füge ihn in die KI ein und ergänze deine Noten.') }
    catch { zeigeHinweis('Kopieren nicht möglich, bitte den Text unten markieren') }
  }
  const uebernehmen = () => {
    const teile = plaene.map((p) => kiDatensaetze(p, ersetzen, q))
    const lgId = plaene.find((p) => kiUebernehmbar(p, ersetzen).length)?.lg?.id
    store.alleSchreiben(teile.flatMap((t) => t.schreiben))
    setFertig({ vorher: teile.flatMap((t) => t.vorher), neueIds: teile.flatMap((t) => t.neueIds), anzahl, lgId })
    if (lgId) geheZu({ seite: 'lg', id: lgId })
  }
  const rueckgaengig = () => {
    if (!fertig) return
    for (const id of fertig.neueIds) if (store.get(id)) store.loeschen(id)
    if (fertig.vorher.length) store.alleSchreiben(fertig.vorher)
    setFertig(null)
    zeigeHinweis('Rückgängig gemacht')
  }

  if (fertig) return (
    <Blatt titel="Eingetragen" links={<span />} rechts={<button className="knopf flach" onClick={schliessen}>Fertig</button>}>
      <Gruppe unter="Rückgängig geht nur, solange dieses Fenster offen ist.">
        <Zeile label={`✓ ${fertig.anzahl} ${fertig.anzahl === 1 ? 'Eintrag' : 'Einträge'} übernommen`}><button className="knopf" onClick={rueckgaengig}>Rückgängig</button></Zeile>
      </Gruppe>
    </Blatt>
  )
  return (
    <Blatt breit titel="✨ Noten mit KI eintragen" links={<button className="knopf flach" onClick={schliessen}>Abbrechen</button>}
      rechts={<button className="knopf primaer" disabled={!anzahl} onClick={uebernehmen}>{anzahl ? `${anzahl} übernehmen` : 'Übernehmen'}</button>}>
      {!start && <>
        <Gruppe titel="1. Prompt für die KI" unter="Der Prompt enthält Titel und Art der Leistungen, aber keine Schülernamen und keine Noten. Was du selbst dazuschreibst, geht an die KI: Nimm deshalb Nummern oder Kürzel und eine KI, die deine Schule erlaubt.">
          <Zeile label="Lerngruppe">
            <select value={gruppe} onChange={(e) => setGruppe(e.target.value)}>
              <option value="">bitte wählen …</option>
              {gruppen.map(({ g, sj }) => <option key={g.id} value={g.id}>{g.name}{g.fach ? ` · ${g.fach}` : ''} ({sj.name})</option>)}
            </select>
          </Zeile>
          <div className="zeile"><button className="knopf primaer" disabled={!gruppe} onClick={kopieren}>Prompt kopieren</button></div>
          {gruppe && <details className="prompt-vorschau"><summary>Prompt ansehen</summary><pre>{prompt}</pre></details>}
          {gruppe && <details className="prompt-vorschau"><summary>Nummern der Schüler</summary><ol className="ki-nummern">{q.schueler(gruppe).map((s) => <li key={s.id}>{s.nachname}, {s.vorname}</li>)}</ol></details>}
        </Gruppe>
        <Gruppe titel="2. Antwort der KI einfügen">
          <div className="zeile"><textarea rows={5} value={text} onChange={(e) => setText(e.target.value)} aria-label="Antwort der KI" placeholder='{ "lerngruppe": "7b", "leistung": { … }, "eintraege": [ … ] }' style={{ fontFamily: 'ui-monospace, monospace', fontSize: 12 }} /></div>
        </Gruppe>
      </>}
      {gelesen && !gelesen.ok && <Gruppe><div className="zeile"><span style={{ color: 'var(--rot)' }}>{gelesen.fehler}</span></div></Gruppe>}
      {konflikte > 0 && (
        <Gruppe unter={ersetzen ? 'Die durchgestrichenen Bewertungen werden ersetzt.' : 'Solange das aus ist, bleiben diese Bewertungen, wie sie sind.'}>
          <Schalter label={`${konflikte} vorhandene ${konflikte === 1 ? 'Bewertung' : 'Bewertungen'} ersetzen`} wert={ersetzen} setze={setErsetzen} />
        </Gruppe>
      )}
      {plaene.map((p, i) => (
        <PlanVorschau key={i} a={auftraege[i]} p={p} ersetzen={ersetzen} gruppen={gruppen}
          lgSetzen={(id) => { setLgWahl({ ...lgWahl, [i]: id }); setNamen({ ...namen, [i]: {} }) }}
          nameSetzen={(z, id) => setNamen({ ...namen, [i]: { ...namen[i], [z]: id } })} />
      ))}
    </Blatt>
  )
}

function PlanVorschau({ a, p, ersetzen, gruppen, lgSetzen, nameSetzen }: {
  a: KiAuftrag; p: KiPlan; ersetzen: boolean; gruppen: { g: Lerngruppe; sj: { name: string } }[]
  lgSetzen: (id: string) => void; nameSetzen: (zeile: number, id: string) => void
}) {
  const q = useDaten()
  const l = p.leistung
  const schueler = p.lg ? q.schueler(p.lg.id) : []
  return (
    <>
      <Gruppe titel={`Vorschau: ${l?.titel ?? a.leistung.titel}`} unter={p.hinweise.length ? p.hinweise.join(' ') : undefined}>
        <Zeile label="Lerngruppe">
          <select value={p.lg?.id ?? ''} onChange={(e) => lgSetzen(e.target.value)}>
            <option value="">bitte wählen …</option>
            {gruppen.map(({ g, sj }) => <option key={g.id} value={g.id}>{g.name}{g.fach ? ` · ${g.fach}` : ''} ({sj.name})</option>)}
          </select>
        </Zeile>
        {l && <Zeile label={p.leistungNeu ? <strong>Neue Leistung wird angelegt</strong> : 'Vorhandene Leistung'}>
          <span className="klein ki-angaben">{[p.kategorie?.name, `${l.halbjahr}. Halbjahr`, kurzDatum(l.datum), l.art === 'punkte' ? `${l.maxPunkte.toLocaleString('de-DE')} Punkte` : ''].filter(Boolean).join(' · ')}</span>
        </Zeile>}
        {p.fehler && <div className="zeile"><span style={{ color: 'var(--rot)' }}>{p.fehler}</span></div>}
      </Gruppe>
      {p.zeilen.length > 0 && (
        <Gruppe titel="Einträge">
          {p.zeilen.map((z, i) => (
            <div key={i} className={'zeile ki-zeile ' + z.art}>
              <div className="label">
                <select value={z.schuelerId ?? ''} aria-label={`Schüler für „${z.eingabe}“`} onChange={(e) => nameSetzen(i, e.target.value)}>
                  <option value="">– nicht übernehmen –</option>
                  {schueler.map((s) => <option key={s.id} value={s.id}>{s.vorname} {s.nachname}</option>)}
                </select>
                <div className="sehrklein">aus „{z.eingabe}“{z.hinweis ? ` · ${z.hinweis}` : ''}</div>
              </div>
              <span className="ki-wert">
                {z.art === 'fehler' ? <span className="ki-fehler">{z.fehler}</span>
                  : z.art === 'gleich' ? <span className="klein">{z.textNeu} · steht schon da</span>
                  : z.art === 'ersetzt' && !ersetzen ? <><strong>{z.textAlt}</strong> <span className="klein">bleibt (Auftrag: {z.textNeu})</span></>
                  : <>{z.art === 'ersetzt' && <s className="klein">{z.textAlt}</s>} <strong>{z.textNeu}</strong></>}
              </span>
            </div>
          ))}
        </Gruppe>
      )}
    </>
  )
}
