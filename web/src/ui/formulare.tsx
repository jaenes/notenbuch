import { useState } from 'react'
import { Blatt, Gruppe, Schalter, Zeile, bestaetigen, useBlatt, zeigeHinweis } from './basis'
import { SymbolBild, SymbolWahl, symbolVorschlag } from './symbol'
import { BUNDESLAENDER, Schulkalender, ferienLaden, type Ferien } from '../kern/schultage'
import { heuteISO } from '../kern/notenschluss'
import { store, useDaten } from '../daten/store'
import { FARBEN, neueId, type Abteilung, type Datensatz, type Kategorie, type Lerngruppe, type Schueler, type Schuljahr } from '../daten/modell'
import { skalaName, standardRegeln, type Notenskala } from '../kern/notenformat'
import { ausVorlage, passendeVorlage } from '../kern/vorlagen'
import { normalisiert } from '../kern/importe'
import { bekannte, namenLesen, schuelerAnlegen, schuelerKopieren } from '../daten/klasse'
import { SchuelerCSV } from './csvimport'
import { geheZu } from '../App'

export function SchuljahrFormular({ schuljahr }: { schuljahr?: Schuljahr }) {
  const { schliessen } = useBlatt()
  const jetzt = new Date()
  const start = schuljahr ? Number(schuljahr.beginn.slice(0, 4)) : jetzt.getMonth() >= 7 ? jetzt.getFullYear() : jetzt.getFullYear() - 1
  const [name, setName] = useState(schuljahr?.name ?? `${start}/${String(start + 1).slice(2)}`)
  const [hj1, setHj1] = useState(schuljahr?.notenschlussHJ1 ?? '')
  const [hj2, setHj2] = useState(schuljahr?.notenschlussHJ2 ?? '')
  const [land, setLand] = useState(schuljahr?.bundesland ?? 'HE')
  const [ferien, setFerien] = useState<Ferien[]>(schuljahr?.ferien ?? [])
  const [abteilungen, setAbteilungen] = useState<Abteilung[]>(schuljahr?.abteilungen ?? [])
  const setzeA = (i: number, a: Partial<Abteilung>) => setAbteilungen(abteilungen.map((x, j) => (j === i ? { ...x, ...a } : x)))
  const [laedt, setLaedt] = useState(false)
  const sichern = () => {
    const daten = {
      name: name.trim(), notenschlussHJ1: hj1 || undefined, notenschlussHJ2: hj2 || undefined,
      abteilungen: abteilungen.map((a) => ({ ...a, name: a.name.trim() || 'Abteilung', notenschlussHJ1: a.notenschlussHJ1 || undefined, notenschlussHJ2: a.notenschlussHJ2 || undefined })),
      bundesland: land, ferien: ferien.filter((f) => f.von && f.bis).map((f) => (f.bis < f.von ? { ...f, bis: f.von } : f)).sort((x, y) => x.von.localeCompare(y.von)),
    }
    if (schuljahr) store.aendern(schuljahr, daten)
    else store.anlegen<Schuljahr>({ typ: 'schuljahr', beginn: `${start}-08-01`, ...daten })
    schliessen()
  }
  const laden = async () => {
    setLaedt(true)
    try {
      const neu = await ferienLaden(land, `${start}-08-01`, `${start + 1}-07-31`)
      if (!neu.length) zeigeHinweis('Für diesen Zeitraum sind noch keine Ferien veröffentlicht.')
      else {
        setFerien(neu)
        zeigeHinweis(`${neu.length} Ferienabschnitte geladen – bitte prüfen und sichern.`)
      }
    } catch (e) {
      zeigeHinweis(e instanceof Error ? e.message : 'Ferien konnten nicht geladen werden.')
    } finally {
      setLaedt(false)
    }
  }
  const setzeF = (i: number, a: Partial<Ferien>) => setFerien(ferien.map((f, j) => (j === i ? { ...f, ...a } : f)))
  const kal = new Schulkalender(land, ferien)
  const vorschau = (ns: string) => (ns ? `${kal.schultageBis(`${start}-08-01` > heuteISO() ? `${start}-08-01` : heuteISO(), ns)} Schultage ab heute` : '')
  return (
    <Blatt titel={schuljahr ? 'Schuljahr' : 'Neues Schuljahr'}
      links={<button className="knopf flach" onClick={schliessen}>Abbrechen</button>}
      rechts={<button className="knopf flach" disabled={!name.trim()} onClick={sichern}>Sichern</button>}>
      <Gruppe titel="Schuljahr">
        <Zeile><input className="links" value={name} onChange={(e) => setName(e.target.value)} placeholder="z. B. 2026/27" /></Zeile>
      </Gruppe>
      <Gruppe titel={abteilungen.length ? 'Notenschluss (Standard)' : 'Notenschluss'} unter={abteilungen.length
        ? 'Gilt für Lerngruppen ohne Abteilung und für Abteilungen, die kein eigenes Datum haben.'
        : 'Unter „Anstehend“ siehst du dann, was bis dahin noch fehlt – gezählt in Schultagen.'}>
        <Zeile label="1. Halbjahr"><input type="date" value={hj1} onChange={(e) => setHj1(e.target.value)} /></Zeile>
        {hj1 && <div className="zeile"><span className="sehrklein">{vorschau(hj1)}</span></div>}
        <Zeile label="2. Halbjahr"><input type="date" value={hj2} onChange={(e) => setHj2(e.target.value)} /></Zeile>
        {hj2 && <div className="zeile"><span className="sehrklein">{vorschau(hj2)}</span></div>}
      </Gruppe>
      <Gruppe titel="Abteilungen" unter="Haben Abteilungen unterschiedliche Notenschlusstermine, lege sie hier an. Jede Lerngruppe ordnest du dann unter „Einstellungen → Lerngruppe“ (oder beim Anlegen) einer Abteilung zu. Leeres Datum = Standardtermin oben.">
        {abteilungen.map((a, i) => (
          <div key={a.id} className="abteilung-block">
            <div className="zeile">
              <input className="links" value={a.name} onChange={(e) => setzeA(i, { name: e.target.value })} aria-label="Name der Abteilung" placeholder="z. B. Abteilung 1" />
              <button className="symbol" aria-label="Abteilung entfernen" style={{ color: 'var(--rot)' }} onClick={() => {
                if (bestaetigen(`„${a.name}“ entfernen? Ihre Lerngruppen bekommen dann den Standardtermin.`)) setAbteilungen(abteilungen.filter((_, j) => j !== i))
              }}>✕</button>
            </div>
            <Zeile label="1. Halbjahr"><input type="date" value={a.notenschlussHJ1 ?? ''} onChange={(e) => setzeA(i, { notenschlussHJ1: e.target.value })} /></Zeile>
            {a.notenschlussHJ1 && <div className="zeile"><span className="sehrklein">{vorschau(a.notenschlussHJ1)}</span></div>}
            <Zeile label="2. Halbjahr"><input type="date" value={a.notenschlussHJ2 ?? ''} onChange={(e) => setzeA(i, { notenschlussHJ2: e.target.value })} /></Zeile>
            {a.notenschlussHJ2 && <div className="zeile"><span className="sehrklein">{vorschau(a.notenschlussHJ2)}</span></div>}
          </div>
        ))}
        <div className="zeile"><button className="link" onClick={() =>
          setAbteilungen([...abteilungen, { id: neueId(), name: `Abteilung ${abteilungen.length + 1}` }])}>＋ Abteilung hinzufügen</button></div>
      </Gruppe>
      <Gruppe titel="Bundesland" unter="Bestimmt die gesetzlichen Feiertage, die nicht als Schultage zählen.">
        <Zeile label="Bundesland">
          <select value={land} onChange={(e) => setLand(e.target.value)}>
            {Object.entries(BUNDESLAENDER).map(([k, n]) => <option key={k} value={k}>{n}</option>)}
          </select>
        </Zeile>
      </Gruppe>
      <Gruppe titel="Ferien und freie Tage"
        unter="„Ferien laden“ holt die offiziellen Schulferien von openholidaysapi.org (es wird nur Bundesland und Zeitraum gesendet). Bewegliche Ferientage, pädagogische Tage usw. trägst du selbst ein – ein einzelner Tag hat gleiches Von- und Bis-Datum.">
        {ferien.map((f, i) => (
          <div key={i} className="zeile ferien-zeile">
            <input className="links" value={f.name} onChange={(e) => setzeF(i, { name: e.target.value })} aria-label="Bezeichnung" />
            <input type="date" value={f.von} onChange={(e) => setzeF(i, { von: e.target.value, bis: f.bis && f.bis >= e.target.value ? f.bis : e.target.value })} aria-label="von" />
            <span className="klein">–</span>
            <input type="date" value={f.bis} onChange={(e) => setzeF(i, { bis: e.target.value })} aria-label="bis" />
            <button className="symbol" aria-label="Entfernen" onClick={() => setFerien(ferien.filter((_, j) => j !== i))}>✕</button>
          </div>
        ))}
        <div className="zeile knopfreihe">
          <button className="link" disabled={laedt} onClick={laden}>{laedt ? 'Lade …' : `⤓ Ferien ${BUNDESLAENDER[land]} laden`}</button>
          <button className="link" onClick={() => setFerien([...ferien, { name: 'Freier Tag', von: heuteISO(), bis: heuteISO() }])}>＋ Freier Tag / Ferien</button>
        </div>
      </Gruppe>
      {schuljahr && (
        <Gruppe>
          <Zeile><button className="link" style={{ color: 'var(--rot)' }} onClick={() => {
            if (bestaetigen(`Schuljahr „${schuljahr.name}“ mit allen Lerngruppen und Noten löschen?`)) { store.loeschen(schuljahr.id); schliessen() }
          }}>Schuljahr löschen</button></Zeile>
        </Gruppe>
      )}
    </Blatt>
  )
}

const VORLAGEN: [string, [string, number][]][] = [
  ['Klassenarbeiten 50 % · Sonstige Leistungen 50 %', [['Klassenarbeiten', 50], ['Sonstige Leistungen', 50]]],
  ['Klassenarbeiten 60 % · Sonstige Leistungen 40 %', [['Klassenarbeiten', 60], ['Sonstige Leistungen', 40]]],
  ['Klassenarbeiten 40 % · Sonstige Leistungen 60 %', [['Klassenarbeiten', 40], ['Sonstige Leistungen', 60]]],
  ['Klassenarbeiten 1/3 · Sonstige Leistungen 2/3', [['Klassenarbeiten', 1], ['Sonstige Leistungen', 2]]],
  ['Nur eine Kategorie (jede Note einzeln gewichten)', [['Noten', 100]]],
]

/** klasseVon: weiteres Fach für diese Klasse anlegen */
export function LerngruppeFormular({ schuljahr, klasseVon }: { schuljahr: Schuljahr; klasseVon?: Lerngruppe }) {
  const { schliessen } = useBlatt()
  const q = useDaten()
  const [name, setName] = useState(klasseVon?.name ?? '')
  const [fach, setFach] = useState('')
  const [skala, setSkala] = useState<Notenskala>(klasseVon?.skala ?? 'note1bis6')
  const [farbe, setFarbe] = useState('blau')
  const [vorlage, setVorlage] = useState(0)
  const [namen, setNamen] = useState('')
  const [symbol, setSymbol] = useState<string | undefined>()
  const [symbolGewaehlt, setSymbolGewaehlt] = useState(false)
  const [prozess, setProzess] = useState(false)
  const [abteilungId, setAbteilungId] = useState(klasseVon?.abteilungId ?? '')
  const [schluesselId, setSchluesselId] = useState(() => (klasseVon?.standardSchluessel
    && passendeVorlage(klasseVon.standardSchluessel, klasseVon.standardRundung ?? 'exakt', q.vorlagen(klasseVon.skala), q.regeln(klasseVon))?.id) || '')
  const [verbinden, setVerbinden] = useState(true)
  const [verknuepfen, setVerknuepfen] = useState(true)
  const [klassenlehrer, setKlassenlehrer] = useState(false)
  const gleichnamig = klasseVon ?? q.lerngruppen(schuljahr.id).find((x) => normalisiert(name) && normalisiert(x.name) === normalisiert(name))
  const klasse = verbinden ? gleichnamig : undefined
  const neueNamen = namenLesen(namen)
  const schluesselListe = q.vorlagen(skala)
  const sym = symbolGewaehlt ? symbol : symbolVorschlag(fach)
  const kategorien = (): [string, number][] => VORLAGEN[vorlage][1]
  const anlegen = () => {
    const lg: Lerngruppe = {
      typ: 'lerngruppe', id: neueId(), geaendert: 0, schuljahrId: schuljahr.id, name: name.trim(), fach: fach.trim(), farbe, skala,
      tendenz: 0.25, rundungsgrenze: 0.5, leereKategorienUmverteilen: true, jahresnoteAusBeidenHalbjahren: skala === 'note1bis6', anteilHalbjahr1: 50,
      symbol: sym, prozessnoten: prozess || undefined, abteilungId: abteilungId || undefined,
      ...(klasse ? { name: klasse.name, klasseId: q.klasseId(klasse) } : {}),
      ...((klasse ? q.istKlassenlehrer(klasse) : klassenlehrer) ? { klassenlehrer: true } : {}),
    }
    const sv = schluesselListe.find((v) => v.id === schluesselId)
    if (sv) { lg.standardSchluessel = ausVorlage(sv, { ...standardRegeln, skala, tendenz: lg.tendenz }); lg.standardRundung = sv.rundung }
    const alle: Datensatz[] = [lg]
    kategorien().forEach(([n, g], i) =>
      alle.push({ typ: 'kategorie', id: neueId(), geaendert: 0, lerngruppeId: lg.id, name: n, gewicht: g, sortierung: i } as Kategorie))
    alle.push(...(klasse ? schuelerKopieren(q, klasse, lg.id) : schuelerAnlegen(neueNamen, q, lg, verknuepfen)))
    store.alleSchreiben(alle)
    schliessen()
    geheZu({ seite: 'lg', id: lg.id })
  }
  return (
    <Blatt titel={klasseVon ? `Weiteres Fach für ${klasseVon.name}` : 'Neue Lerngruppe'} links={<button className="knopf flach" onClick={schliessen}>Abbrechen</button>}
      rechts={<button className="knopf flach" disabled={!name.trim() || (!!klasse && !fach.trim())} onClick={anlegen}>Anlegen</button>}>
      <Gruppe titel="Lerngruppe">
        {!klasseVon && <Zeile><input className="links" autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="Klasse/Kurs, z. B. 7b" /></Zeile>}
        <Zeile><input className="links" autoFocus={!!klasseVon} value={fach} onChange={(e) => setFach(e.target.value)} placeholder="Fach" /></Zeile>
        {(schuljahr.abteilungen?.length ?? 0) > 0 && (
          <Zeile label="Abteilung">
            <select value={abteilungId} onChange={(e) => setAbteilungId(e.target.value)}>
              <option value="">keine (Standardtermin)</option>
              {schuljahr.abteilungen!.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          </Zeile>
        )}
        <Zeile label="Skala">
          <select value={skala} onChange={(e) => { setSkala(e.target.value as Notenskala); setSchluesselId('') }}>
            {Object.entries(skalaName).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </Zeile>
        <Zeile label="Notenschlüssel">
          <select value={schluesselId} onChange={(e) => setSchluesselId(e.target.value)}>
            <option value="">Standard</option>
            {schluesselListe.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
          </select>
        </Zeile>
        <Zeile label="Symbol">{sym ? <SymbolBild symbol={sym} groesse={34} /> : <span>–</span>}</Zeile>
        <SymbolWahl wert={sym} setze={(s) => { setSymbol(s); setSymbolGewaehlt(true) }} />
        <Zeile label="Farbe">
          <span style={{ display: 'flex', gap: 8 }}>
            {Object.entries(FARBEN).map(([k, c]) => (
              <button key={k} aria-label={k} onClick={() => setFarbe(k)} style={{ width: 24, height: 24, borderRadius: 12, background: c, border: farbe === k ? '3px solid var(--text)' : '0' }} />
            ))}
          </span>
        </Zeile>
      </Gruppe>
      <Gruppe titel="Gewichtung" unter="Kategorien und Gewichte kannst du jederzeit unter „Einstellungen“ ändern und beliebig viele hinzufügen.">
        <Zeile>
          <select style={{ maxWidth: '100%', textAlign: 'left', color: 'var(--text)' }} value={vorlage} onChange={(e) => setVorlage(Number(e.target.value))}>
            {VORLAGEN.map(([n], i) => <option key={i} value={i}>{n}</option>)}
          </select>
        </Zeile>
        <Schalter label="Import aus HeLP Desk anbieten" wert={prozess} setze={setProzess} />
        <div className="zeile"><span className="sehrklein">Kategorien: {(() => {
          const k = kategorien(); const s = k.reduce((a, [, g]) => a + g, 0)
          return k.map(([n, g]) => `${n} ${Math.round((g / s) * 100)} %`).join(' · ')
        })()}</span></div>
      </Gruppe>
      {gleichnamig && (
        <Gruppe titel="Klasse" unter={klasse ? `${q.klassenliste(klasse).length} Schüler werden übernommen. Name und Foto gelten für alle Fächer, Noten bleiben getrennt.${fach.trim() ? '' : ' Bitte oben noch das Fach eintragen.'}` : 'Es wird eine eigene Gruppe mit eigener Schülerliste angelegt.'}>
          {klasseVon ? <Zeile label={`Fächer bisher: ${q.klasse(gleichnamig).map((x) => x.fach || 'ohne Fach').join(', ')}`} />
            : <Schalter label={`Weiteres Fach der Klasse ${gleichnamig.name}`} wert={verbinden} setze={setVerbinden} />}
        </Gruppe>
      )}
      {!klasse && <Gruppe titel="Klassenlehrer" unter="Zeigt in der Klasse den Bereich „Orga“ mit Spalten zum Abhaken, z. B. Kopiergeld.">
        <Schalter label="Ich leite diese Klasse" wert={klassenlehrer} setze={setKlassenlehrer} />
      </Gruppe>}
      {!klasse && <Verknuepfung alt={bekannte(neueNamen, q, schuljahr.id)} wert={verknuepfen} setze={setVerknuepfen} />}
      {!klasse && <Gruppe titel="Schüler (optional)" unter={NAMEN_HILFE + ' Liste einfach hineinkopieren.'}>
        <Zeile><textarea value={namen} onChange={(e) => setNamen(e.target.value)} rows={6} placeholder={'Anna Bauer\nCelik, Ben'} /></Zeile>
      </Gruppe>}
      {!klasse && <SchuelerCSV text={namen} setze={setNamen} klasse={name} />}
    </Blatt>
  )
}

/** Zeigt, wer schon in einer anderen Klasse oder einem anderen Fach sitzt, und verknüpft ihn auf Wunsch. */
export function Verknuepfung({ alt, wert, setze }: { alt: (Schueler | undefined)[]; wert: boolean; setze: (b: boolean) => void }) {
  const q = useDaten()
  const da = alt.filter((s): s is Schueler => !!s)
  if (!da.length) return null
  const wo = [...new Set(da.map((s) => { const g = q.get<Lerngruppe>(s.lerngruppeId); return g ? [g.name, g.fach].filter(Boolean).join(' · ') : '' }))].filter(Boolean).join(', ')
  return (
    <Gruppe unter={wert ? 'Name und Foto gelten dann in allen Fächern und Kursen. Noten bleiben getrennt.' : 'Sie werden als eigene Personen angelegt.'}>
      <Schalter label={`${da.length} von ${alt.length} gibt es schon (${wo}): verknüpfen`} wert={wert} setze={setze} />
    </Gruppe>
  )
}

const NAMEN_HILFE = 'Eine Person pro Zeile: „Vorname Nachname“ oder „Nachname, Vorname“. Bei gemischten Kursen kannst du die Klasse in Klammern dahinter schreiben, das Geburtsdatum als *01.02.2008.'

export function SchuelerHinzufuegen({ lg }: { lg: Lerngruppe }) {
  const q = useDaten()
  const { schliessen } = useBlatt()
  const [text, setText] = useState('')
  const [verknuepfen, setVerknuepfen] = useState(true)
  const [ueberall, setUeberall] = useState(true)
  const namen = namenLesen(text)
  const alt = bekannte(namen, q, lg.schuljahrId, lg.id)
  const andere = q.klasse(lg).filter((x) => x.id !== lg.id)
  const hinzufuegen = () => {
    const neu = schuelerAnlegen(namen, q, lg, verknuepfen)
    const kopien = !ueberall ? [] : andere.flatMap((x) => {
      const da = new Set(q.schueler(x.id).map((s) => q.person(s)))
      return neu.filter((s) => !da.has(q.person(s))).map((s) => ({ ...s, id: neueId(), lerngruppeId: x.id, personId: q.person(s) }))
    })
    store.alleSchreiben([...neu, ...kopien])
    schliessen()
  }
  return (
    <Blatt titel="Schüler hinzufügen" links={<button className="knopf flach" onClick={schliessen}>Abbrechen</button>}
      rechts={<button className="knopf flach" disabled={!namen.length} onClick={hinzufuegen}>Hinzufügen</button>}>
      <Gruppe unter={NAMEN_HILFE + ' Fotos kannst du danach beim Schüler hinzufügen.'}>
        <Zeile><textarea autoFocus value={text} onChange={(e) => setText(e.target.value)} rows={8} placeholder={'Anna Bauer\nCelik, Ben (HBF W 25b) *01.02.2008'} /></Zeile>
      </Gruppe>
      <SchuelerCSV text={text} setze={setText} klasse={lg.name} vorhanden={q.schueler(lg.id)} />
      <Verknuepfung alt={alt} wert={verknuepfen} setze={setVerknuepfen} />
      {andere.length > 0 && <Gruppe><Schalter label={`Auch in ${andere.map((x) => x.fach || x.name).join(', ')} eintragen`} wert={ueberall} setze={setUeberall} /></Gruppe>}
    </Blatt>
  )
}
