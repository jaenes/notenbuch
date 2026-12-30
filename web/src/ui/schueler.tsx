import { useRef, useState } from 'react'
import { store, useDaten } from '../daten/store'
import type { Lerngruppe, Schueler, Ueberschreibung } from '../daten/modell'
import { Avatar, Blatt, Gruppe, Note, NotenFeld, Schalter, Segment, Zeile, bestaetigen, useBlatt, zeigeHinweis } from './basis'
import { dezimal, zahlText, type Rechenregeln } from '../kern/notenformat'
import { runden } from '../kern/rechner'
import { heuteISO, kurzDatum } from '../kern/notenschluss'
import { EintragBlatt } from './eintrag'
import { personAendern } from '../daten/klasse'
import { SchuelerHinzufuegen } from './formulare'
import { versucheAnzahl, versucheText, zusaetzeVon } from '../kern/help'
import { PdfExport } from './pdfexport'
import { StatusMarke } from './statusmarke'
import { geordnet, namePasst } from '../kern/namen'
import { useOrdnung } from './namen'
import { GeburtstagMarke } from './geburtstag'

export function SchuelerListe({ lg, aktuell, suche }: { lg: Lerngruppe; aktuell: 1 | 2; suche: string }) {
  const ordnung = useOrdnung()
  const q = useDaten()
  const { oeffnen } = useBlatt()
  const regeln = q.regeln(lg)
  const liste = geordnet(q.schueler(lg.id), ordnung).filter((s) => namePasst(s, suche))
  return (
    <div className="seite">
      <Gruppe>
        {!liste.length && suche && <div className="zeile"><span className="klein">Kein Name passt zu „{suche}“.</span></div>}
        {liste.map((s) => {
          const e = q.ergebnis(lg, s, aktuell)
          const e1 = q.ergebnis(lg, s, 1)
          return (
            <div key={s.id} className="zeile klickbar" onClick={() => oeffnen(<SchuelerDetail id={s.id} hj={aktuell} />)}>
              <Avatar s={s} groesse={42} />
              <div className="label">
                <strong>{s.vorname} {s.nachname}</strong> <GeburtstagMarke s={s} />
                <div className="klein">{e.berechneterSchnitt != null ? `Schnitt ${aktuell}. HJ ${dezimal(e.berechneterSchnitt)}` : `${aktuell}. HJ: noch keine Noten`}</div>
              </div>
              {aktuell === 2 && (
                <span className="hj-note"><span className="sehrklein">1. HJ</span><Note wert={e1.zeugnisnote} regeln={regeln} markiert={e1.ueberschriebeneZeugnisnote != null} /></span>
              )}
              <span className="hj-note"><span className="sehrklein">{aktuell}. HJ</span><Note wert={e.zeugnisnote} regeln={regeln} gross markiert={e.ueberschriebeneZeugnisnote != null} /></span>
            </div>
          )
        })}
        <div className="zeile"><button className="link" onClick={() => oeffnen(<SchuelerHinzufuegen lg={lg} />)}>＋ Schüler hinzufügen</button></div>
      </Gruppe>
    </div>
  )
}

/** Foto verkleinern (max. 600 px, JPEG) – hält Speicher und Sync klein. */
async function fotoVerkleinern(datei: File, max = 600): Promise<string> {
  const bild = await createImageBitmap(datei)
  const f = Math.min(1, max / Math.max(bild.width, bild.height))
  const c = document.createElement('canvas')
  c.width = Math.round(bild.width * f)
  c.height = Math.round(bild.height * f)
  c.getContext('2d')!.drawImage(bild, 0, 0, c.width, c.height)
  return c.toDataURL('image/jpeg', 0.8)
}

export function SchuelerDetail({ id, hj: hjStart }: { id: string; hj: 1 | 2 }) {
  const q = useDaten()
  const { oeffnen, schliessen } = useBlatt()
  const [hj, setHj] = useState<1 | 2>(hjStart)
  const kamera = useRef<HTMLInputElement>(null)
  const galerie = useRef<HTMLInputElement>(null)
  const s = q.get<Schueler>(id)
  const lg = q.get<Lerngruppe>(s?.lerngruppeId)
  if (!s || !lg) return <Blatt titel="–"><p>Gelöscht.</p></Blatt>
  const regeln = q.regeln(lg)
  const erg = q.ergebnis(lg, s, hj)
  const andere = q.geschwister(s)
  const wo = (x: Schueler) => { const g = q.get<Lerngruppe>(x.lerngruppeId); return g ? [g.name, g.fach].filter(Boolean).join(' · ') : '–' }
  const person = (a: Parameters<typeof personAendern>[2]) => store.alleSchreiben(personAendern(store.getSnapshot(), store.get<Schueler>(s.id) ?? s, a))
  const leistungen = q.leistungenFuerZeugnis(lg, hj).filter((l) => !l.geplant)

  const fotoGewaehlt = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    try { person({ foto: await fotoVerkleinern(f) }) } catch { zeigeHinweis('Das Foto konnte nicht gelesen werden.') }
  }

  return (
    <Blatt titel={`${s.vorname} ${s.nachname}`} rechts={<button className="knopf flach" onClick={schliessen}>Fertig</button>}>
      <Gruppe>
        <div className="zeile" style={{ gap: 16 }}>
          <Avatar s={s} groesse={84} />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, alignItems: 'flex-start' }}>
            <button className="link" onClick={() => kamera.current?.click()}>📷 Foto aufnehmen</button>
            <button className="link" onClick={() => galerie.current?.click()}>🖼 Foto wählen</button>
            {s.foto && <button className="link" style={{ color: 'var(--rot)' }} onClick={() => person({ foto: undefined })}>Foto entfernen</button>}
            <input ref={kamera} type="file" accept="image/*" capture="user" hidden onChange={fotoGewaehlt} />
            <input ref={galerie} type="file" accept="image/*" hidden onChange={fotoGewaehlt} />
          </div>
        </div>
        <Zeile label="Vorname"><input value={s.vorname} onChange={(e) => person({ vorname: e.target.value })} /></Zeile>
        <Zeile label="Nachname"><input value={s.nachname} onChange={(e) => person({ nachname: e.target.value })} /></Zeile>
        <Zeile label="Stammklasse"><input value={s.klasse ?? ''} placeholder={lg.name} onChange={(e) => person({ klasse: e.target.value || undefined })} /></Zeile>
        <Zeile label={<>Geburtsdatum <GeburtstagMarke s={s} text /></>}><input type="date" aria-label="Geburtsdatum" min="1900-01-01" max={heuteISO()} value={q.geburtsdatum(s) ?? ''} onChange={(e) => person({ geburtsdatum: e.target.value || undefined })} /></Zeile>
        <Zeile><textarea value={s.notiz} rows={2} placeholder="Notiz" onChange={(e) => store.aendern(s, { notiz: e.target.value })} /></Zeile>
      </Gruppe>

      {andere.length > 0 && (
        <Gruppe titel="Auch in" unter="Name, Foto, Stammklasse und Geburtsdatum gelten überall, Noten und Notiz nur im jeweiligen Fach.">
          {andere.map((x) => <Zeile key={x.id} label={wo(x)} onClick={() => oeffnen(<SchuelerDetail id={x.id} hj={hjStart} />)}><span className="klein">›</span></Zeile>)}
        </Gruppe>
      )}

      <Gruppe titel="Zeugnis" unter={lg.jahresnoteAusBeidenHalbjahren && hj === 2 ? `Jahresnote: 1. HJ ${Math.round(lg.anteilHalbjahr1 ?? 50)} % · 2. HJ ${Math.round(100 - (lg.anteilHalbjahr1 ?? 50))} %. „Schnitt“ ist der gewichtete Jahresschnitt.` : undefined}>
        <div style={{ padding: 10 }}><Segment breit werte={[[1, '1. Halbjahr'], [2, '2. Halbjahr']]} wert={hj} setze={setHj} /></div>
        <Zeile label="Schnitt (ungerundet)"><Note wert={erg.berechneterSchnitt} regeln={regeln} dezimal /></Zeile>
        <Zeile label="Berechnete Zeugnisnote"><Note wert={erg.berechneteZeugnisnote} regeln={regeln} gross /></Zeile>
        <Ueberschreiben s={s} hj={hj} titel="Zeugnisnote von Hand" regeln={regeln} vorschlag={erg.berechneteZeugnisnote} />
        <Zeile><button className="link" onClick={() => oeffnen(<PdfExport lgId={lg.id} hj={hj} schuelerId={s.id} />)}>Notenblatt als PDF …</button></Zeile>
      </Gruppe>

      {erg.kategorien.map((k) => (
        <Gruppe key={k.id} titel={k.name} rechts={k.wirksamerAnteil != null ? `zählt ${Math.round(k.wirksamerAnteil * 100)} %` : 'zählt nicht'}>
          {leistungen.filter((l) => l.kategorieId === k.id).map((l) => {
            const e = q.eintragZaehlend(l, s.id)
            return (
              <div key={l.id} className="zeile klickbar" onClick={() => oeffnen(<EintragBlatt leistungId={l.id} schuelerId={s.id} />)}>
                <div className="label">{l.titel}<div className="sehrklein">{kurzDatum(l.datum)}{l.gewicht !== 1 ? ` · ×${zahlText(l.gewicht)}` : ''}{l.halbjahr !== hj ? ` · ${l.halbjahr}. HJ` : ''}{l.art === 'help' ? ` · ${e?.versuche?.length ? `${versucheAnzahl(e.versuche.length)}: ${versucheText(e)}` : 'nicht angetreten'}${zusaetzeVon(e ?? {}).map(([, , name]) => ` · ${name}`).join('')}` : ''}</div></div>
                {!e ? <span className="n-leer">·</span> : e.status !== 'gewertet' ? <StatusMarke e={e} regeln={regeln} gross />
                  : <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><StatusMarke e={e} regeln={regeln} /><Note wert={q.wirksamerWert(e, l, lg)} regeln={q.anzeigeRegeln(l, lg, e)} markiert={e.ueberschreibung != null} /></span>}
              </div>
            )
          })}
          <Zeile label={<strong>Schnitt {k.name}</strong>}><Note wert={k.berechneterSchnitt} regeln={regeln} dezimal /></Zeile>
          <Ueberschreiben s={s} hj={hj} kategorieId={k.id} titel="Schnitt von Hand" regeln={regeln} vorschlag={k.berechneterSchnitt} dezimal />
        </Gruppe>
      ))}

      <Gruppe titel="Rechenweg" unter="✎/* = von Hand überschrieben. So wird gerechnet – Schritt für Schritt, ohne versteckte Rundungen.">
        {erg.rechenweg.map((z, i) => <div key={i} className="hinweis rechenweg">{z}</div>)}
        {erg.hinweise.map((h, i) => <div key={'h' + i} className="hinweis" style={{ color: 'var(--orange)' }}>⚠️ {h}</div>)}
      </Gruppe>

      <Gruppe>
        <Zeile><button className="link" style={{ color: 'var(--rot)' }} onClick={() => {
          if (bestaetigen(andere.length ? `${s.vorname} ${s.nachname} mit allen Noten aus ${wo(s)} löschen? In ${andere.map(wo).join(', ')} bleibt alles erhalten.` : `${s.vorname} ${s.nachname} mit allen Noten löschen?`)) { store.loeschen(s.id); schliessen() }
        }}>Schüler löschen</button></Zeile>
      </Gruppe>
    </Blatt>
  )
}

function Ueberschreiben({ s, hj, kategorieId, titel, regeln, vorschlag, dezimal: dez }: {
  s: Schueler; hj: 1 | 2; kategorieId?: string; titel: string; regeln: Rechenregeln; vorschlag?: number; dezimal?: boolean
}) {
  const q = useDaten()
  const u = q.ueberschreibung(s.id, hj, kategorieId)
  return (
    <>
      <Schalter label={titel} wert={!!u} setze={(an) => {
        if (an) {
          const start = vorschlag != null ? (dez ? Math.round(vorschlag * 100) / 100 : runden(vorschlag, regeln)) : regeln.skala === 'note1bis6' ? 3 : 8
          store.anlegen<Ueberschreibung>({ typ: 'ueberschreibung', schuelerId: s.id, halbjahr: hj, kategorieId, wert: start, begruendung: '' })
        } else if (u) store.loeschen(u.id)
      }} />
      {u && (
        <>
          <Zeile label="Wert"><NotenFeld regeln={regeln} wert={u.wert} setze={(w) => w != null && store.aendern(u, { wert: w })} /></Zeile>
          <Zeile><input className="links" value={u.begruendung} placeholder="Begründung (z. B. pädagogische Gesamtwürdigung)" onChange={(e) => store.aendern(u, { begruendung: e.target.value })} /></Zeile>
        </>
      )}
    </>
  )
}
