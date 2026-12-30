import { useMemo, useState } from 'react'
import { store, useDaten } from '../daten/store'
import type { Kategorie, Lerngruppe } from '../daten/modell'
import { Blatt, Gruppe, Schalter, Segment, ZahlFeld, Zeile, useBlatt } from './basis'
import { anzeigename, leseCSV, leseHelpDesk, vorschlag, zuBewertung, type CSVTabelle, type ImportPaket, type Rohwert, type Zuordnung } from '../kern/importe'
import { normalisiert } from '../kern/importe'
import { leererBericht, uebernehmen, zuordnen, type ImportBericht } from '../daten/importieren'
import { zahlText } from '../kern/notenformat'

/** Datei wählen und je nach Art die passende Vorschau zeigen. */
export function DateiImport({ lg, hj, art }: { lg: Lerngruppe; hj: 1 | 2; art: 'helpdesk' | 'csv' }) {
  const [fehler, setFehler] = useState<string | null>(null)
  const [paket, setPaket] = useState<ImportPaket | null>(null)
  const [tabelle, setTabelle] = useState<{ t: CSVTabelle; name: string } | null>(null)

  if (paket) return <HelpDeskVorschau lg={lg} hj={hj} paket={paket} />
  if (tabelle) return <CSVVorschau lg={lg} hj={hj} t={tabelle.t} dateiname={tabelle.name} />

  const gewaehlt = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]
    if (!f) return
    setFehler(null)
    try {
      const puffer = await f.arrayBuffer()
      let text = new TextDecoder('utf-8', { fatal: false }).decode(puffer)
      if (text.includes('�')) text = new TextDecoder('windows-1252').decode(puffer) // Excel-CSV
      if (art === 'helpdesk') setPaket(leseHelpDesk(text))
      else {
        const t = leseCSV(text)
        if (!t.kopf.length) throw new Error('Die Datei enthält keine Tabelle.')
        setTabelle({ t, name: f.name.replace(/\.[^.]+$/, '') })
      }
    } catch (err) {
      setFehler(err instanceof Error ? err.message : String(err))
    }
  }
  return (
    <Blatt titel={art === 'helpdesk' ? 'Import aus HeLP Desk' : 'Import aus Correcto / CSV'}>
      <Gruppe unter={art === 'helpdesk'
        ? 'JSON-Export aus HeLP Desk wählen (Format „help-desk/prozessnoten“). Vor dem Übernehmen siehst du eine Vorschau.'
        : 'In Correcto die Ergebnisse als CSV exportieren und hier wählen. Spalten werden erkannt und lassen sich anpassen.'}>
        <Zeile><input type="file" accept={art === 'helpdesk' ? '.json,application/json' : '.csv,.txt,.tsv,text/csv,text/plain'} onChange={gewaehlt} /></Zeile>
      </Gruppe>
      {fehler && <Gruppe><div className="hinweis" style={{ color: 'var(--rot)' }}>⚠️ {fehler}</div></Gruppe>}
    </Blatt>
  )
}

export function BerichtAnzeige({ b }: { b: ImportBericht }) {
  return (
    <Gruppe titel="Ergebnis">
      <div className="hinweis" style={{ color: 'var(--gruen)' }}>✅ {b.neueLeistungen} neu, {b.aktualisierteLeistungen} aktualisiert, {b.eintraege} Einträge übernommen</div>
      {b.neueSchueler > 0 && <div className="hinweis">{b.neueSchueler} Schüler neu angelegt</div>}
      {b.nichtZugeordnet.length > 0 && <div className="hinweis" style={{ color: 'var(--orange)' }}>Nicht übernommen (unbekannt): {[...new Set(b.nichtZugeordnet)].join(', ')}</div>}
      {b.ungueltig.length > 0 && <div className="hinweis" style={{ color: 'var(--rot)' }}>Ungültige Werte: {b.ungueltig.join(', ')}</div>}
    </Gruppe>
  )
}

export const NEU = '__neu__'

export function KategorieWahl({ lg, wert, setze, neuName, setzeNeuName }: { lg: Lerngruppe; wert: string; setze: (s: string) => void; neuName: string; setzeNeuName: (s: string) => void }) {
  const q = useDaten()
  return (
    <>
      <Zeile label="Kategorie">
        <select value={wert} onChange={(e) => setze(e.target.value)}>
          {q.kategorien(lg.id).map((k) => <option key={k.id} value={k.id}>{k.name}</option>)}
          <option value={NEU}>Neue Kategorie …</option>
        </select>
      </Zeile>
      {wert === NEU && <Zeile><input className="links" value={neuName} onChange={(e) => setzeNeuName(e.target.value)} placeholder="Name der neuen Kategorie" /></Zeile>}
    </>
  )
}

export function zielKategorie(lg: Lerngruppe, id: string, neuName: string): Kategorie | undefined {
  const q = store.getSnapshot()
  if (id !== NEU) return q.kategorien(lg.id).find((k) => k.id === id)
  return store.anlegen<Kategorie>({ typ: 'kategorie', lerngruppeId: lg.id, name: neuName.trim() || 'Import', gewicht: 20, sortierung: q.kategorien(lg.id).length })
}

function HelpDeskVorschau({ lg, hj: hjStart, paket }: { lg: Lerngruppe; hj: 1 | 2; paket: ImportPaket }) {
  const q = useDaten()
  const { schliessen } = useBlatt()
  const kats = q.kategorien(lg.id)
  const gewuenscht = paket.bewertungen.find((b) => b.kategorie)?.kategorie
  const passend = gewuenscht ? kats.find((k) => normalisiert(k.name) === normalisiert(gewuenscht)) : undefined
  // Standardziel: „Sonstige Leistungen“ – keine eigene Prozessnoten-Kategorie
  const sonstige = kats.find((k) => /sonstig|mündlich/i.test(k.name))
  const [kategorie, setKategorie] = useState(passend?.id ?? sonstige?.id ?? kats[kats.length - 1]?.id ?? NEU)
  const [neuName, setNeuName] = useState('Sonstige Leistungen')
  const [hj, setHj] = useState<1 | 2>((paket.bewertungen.find((b) => b.halbjahr)?.halbjahr as 1 | 2) ?? hjStart)
  const [auswahl, setAuswahl] = useState(() => new Set(paket.bewertungen.map((_, i) => i)))
  const [neueSchueler, setNeueSchueler] = useState(false)
  const [bericht, setBericht] = useState<ImportBericht | null>(null)
  const unbekannt = [...new Set(paket.bewertungen.flatMap((b) => b.eintraege).filter((e) => !zuordnen(e, lg)).map(anzeigename))]

  const importieren = () => {
    const k = zielKategorie(lg, kategorie, neuName)
    if (!k) return
    const b = leererBericht()
    paket.bewertungen.forEach((bew, i) => { if (auswahl.has(i)) uebernehmen(bew, paket.quelle, lg, k, (bew.halbjahr as 1 | 2) ?? hj, neueSchueler, b) })
    setBericht(b)
  }
  return (
    <Blatt titel={`Import: ${paket.quelle}`} links={<button className="knopf flach" onClick={schliessen}>{bericht ? 'Schließen' : 'Abbrechen'}</button>}
      rechts={<button className="knopf flach" disabled={!!bericht || auswahl.size === 0} onClick={importieren}>Importieren</button>}>
      {paket.skala && paket.skala !== lg.skala && paket.skala !== 'prozent' && (
        <Gruppe><div className="hinweis" style={{ color: 'var(--orange)' }}>⚠️ Die Datei ist in „{paket.skala}“, die Lerngruppe in „{lg.skala}“. Bitte Werte prüfen.</div></Gruppe>
      )}
      <Gruppe titel="Ziel" unter="Erneuter Import mit gleichem Titel aktualisiert die Leistung, statt sie doppelt anzulegen.">
        <KategorieWahl lg={lg} wert={kategorie} setze={setKategorie} neuName={neuName} setzeNeuName={setNeuName} />
        <Zeile label="Halbjahr"><Segment werte={[[1, '1. HJ'], [2, '2. HJ']]} wert={hj} setze={setHj} /></Zeile>
        <Schalter label="Unbekannte Namen als neue Schüler anlegen" wert={neueSchueler} setze={setNeueSchueler} />
      </Gruppe>
      <Gruppe titel="Bewertungen">
        {paket.bewertungen.map((b, i) => {
          const zug = b.eintraege.filter((e) => zuordnen(e, lg)).length
          return (
            <Zeile key={i} label={<>{b.titel}<div className="sehrklein" style={zug < b.eintraege.length ? { color: 'var(--orange)' } : undefined}>
              {b.datum?.split('-').reverse().join('.') ?? 'ohne Datum'} · {b.eintraege.length} Einträge · {zug} zugeordnet{b.gewicht !== 1 ? ` · ×${zahlText(b.gewicht)}` : ''}</div></>}>
              <input type="checkbox" className="schalter" checked={auswahl.has(i)} onChange={(e) => {
                const n = new Set(auswahl); if (e.target.checked) n.add(i); else n.delete(i); setAuswahl(n)
              }} />
            </Zeile>
          )
        })}
      </Gruppe>
      {unbekannt.length > 0 && <Gruppe titel="Nicht zugeordnet">{unbekannt.map((n) => <Zeile key={n} label={n} />)}</Gruppe>}
      {bericht && <BerichtAnzeige b={bericht} />}
    </Blatt>
  )
}

const rohText = (w?: Rohwert) => !w ? 'fehlt' : w.art === 'note' ? `Note ${w.text}` : w.art === 'punkte' ? `${zahlText(w.wert)} P` : `${zahlText(w.wert)} %`

function CSVVorschau({ lg, hj: hjStart, t, dateiname }: { lg: Lerngruppe; hj: 1 | 2; t: CSVTabelle; dateiname: string }) {
  const q = useDaten()
  const { schliessen } = useBlatt()
  const [z, setZ] = useState<Zuordnung>(() => vorschlag(t.kopf))
  const [titel, setTitel] = useState(dateiname)
  const [maxPunkte, setMaxPunkte] = useState<number | undefined>()
  const [kategorie, setKategorie] = useState(q.kategorien(lg.id)[0]?.id ?? NEU)
  const [neuName, setNeuName] = useState('Klassenarbeiten')
  const [hj, setHj] = useState<1 | 2>(hjStart)
  const [bericht, setBericht] = useState<ImportBericht | null>(null)
  const bewertung = useMemo(() => zuBewertung(t, z, titel, maxPunkte), [t, z, titel, maxPunkte])
  const spalte = (label: string, feld: keyof Zuordnung) => (
    <Zeile label={label}>
      <select value={z[feld] ?? ''} onChange={(e) => setZ({ ...z, [feld]: e.target.value === '' ? undefined : Number(e.target.value) })}>
        <option value="">—</option>
        {t.kopf.map((k, i) => <option key={i} value={i}>{k || `Spalte ${i + 1}`}</option>)}
      </select>
    </Zeile>
  )
  return (
    <Blatt titel={`Import: ${dateiname}`} links={<button className="knopf flach" onClick={schliessen}>{bericht ? 'Schließen' : 'Abbrechen'}</button>}
      rechts={<button className="knopf flach" disabled={!!bericht || !titel.trim() || (z.punkte != null && !(maxPunkte! > 0))} onClick={() => {
        const k = zielKategorie(lg, kategorie, neuName)
        if (!k) return
        const b = leererBericht()
        uebernehmen(bewertung, 'Correcto/CSV', lg, k, hj, false, b)
        setBericht(b)
      }}>Importieren</button>}>
      <Gruppe titel="Leistung">
        <Zeile><input className="links" value={titel} onChange={(e) => setTitel(e.target.value)} placeholder="Titel" /></Zeile>
        <KategorieWahl lg={lg} wert={kategorie} setze={setKategorie} neuName={neuName} setzeNeuName={setNeuName} />
        <Zeile label="Halbjahr"><Segment werte={[[1, '1. HJ'], [2, '2. HJ']]} wert={hj} setze={setHj} /></Zeile>
        {z.punkte != null && <Zeile label="Gesamtpunkte"><ZahlFeld wert={maxPunkte} setze={setMaxPunkte} platzhalter="nötig" /></Zeile>}
      </Gruppe>
      <Gruppe titel="Spalten">
        {spalte('Vorname', 'vorname')}{spalte('Nachname', 'nachname')}{spalte('Ganzer Name', 'name')}
        {spalte('Punkte', 'punkte')}{spalte('Note', 'note')}{spalte('Prozent', 'prozent')}
      </Gruppe>
      <Gruppe titel={`Vorschau (${bewertung.eintraege.length} Zeilen)`}>
        {bewertung.eintraege.slice(0, 60).map((e, i) => (
          <Zeile key={i} label={<>{zuordnen(e, lg) ? '✅' : '❓'} {anzeigename(e)}</>}><span className="klein">{rohText(e.wert)}</span></Zeile>
        ))}
      </Gruppe>
      {bericht && <BerichtAnzeige b={bericht} />}
    </Blatt>
  )
}
