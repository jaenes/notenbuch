import { useMemo, useRef, useState, type ChangeEvent, type ReactNode } from 'react'
import { store, useDaten } from '../daten/store'
import type { Lerngruppe, Schueler } from '../daten/modell'
import { bekannte, personAendern, schuelerAnlegen } from '../daten/klasse'
import { leererBericht, uebernehmen, zuordnen, type ImportBericht } from '../daten/importieren'
import { namenSpalten, normalisiert, type NamenZuordnung } from '../kern/importe'
import { alsNamenliste, dekodiere, leseTabelle, namenAusTabelle, notenSpalten, spalteLesen, spaltenTitel, spaltenZahl, type Notenspalte, type Rohtabelle, type TabellenName } from '../kern/tabellenimport'
import { BerichtAnzeige, KategorieWahl, NEU, zielKategorie } from './importe'
import { Verknuepfung } from './formulare'
import { Blatt, Gruppe, Schalter, Segment, Zeile, useBlatt, zeigeHinweis } from './basis'

const ganz = (n: { vorname: string; nachname: string }) => normalisiert(`${n.vorname} ${n.nachname}`)

function DateiKnopf({ geladen, children }: { geladen: (t: Rohtabelle, name: string) => void; children: ReactNode }) {
  const feld = useRef<HTMLInputElement>(null)
  const [fehler, setFehler] = useState<string | null>(null)
  const gewaehlt = async (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]
    e.target.value = '' // dieselbe Datei lässt sich danach erneut wählen
    if (!f) return
    setFehler(null)
    try {
      const puffer = await f.arrayBuffer()
      const [a, b] = new Uint8Array(puffer)
      if ((a === 0x50 && b === 0x4b) || (a === 0xd0 && b === 0xcf)) throw new Error('Das ist eine Excel-Datei. Bitte als CSV exportieren oder in Excel bzw. Numbers als CSV sichern.')
      geladen(leseTabelle(dekodiere(puffer)), f.name)
    } catch (err) { setFehler(err instanceof Error ? err.message : String(err)) }
  }
  return (
    <>
      <Zeile>
        <button className="link" onClick={() => feld.current?.click()}>{children}</button>
        <input ref={feld} type="file" hidden accept=".csv,.txt,.tsv,text/csv,text/plain,text/tab-separated-values" onChange={gewaehlt} />
      </Zeile>
      {fehler && <div className="hinweis" role="alert" style={{ color: 'var(--rot)' }}>⚠️ {fehler}</div>}
    </>
  )
}

/** Überschriftenzeile und Namensspalten prüfen und ändern */
function Aufbau({ t, setze, mitKlasse }: { t: Rohtabelle; setze: (t: Rohtabelle) => void; mitKlasse?: boolean }) {
  const spalte = (label: string, feld: keyof NamenZuordnung) => (
    <Zeile label={label}>
      <select value={t.spalten[feld] ?? ''} onChange={(e) => setze({ ...t, spalten: { ...t.spalten, [feld]: e.target.value === '' ? undefined : Number(e.target.value) } })}>
        <option value="">—</option>
        {Array.from({ length: spaltenZahl(t) }, (_, i) => <option key={i} value={i}>{spaltenTitel(t, i)}</option>)}
      </select>
    </Zeile>
  )
  return (
    <>
      <Zeile label="Überschriften">
        <select value={t.kopf} onChange={(e) => {
          const kopf = Number(e.target.value)
          const neu = kopf < 0 ? {} : namenSpalten(t.zeilen[kopf])
          setze({ ...t, kopf, spalten: Object.values(neu).some((x) => x != null) ? neu : t.spalten })
        }}>
          <option value={-1}>keine</option>
          {t.zeilen.slice(0, 15).map((z, i) => <option key={i} value={i}>{`Zeile ${i + 1}: ${z.filter(Boolean).slice(0, 3).join(', ').slice(0, 40)}`}</option>)}
        </select>
      </Zeile>
      {spalte('Vorname', 'vorname')}{spalte('Nachname', 'nachname')}{spalte('Ganzer Name', 'name')}{mitKlasse && <>{spalte('Klasse', 'klasse')}{spalte('Geburtsdatum', 'geburtsdatum')}</>}
    </>
  )
}

function UntisHilfe() {
  return (
    <details className="hinweis klein untis-hilfe">
      <summary>So kommst du in Untis an die Datei</summary>
      <ol><li>„Stammdaten“ auswählen</li><li>Klasse wählen</li><li>Unten auf „Berichte“ klicken</li><li>„Schüler“ wählen und als CSV sichern</li></ol>
      <p>Diese Datei heißt meist „Student_…“ und enthält auch das Geburtsdatum. In der Liste aus dem Unterricht („LessonStudentList…“) fehlt es.</p>
    </details>
  )
}

/** Schülerliste aus einer CSV-Datei ins Textfeld übernehmen – dort lässt sie sich noch ändern. */
export function SchuelerCSV({ text, setze, klasse, vorhanden = [] }: { text: string; setze: (t: string) => void; klasse?: string; vorhanden?: Schueler[] }) {
  const [datei, setDatei] = useState<{ t: Rohtabelle; name: string; davor: string; nur: string } | null>(null)
  const q = useDaten()
  const da = new Set(vorhanden.map(ganz))
  const auswerten = (t: Rohtabelle, nur: string) => {
    const alle = namenAusTabelle(t)
    const gewaehlt = alle.filter((n) => !nur || n.klasse === nur)
    const neu = gewaehlt.filter((n) => !da.has(ganz(n)))
    // Wer schon in der Gruppe ist: fehlende oder andere Geburtsdaten; gleiche Namen sind nicht eindeutig
    const geboren = gewaehlt.flatMap((n) => {
      const s = vorhanden.filter((x) => ganz(x) === ganz(n))
      return n.geburtsdatum && s.length === 1 && gewaehlt.filter((x) => ganz(x) === ganz(n)).length === 1 && q.geburtsdatum(s[0]) !== n.geburtsdatum
        ? [{ s: s[0], geburtsdatum: n.geburtsdatum }] : []
    })
    return { geboren, mitDatum: neu.filter((n) => n.geburtsdatum).length, klassen: [...new Set(alle.flatMap((n) => n.klasse ?? []))], neu, doppelt: gewaehlt.length - neu.length }
  }
  const uebernimm = (d: NonNullable<typeof datei>) => {
    setDatei(d)
    setze([d.davor, alsNamenliste(auswerten(d.t, d.nur).neu)].filter(Boolean).join('\n'))
  }
  const passend = (t: Rohtabelle) => auswerten(t, '').klassen.find((k) => klasse && normalisiert(k) === normalisiert(klasse)) ?? ''
  const stand = datei && auswerten(datei.t, datei.nur)
  return (
    <Gruppe titel="Aus CSV-Datei" unter={datei ? 'Die Namen stehen jetzt im Textfeld. Dort kannst du sie vor dem Sichern noch ändern oder löschen.' : 'Eine Schülerliste aus Untis oder eine Excel-Liste, als CSV gesichert. Geburtsdaten werden mit übernommen.'}>
      <UntisHilfe />
      <DateiKnopf geladen={(t, name) => uebernimm({ t, name, davor: datei ? datei.davor : text.trim(), nur: passend(t) })}>{datei ? 'Andere Datei wählen …' : '⤓ CSV-Datei wählen …'}</DateiKnopf>
      {datei && stand && <>
        <div className="hinweis" role="status" style={stand.neu.length ? undefined : { color: 'var(--orange)' }}>
          {datei.name}: {stand.neu.length} neue Namen{stand.mitDatum ? ` (${stand.mitDatum} mit Geburtsdatum)` : ''}{stand.doppelt ? `, ${stand.doppelt} sind schon in der Gruppe` : ''}{!stand.neu.length && !stand.doppelt ? '. Bitte die Spalten unten prüfen.' : ''}
        </div>
        {stand.geboren.length > 0 && <Zeile><button className="link" onClick={() => {
          store.alleSchreiben(stand.geboren.flatMap(({ s, geburtsdatum }) => personAendern(q, s, { geburtsdatum })))
          zeigeHinweis(`${stand.geboren.length} ${stand.geboren.length === 1 ? 'Geburtsdatum' : 'Geburtsdaten'} eingetragen`)
        }}>🎂 {stand.geboren.length} {stand.geboren.length === 1 ? 'Geburtsdatum' : 'Geburtsdaten'} bei vorhandenen Schülern eintragen</button></Zeile>}
        {datei.t.spalten.geburtsdatum == null && <div className="hinweis klein">In dieser Datei stehen keine Geburtsdaten. Der Untis-Weg oben liefert eine Liste mit Geburtsdatum.</div>}
        {stand.klassen.length > 1 && <Zeile label="Nur Klasse">
          <select value={datei.nur} onChange={(e) => uebernimm({ ...datei, nur: e.target.value })}>
            <option value="">alle</option>
            {stand.klassen.map((k) => <option key={k} value={k}>{k}</option>)}
          </select>
        </Zeile>}
        <Aufbau t={datei.t} setze={(t) => uebernimm({ ...datei, t, nur: passend(t) })} mitKlasse />
      </>}
    </Gruppe>
  )
}

function NurNoten({ ausgelassen }: { ausgelassen: Notenspalte[] }) {
  return (
    <Gruppe>
      <div className="hinweis" role="status"><span aria-hidden>ℹ️</span><span><strong>Es werden nur Noten übernommen.</strong> Raster, Punkte und Prozentwerte aus iDoceo bleiben außen vor.
        {ausgelassen.length > 0 && <span className="klein" style={{ display: 'block', marginTop: 4 }}>Ausgelassen: {ausgelassen.map((s) => s.titel).join(', ')}</span>}</span></div>
    </Gruppe>
  )
}

/** Klassenliste mit Noten aus iDoceo: Spalten auswählen, prüfen, als Leistungen übernehmen. */
export function IdoceoImport({ lg, hj: hjStart }: { lg: Lerngruppe; hj: 1 | 2 }) {
  const q = useDaten()
  const { schliessen } = useBlatt()
  const regeln = q.regeln(lg)
  const kats = q.kategorien(lg.id)
  const [t, setT] = useState<Rohtabelle | null>(null)
  const [dateiname, setDateiname] = useState('')
  const [spalten, setSpalten] = useState<Notenspalte[]>([])
  const [ziele, setZiele] = useState<Record<number, string>>({})
  const [kategorie, setKategorie] = useState(kats.find((k) => /sonstig|mündlich/i.test(k.name))?.id ?? kats[0]?.id ?? NEU)
  const [neuName, setNeuName] = useState('Sonstige Leistungen')
  const [hj, setHj] = useState<1 | 2>(hjStart)
  const [nachnameZuerst, setNachnameZuerst] = useState(false)
  const [anlegen, setAnlegen] = useState(() => q.schueler(lg.id).length === 0)
  const [verknuepfen, setVerknuepfen] = useState(true)
  const [ergebnis, setErgebnis] = useState<{ bericht: ImportBericht; unlesbar: string[] } | null>(null)

  const arbeiten = kats.find((k) => /klassenarbeit|klausur|schriftlich/i.test(k.name))
  const lade = (neu: Rohtabelle) => {
    const sp = notenSpalten(neu, regeln)
    setT(neu); setSpalten(sp)
    setZiele(arbeiten ? Object.fromEntries(sp.filter((s) => /klassenarbeit|klausur|schulaufgabe|^ka\b/i.test(s.titel)).map((s) => [s.index, arbeiten.id])) : {})
  }
  const hjVon = (s: Notenspalte) => s.halbjahr ?? hj
  const namen = useMemo(() => (t ? namenAusTabelle(t, nachnameZuerst) : []), [t, nachnameZuerst])
  const bekannt = (n: TabellenName) => !!zuordnen({ vorname: n.vorname, nachname: n.nachname, fehlt: false }, lg)
  const fremde = ergebnis ? [] : namen.filter((n) => !bekannt(n))
  // gleiche Namen lassen sich nicht sicher zuordnen
  const doppelt = [...new Set(namen.filter((n, i) => namen.some((m, j) => j !== i && ganz(m) === ganz(n))).map((n) => `${n.vorname} ${n.nachname}`))]
  const waehlbar = spalten.filter((s) => !s.keineNoten)
  const ausgelassen = spalten.filter((s) => s.keineNoten)
  const aktiv = spalten.filter((s) => s.aktiv)
  const fehlerIn = (s: Notenspalte) => !s.titel.trim() ? 'Titel fehlt'
    : spalten.some((x) => x !== s && x.aktiv && hjVon(x) === hjVon(s) && x.titel.trim() === s.titel.trim()) ? 'Titel kommt doppelt vor' : undefined
  const bereit = !!t && !ergebnis && !doppelt.length && aktiv.every((s) => !fehlerIn(s)) && (aktiv.length > 0 || (anlegen && fremde.length > 0))
  const aendern = (i: number, a: Partial<Notenspalte>) => setSpalten(spalten.map((s) => (s.index === i ? { ...s, ...a } : s)))

  const importieren = () => {
    if (!t) return
    const bericht = leererBericht()
    const unlesbar: string[] = []
    if (anlegen && fremde.length) {
      store.alleSchreiben(schuelerAnlegen(fremde, q, lg, verknuepfen))
      bericht.neueSchueler = fremde.length
    }
    const neueKategorie = aktiv.some((s) => (ziele[s.index] ?? kategorie) === NEU) ? zielKategorie(lg, NEU, neuName) : undefined
    for (const s of aktiv) {
      const id = ziele[s.index] ?? kategorie
      const k = id === NEU ? neueKategorie : zielKategorie(lg, id, neuName)
      if (!k) continue
      const r = spalteLesen(t, s, namen, regeln)
      unlesbar.push(...r.unlesbar)
      uebernehmen(r.bewertung, 'iDoceo', lg, k, hjVon(s), false, bericht)
    }
    setErgebnis({ bericht, unlesbar })
  }

  return (
    <Blatt titel="Import aus iDoceo" links={<button className="knopf flach" onClick={schliessen}>{ergebnis ? 'Schließen' : 'Abbrechen'}</button>}
      rechts={t && !ergebnis && <button className="knopf flach" disabled={!bereit} onClick={importieren}>Importieren</button>}>
      {ergebnis ? <>
        <BerichtAnzeige b={ergebnis.bericht} />
        <NurNoten ausgelassen={ausgelassen} />
        {ergebnis.unlesbar.length > 0 && <Gruppe titel="Nicht als Note lesbar" unter="Diese Zellen sind im Notenbuch leer geblieben. Bitte bei Bedarf von Hand eintragen.">
          {ergebnis.unlesbar.map((u, i) => <Zeile key={i} label={u} />)}
        </Gruppe>}
      </> : <>
        <Gruppe unter={t ? undefined : 'In iDoceo die Klasse als CSV exportieren und die Datei hier wählen. Es werden nur Noten übernommen, keine Raster, Punkte oder Prozentwerte. Du siehst zuerst eine Vorschau, vorher wird nichts eingetragen.'}>
          <DateiKnopf geladen={(neu, name) => { lade(neu); setDateiname(name) }}>{t ? 'Andere Datei wählen …' : '⤓ CSV-Datei wählen …'}</DateiKnopf>
          {t && <div className="hinweis" role="status">{dateiname}: {namen.length} Schüler, {waehlbar.filter((s) => !s.grund).length} Spalten mit Noten</div>}
        </Gruppe>
        {t && <NurNoten ausgelassen={ausgelassen} />}
        {t && <>
          <Gruppe titel="Aufbau der Datei"><Aufbau t={t} setze={lade} />
            {t.spalten.name != null && t.spalten.vorname == null && t.spalten.nachname == null && <Schalter label="Nachname steht vorn" wert={nachnameZuerst} setze={setNachnameZuerst} />}
          </Gruppe>
          {doppelt.length > 0 && <Gruppe><div className="hinweis" style={{ color: 'var(--rot)' }}>⚠️ Mehrfach in der Datei: {doppelt.join(', ')}. Bitte in der Datei unterscheidbar machen oder die Namensspalten prüfen.</div></Gruppe>}
          {fremde.length > 0 && <>
            <Gruppe titel={`Noch nicht in ${lg.name}`} unter={anlegen ? 'Sie werden beim Import angelegt.' : 'Ohne Anlegen werden ihre Noten nicht übernommen.'}>
              <Schalter label={`${fremde.length} Schüler neu anlegen`} wert={anlegen} setze={setAnlegen} />
              <div className="hinweis klein">{fremde.map((n) => `${n.vorname} ${n.nachname}`.trim()).join(', ')}</div>
            </Gruppe>
            {anlegen && <Verknuepfung alt={bekannte(fremde, q, lg.schuljahrId, lg.id)} wert={verknuepfen} setze={setVerknuepfen} />}
          </>}
          <Gruppe titel="Ziel" unter="Erneuter Import mit gleichem Titel aktualisiert die Leistung, statt sie doppelt anzulegen.">
            <KategorieWahl lg={lg} wert={kategorie} setze={setKategorie} neuName={neuName} setzeNeuName={setNeuName} />
            {aktiv.some((s) => !s.halbjahr) || !aktiv.length
              ? <Zeile label="Halbjahr"><Segment werte={[[1, '1. HJ'], [2, '2. HJ']]} wert={hj} setze={setHj} /></Zeile>
              : <Zeile label="Halbjahr"><span className="klein">aus der Datei: {([1, 2] as const).map((h) => `${aktiv.filter((s) => s.halbjahr === h).length} im ${h}. HJ`).join(', ')}</span></Zeile>}
          </Gruppe>
          {!waehlbar.length && <Gruppe titel="Spalten"><div className="hinweis">Keine Spalten mit Noten gefunden. Bitte den Aufbau oben prüfen.</div></Gruppe>}
          {waehlbar.map((s) => {
            const fehler = s.aktiv ? fehlerIn(s) : undefined
            const { bewertung, unlesbar } = spalteLesen(t, s, namen, regeln)
            return (
              <Gruppe key={s.index}>
                <Schalter wert={s.aktiv} setze={(aktiv) => aendern(s.index, { aktiv })} label={<><strong>{s.titel || 'Ohne Titel'}</strong><div className="sehrklein">
                  {s.aktiv ? [`${bewertung.eintraege.length} Noten`, unlesbar.length && `${unlesbar.length} nicht lesbar`, bewertung.eintraege.slice(0, 4).map((e) => (e.wert!.art === 'note' ? e.wert!.text : '')).join(' · ')].filter(Boolean).join(' · ') : s.grund ?? 'wird nicht übernommen'}</div></>} />
                {s.aktiv && <>
                  <Zeile label="Titel"><input value={s.titel} onChange={(e) => aendern(s.index, { titel: e.target.value })} /></Zeile>
                  <Zeile label="Halbjahr"><Segment werte={[[1, '1. HJ'], [2, '2. HJ']]} wert={hjVon(s)} setze={(halbjahr) => aendern(s.index, { halbjahr })} /></Zeile>
                  <Zeile label={<>Datum{!s.datum && <div className="sehrklein">leer = heute, bei erneutem Import wie bisher</div>}</>}><input type="date" value={s.datum ?? ''} onChange={(e) => aendern(s.index, { datum: e.target.value || undefined })} /></Zeile>
                  <Zeile label="Kategorie">
                    <select value={ziele[s.index] ?? ''} onChange={(e) => { const { [s.index]: _, ...rest } = ziele; setZiele(e.target.value ? { ...rest, [s.index]: e.target.value } : rest) }}>
                      <option value="">wie oben</option>
                      {kats.map((k) => <option key={k.id} value={k.id}>{k.name}</option>)}
                    </select>
                  </Zeile>
                </>}
                {fehler && <div className="hinweis" style={{ color: 'var(--orange)' }}>⚠️ {fehler}</div>}
              </Gruppe>
            )
          })}
        </>}
      </>}
    </Blatt>
  )
}
