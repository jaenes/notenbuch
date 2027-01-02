import { Fragment, useState, type ReactNode } from 'react'
import { store, useDaten } from '../daten/store'
import type { Rastervorlage } from '../daten/modell'
import { Blatt, Gruppe, ZahlFeld, Zeile, bestaetigen, useBlatt, zeigeHinweis } from './basis'
import { zahlText, dezimal, type Notenskala, type Rechenregeln } from '../kern/notenformat'
import { RASTER_PROMPT, rasterAlsJson, rasterAusJson, ebeneVon, kurzTitel, teilWert, type Ebene, STUFEN, STUFEN_FARBE, STUFEN_TEXT, anteile, leeresRaster, mitTeilnoten, offeneKriterien, punkteMitte, rasterNote, type RasterDef, type RasterKriterium, type RasterWahl } from '../kern/raster'
import { IQB_SPRACHE, IQB_NAME, IQB_URL, rasterQuellen } from '../kern/kursarbeit'
import { BandbreiteHinweis, TeilnotenFelder, teilnotenZeilen } from './kursarbeit'
import { METHODENBOX_URL, methodenboxRasterUebernehmen } from '../daten/methodenbox'

const ohneBasis = (v: Rastervorlage): RasterDef => ({ name: v.name, quelle: v.quelle, methodeId: v.methodeId, bereiche: v.bereiche, kriterien: v.kriterien })

// ---------- Verwaltung ----------

export function RasterBlatt() {
  const q = useDaten()
  const { oeffnen, schliessen } = useBlatt()
  const [laedt, setLaedt] = useState(false)
  const alle = q.rastervorlagen()
  const eigene = alle.filter((v) => v.quelle !== 'Methodenbox')
  const mb = alle.filter((v) => v.quelle === 'Methodenbox')
  const zeile = (v: Rastervorlage) => (
    <div key={v.id} className="zeile klickbar" onClick={() => oeffnen(<RasterEditor vorlage={v} />)}>
      <div className="label"><strong>{v.name}</strong>
        <div className="sehrklein">{v.kriterien.length} Kriterien · {v.bereiche.map((b) => `${b.name} ${zahlText(b.prozent)} %`).join(' · ')}</div></div>
      <span className="klein">›</span>
    </div>
  )
  const laden = async () => {
    setLaedt(true)
    try {
      const [neu, akt] = await methodenboxRasterUebernehmen()
      zeigeHinweis(neu || akt ? `Methodenbox: ${neu} neu, ${akt} aktualisiert` : 'Die Raster der Methodenbox sind aktuell.')
    } catch (e) { zeigeHinweis(`Laden hat nicht geklappt – bist du online? ${(e as Error).message}`) }
    setLaedt(false)
  }
  return (
    <Blatt titel="Bewertungsraster" rechts={<button className="knopf flach" onClick={schliessen}>Fertig</button>}>
      <Gruppe titel="Eigene" unter="Eigene Raster werden mit deinen Geräten synchronisiert. Benutzen kannst du sie bei jeder Leistung (Art „Raster“).">
        {eigene.map(zeile)}
        <div className="zeile"><button className="link" onClick={() => oeffnen(<RasterEditor neu />)}>＋ Neues Raster</button></div>
        <div className="zeile"><button className="link" onClick={() => oeffnen(<RasterImportBlatt />)}>⤓ Aus JSON importieren (z. B. mit KI erstellt) …</button></div>
      </Gruppe>
      {!alle.some((v) => v.name === IQB_NAME) && <Gruppe titel="Englisch und Französisch" unter={<>Kriterien nach den <a href={IQB_URL} target="_blank" rel="noreferrer">Hinweisen des IQB</a>, Stufen in kurzen eigenen Worten. Gesicherte Änderungen gelten auch für neue Kursarbeiten.</>}>
        <div className="zeile klickbar" onClick={() => oeffnen(<RasterEditor kopieVon={IQB_SPRACHE} />)}>
          <div className="label"><strong>{IQB_NAME}</strong><div className="sehrklein">Lexik, Grammatik, Textgestaltung · zum Ansehen, Anpassen und Übernehmen</div></div><span className="klein">›</span>
        </div>
      </Gruppe>}
      <Gruppe titel="Aus der Methodenbox" unter={<>Lädt die veröffentlichten Raster der <a href={METHODENBOX_URL} target="_blank" rel="noreferrer">HeLP-Methodenbox</a>. In der Methodenbox angepasste Raster und fertige Bewertungen schickst du dort mit „Ins Notenbuch übernehmen“.</>}>
        {mb.map(zeile)}
        <div className="zeile"><button className="link" disabled={laedt} onClick={laden}>{laedt ? 'Lädt …' : mb.length ? '↻ Aus der Methodenbox aktualisieren' : '⤓ Raster aus der Methodenbox laden'}</button></div>
      </Gruppe>
    </Blatt>
  )
}

// ---------- Editor ----------

let zaehler = 0
const neueKid = () => `k${Date.now().toString(36)}${zaehler++}`

export function RasterEditor({ vorlage, neu, kopieVon }: { vorlage?: Rastervorlage; neu?: boolean; kopieVon?: RasterDef }) {
  const { schliessen, oeffnen } = useBlatt()
  const mb = vorlage?.quelle === 'Methodenbox'
  const [r, setR] = useState<RasterDef>(() => kopieVon ? { ...structuredClone(kopieVon), quelle: undefined, methodeId: undefined } : vorlage ? structuredClone(ohneBasis(vorlage)) : leeresRaster())
  const [offen, setOffen] = useState<number | null>(neu ? 0 : null)
  const summe = r.bereiche.reduce((s, b) => s + (b.prozent || 0), 0)
  const ok = !mb && r.name.trim() && r.kriterien.length > 0 && r.kriterien.every((k) => k.titel.trim()) && Math.abs(summe - 100) < 0.01
  const a = anteile(r)
  const setzeK = (i: number, x: Partial<RasterKriterium>) => setR({ ...r, kriterien: r.kriterien.map((k, j) => (j === i ? { ...k, ...x } : k)) })

  const sichern = () => {
    const daten = { ...r, name: r.name.trim() }
    if (vorlage && !kopieVon) store.aendern(vorlage, daten)
    else store.anlegen<Rastervorlage>({ typ: 'rastervorlage', ...daten })
    schliessen()
  }

  if (mb) return (
    <Blatt breit titel={r.name} links={<button className="knopf flach" onClick={schliessen}>Zurück</button>}>
      <Gruppe unter="Raster aus der Methodenbox werden beim Aktualisieren überschrieben. Zum Anpassen kopieren.">
        <div className="zeile"><button className="knopf primaer" onClick={() => { schliessen(); oeffnen(<RasterEditor kopieVon={{ ...r, name: `${r.name} (angepasst)` }} />) }}>Als eigenes Raster kopieren</button></div>
      </Gruppe>
      <RasterAnsicht r={r} />
    </Blatt>
  )

  return (
    <Blatt titel={vorlage && !kopieVon ? 'Raster bearbeiten' : 'Neues Raster'} links={<button className="knopf flach" onClick={schliessen}>Abbrechen</button>}
      rechts={<button className="knopf flach" disabled={!ok} onClick={sichern}>Sichern</button>}>
      <Gruppe>
        <Zeile><input className="links" autoFocus={neu} value={r.name} onChange={(e) => setR({ ...r, name: e.target.value })} placeholder="Name, z. B. Präsentation Wirtschaft" /></Zeile>
      </Gruppe>
      <Gruppe titel="Bereiche" unter={Math.abs(summe - 100) < 0.01 ? 'Anteil der Bereiche an der Gesamtnote.' : <span style={{ color: 'var(--rot)' }}>Die Bereiche ergeben zusammen {zahlText(summe)} % – es müssen 100 % sein.</span>}>
        {r.bereiche.map((b, i) => (
          <div key={b.id} className="zeile">
            <input className="feld" style={{ flex: 1 }} value={b.name} onChange={(e) => setR({ ...r, bereiche: r.bereiche.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)) })} />
            <ZahlFeld wert={b.prozent} setze={(p) => setR({ ...r, bereiche: r.bereiche.map((x, j) => (j === i ? { ...x, prozent: p ?? 0 } : x)) })} />
            <span className="klein">%</span>
            <button className="symbol" style={{ color: 'var(--rot)' }} aria-label="Bereich entfernen" disabled={r.bereiche.length < 2 || r.kriterien.some((k) => k.bereich === b.id)}
              title={r.kriterien.some((k) => k.bereich === b.id) ? 'Erst die Kriterien dieses Bereichs entfernen' : undefined}
              onClick={() => setR({ ...r, bereiche: r.bereiche.filter((_, j) => j !== i) })}>✕</button>
          </div>
        ))}
        <div className="zeile"><button className="link" onClick={() => setR({ ...r, bereiche: [...r.bereiche, { id: `b${Date.now().toString(36)}`, name: 'Neuer Bereich', prozent: 0 }] })}>＋ Bereich</button></div>
      </Gruppe>
      <Gruppe titel="Kriterien" unter="Das Gewicht gilt innerhalb des Bereichs (2 zählt doppelt). Die Beschreibungen der Stufen sind optional – sie erscheinen beim Bewerten.">
        {r.kriterien.map((k, i) => (
          <div key={k.id} className="raster-k-edit">
            <div className="zeile">
              <input className="feld" style={{ flex: 1 }} value={k.titel} placeholder="Kriterium, z. B. Fachliche Richtigkeit" onChange={(e) => setzeK(i, { titel: e.target.value })} />
              <span className="sehrklein" title="Anteil an der Gesamtnote">{dezimal(a[i] || 0, 1)} %</span>
            </div>
            <div className="zeile">
              <select value={k.bereich} onChange={(e) => setzeK(i, { bereich: e.target.value })}>
                {r.bereiche.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
              <button className={`ebene-knopf ${ebeneVon(k)}`} title="Bei Teamarbeit: gilt für das ganze Team oder je Person"
                onClick={() => setzeK(i, { ebene: ebeneVon(k) === 'gruppe' ? 'einzeln' : 'gruppe' })}>{ebeneVon(k) === 'gruppe' ? '👥 Team' : '👤 Einzeln'}</button>
              <span className="klein" style={{ flex: 1, textAlign: 'right' }}>Gewicht</span>
              <ZahlFeld wert={k.gewicht} setze={(g) => setzeK(i, { gewicht: g ?? 0 })} />
              <button className="link sehrklein" onClick={() => setOffen(offen === i ? null : i)}>{offen === i ? 'Stufen zu' : 'Stufen'}</button>
              <button className="symbol" aria-label="Nach oben" disabled={i === 0} onClick={() => { const ks = [...r.kriterien];[ks[i - 1], ks[i]] = [ks[i], ks[i - 1]]; setR({ ...r, kriterien: ks }) }}>↑</button>
              <button className="symbol" style={{ color: 'var(--rot)' }} aria-label="Kriterium entfernen" onClick={() => setR({ ...r, kriterien: r.kriterien.filter((_, j) => j !== i) })}>✕</button>
            </div>
            {offen === i && STUFEN.map((st, j) => (
              <div key={j} className="zeile">
                <span className={`stufe-chip s${j + 1}`}>{st.nr}</span>
                <textarea rows={1} value={k.stufen[j] ?? ''} placeholder={st.name} onChange={(e) => setzeK(i, { stufen: k.stufen.map((x, m) => (m === j ? e.target.value : x)) })} />
              </div>
            ))}
          </div>
        ))}
        <div className="zeile"><button className="link" onClick={() => { setR({ ...r, kriterien: [...r.kriterien, { id: neueKid(), titel: '', bereich: r.bereiche[r.bereiche.length - 1].id, gewicht: 1, stufen: ['', '', '', '', '', ''] }] }); setOffen(r.kriterien.length) }}>＋ Kriterium</button></div>
      </Gruppe>
      <RasterQuellen r={r} />
      {vorlage && !kopieVon && (
        <Gruppe>
          <Zeile><button className="link" onClick={async () => {
            try { await navigator.clipboard.writeText(rasterAlsJson(r)); zeigeHinweis('Raster als JSON kopiert') } catch { zeigeHinweis('Kopieren nicht möglich') }
          }}>Als JSON kopieren (zum Weitergeben)</button></Zeile>
          <Zeile><button className="link" style={{ color: 'var(--rot)' }} onClick={() => {
            if (bestaetigen(`Raster „${vorlage.name}“ löschen? Leistungen, die es benutzen, behalten ihre Kopie.`)) { store.loeschen(vorlage.id); schliessen() }
          }}>Raster löschen</button></Zeile>
        </Gruppe>
      )}
    </Blatt>
  )
}

/** Nur lesen: Tabelle wie in der Methodenbox */
export function RasterAnsicht({ r, skala = 'note1bis6' }: { r: RasterDef; skala?: Notenskala }) {
  return <div style={{ margin: '14px 0' }}><RasterTabelle r={r} skala={skala} /></div>
}

/** Fußnoten mit den Quellen der Kriterien */
export function RasterQuellen({ r }: { r: RasterDef }) {
  const q = rasterQuellen(r)
  return q.length ? <div className="raster-quellen">{q.map((x) => <div key={x.url}>{x.zeichen} {x.text} <a href={x.url} target="_blank" rel="noreferrer">Original ansehen</a></div>)}</div> : null
}

// ---------- Bewerten: Tabelle wie in der Methodenbox ----------

const skalaText = (j: number, skala: Notenskala) => {
  const st = STUFEN[j]
  return skala === 'punkte15' ? (st.punkte[0] ? `${st.punkte[0]}–${st.punkte[1]} P.` : '0 P.') : `Note ${st.nr}`
}
const farbe = (j: number) => ({ '--s-farbe': STUFEN_FARBE[j], '--s-text': STUFEN_TEXT[j] }) as React.CSSProperties

/**
 * Raster-Tabelle: Kriterien × 6 Stufen mit den Verbalbeurteilungen.
 * Ohne setze: nur ansehen. Mit setze: Zelle anklicken wählt die Stufe, erneuter Klick nimmt sie zurück.
 * anzeige = wirksame Auswahl inkl. Teamwerten (blass); nur = im Team-Reiter nur Teamkriterien anklickbar.
 */
export function RasterTabelle({ r, wahl = [], punkte = [], skala, setze, anzeige, nur }: {
  r: RasterDef; wahl?: RasterWahl; punkte?: (number | null)[]; skala: Notenskala
  setze?: (wahl: RasterWahl, punkte: (number | null)[]) => void
  anzeige?: { wahl: RasterWahl; punkte: (number | null)[]; art: ('eigen' | 'abweichend' | 'team' | null)[] }
  nur?: Ebene
}) {
  const a = anteile(r)
  const w = anzeige?.wahl ?? wahl
  const pk = anzeige?.punkte ?? punkte
  const teilnoten = mitTeilnoten(r)
  const quellen = rasterQuellen(r)
  // Teilnoten haben keine Stufen: Beim Bewerten stehen sie in eigenen Feldern unter der Tabelle
  const bereiche = r.bereiche.filter((b) => r.kriterien.some((k) => k.bereich === b.id && !(setze && k.frei)))
  const klick = (i: number, j: number) => {
    if (!setze) return
    const ww = [...wahl]; const p = [...punkte]
    ww[i] = wahl[i] === j || (anzeige?.art[i] === 'team' && w[i] === j) ? null : j
    p[i] = null
    setze(ww, p)
  }
  return (
    <>
    <div className={'raster-wrap' + (setze ? ' bewerten' : '')}>
      <table className="raster">
        <thead>
          <tr>
            <th>Kriterium</th>
            {STUFEN.map((st, j) => <th key={j} className="stufe" style={farbe(j)}>{st.name}<small className="stufe-wert">{skalaText(j, skala)}</small></th>)}
          </tr>
        </thead>
        <tbody>
          {bereiche.map((b) => (
            <Fragment key={b.id}>
              <tr className="bereich"><td colSpan={7}>{b.name}{quellen.filter((x) => x.bereiche.includes(b.id)).map((x) => x.zeichen)} <span className="gewicht">({zahlText(b.prozent)} %)</span></td></tr>
              {r.kriterien.map((k, i) => {
                if (k.bereich !== b.id || (setze && k.frei)) return null
                if (k.frei) return <tr key={k.id}><td className="krit">{k.titel}<small>{a[i] > 0 ? `${dezimal(a[i], 1)} %` : 'zählt nicht'}</small></td><td colSpan={6} className="leer-stufe">Teilnote, wird direkt eingetragen</td></tr>
                const art = anzeige?.art[i]
                const gesperrt = !!nur && ebeneVon(k) !== nur
                const teilKopf = k.teil && r.kriterien[i - 1]?.teil?.id !== k.teil.id ? r.kriterien.map((_, x) => x).filter((x) => r.kriterien[x].teil?.id === k.teil!.id) : undefined
                const teilnote = teilKopf && teilWert(r, teilKopf, w, skala, pk)
                return (
                  <Fragment key={k.id}>
                  {teilKopf && <tr className="teil"><td colSpan={7}>{k.teil!.name} <span className="gewicht">({a[i] > 0 ? `${dezimal(teilKopf.reduce((s, x) => s + a[x], 0), 1)} %` : 'zählt nicht'})</span>{teilnote?.wert != null && <span className="teilnote">{dezimal(teilnote.wert, 2)}{teilnote.offen ? `, ${teilnote.offen} offen` : ''}</span>}</td></tr>}
                  <tr className={gesperrt ? 'gesperrt' : ''}>
                    <td className="krit">{kurzTitel(k)}<small>{a[i] > 0 ? `${dezimal(a[i], 1)} %` : 'zählt nicht'}</small>
                      {!teilnoten && <span className={`ebene-tag ${ebeneVon(k)}`}>{ebeneVon(k) === 'gruppe' ? 'Team' : 'Einzeln'}</span>}
                      {art === 'abweichend' && <span className="abw">für diese Person abweichend {setze && <button type="button" onClick={() => { const ww = [...wahl]; ww[i] = null; setze(ww, punkte) }}>↺ Teamwert</button>}</span>}
                    </td>
                    {STUFEN.map((st, j) => {
                      const gew = w[i] === j
                      const p = pk[i]
                      return (
                        <td key={j} className={'rzelle' + (gew ? ' gewaehlt' : '') + (gew && art === 'team' ? ' geerbt' : '')} style={farbe(j)}
                          onClick={() => !gesperrt && klick(i, j)}>
                          {k.stufen[j] || <span className="leer-stufe">{st.name}</span>}
                          {gew && skala === 'punkte15' && st.punkte[0] > 0 && (
                            art === 'team' || !setze ? <b className="pkt-druck">{p ?? punkteMitte(j)} Punkte</b> : (
                              <span className="pkt-wahl" onClick={(ev) => ev.stopPropagation()}>
                                {[0, 1, 2].map((d) => st.punkte[0] - d).map((q) => (
                                  <button key={q} type="button" className={'pkt' + ((p ?? punkteMitte(j)) === q ? ' an' : '')} onClick={() => { const pp = [...punkte]; pp[i] = q; setze(wahl, pp) }}>{q}</button>
                                ))}
                              </span>
                            )
                          )}
                        </td>
                      )
                    })}
                  </tr>
                  </Fragment>
                )
              })}
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
    <RasterQuellen r={r} />
    </>
  )
}

/** Dunkler Ergebnisbalken wie in der Methodenbox */
export function RasterErgebnis({ titel, note, skala, zeilen, zuruecksetzen }: {
  titel: string; note: number | undefined; skala: Notenskala; zeilen: ReactNode[]; zuruecksetzen?: () => void
}) {
  return (
    <div className="raster-ergebnis">
      <div><small>{titel}</small><div className="note-gross">{note == null ? '–' : skala === 'punkte15' ? String(Math.round(note)) : dezimal(note, 2)}</div></div>
      <div>{zeilen.map((z, i) => <small key={i}>{z}<br /></small>)}</div>
      {zuruecksetzen && <button className="knopf" onClick={zuruecksetzen}>Zurücksetzen</button>}
    </div>
  )
}

/** Kompatibel zur bisherigen Schnittstelle: Tabelle + Ergebnis */
export function RasterBewertung(props: Parameters<typeof RasterTabelle>[0] & { ergebnis?: boolean; regeln?: Rechenregeln; /** Note samt Peer-Bewertung */ note?: number; zusatz?: string[] }) {
  const { r, skala, anzeige, ergebnis = true, regeln, setze } = props
  const w = anzeige?.wahl ?? props.wahl ?? []
  const n = props.note ?? rasterNote(r, w, skala, anzeige?.punkte ?? props.punkte)
  const offen = offeneKriterien(r, w)
  return (
    <>
      {ergebnis && <RasterErgebnis titel={skala === 'punkte15' ? 'Punkte' : 'Note'} note={n} skala={skala}
        zeilen={[offen ? `Noch ${offen} ${offen > 1 ? 'Kriterien' : 'Kriterium'} offen – werden herausgerechnet` : 'Alle Kriterien bewertet',
          ...(mitTeilnoten(r) ? teilnotenZeilen(r, w, anzeige?.punkte ?? props.punkte ?? [], skala) : []),
          `Gewichteter Durchschnitt${skala === 'punkte15' ? '. In der gewählten Zelle die genaue Punktzahl antippen.' : '.'}`, ...(props.zusatz ?? [])]}
        zuruecksetzen={props.setze && props.wahl?.some((x) => x != null) ? () => props.setze!([], []) : undefined} />}
      <RasterTabelle {...props} />
      <BandbreiteHinweis r={r} wahl={w} />
      {setze && regeln && mitTeilnoten(r) && <TeilnotenFelder r={r} wahl={props.wahl ?? []} punkte={props.punkte ?? []} regeln={regeln} setze={setze} />}
    </>
  )
}

// ---------- Import ----------

export function RasterImportBlatt() {
  const { schliessen } = useBlatt()
  const [text, setText] = useState('')
  const erg = text.trim() ? rasterAusJson(text) : null
  const kopieren = async () => {
    try { await navigator.clipboard.writeText(RASTER_PROMPT); zeigeHinweis('Prompt kopiert – Thema eintragen und in die KI einfügen') }
    catch { zeigeHinweis('Kopieren nicht möglich – bitte den Text unten markieren') }
  }
  const datei = async (ev: React.ChangeEvent<HTMLInputElement>) => { const f = ev.target.files?.[0]; if (f) setText(await f.text()) }
  const importieren = () => {
    if (!erg?.ok) return
    for (const r of erg.raster) store.anlegen<Rastervorlage>({ typ: 'rastervorlage', ...r })
    zeigeHinweis(erg.raster.length === 1 ? `Raster „${erg.raster[0].name}“ importiert` : `${erg.raster.length} Raster importiert`)
    schliessen()
  }
  return (
    <Blatt breit titel="Raster importieren" links={<button className="knopf flach" onClick={schliessen}>Abbrechen</button>}
      rechts={<button className="knopf flach" disabled={!erg?.ok} onClick={importieren}>Importieren</button>}>
      <Gruppe titel="1. Prompt für die KI" unter="Prompt kopieren, in eckigen Klammern Thema und Wünsche eintragen und in eine KI einfügen (z. B. Claude oder das Schul-KI-Tool). Keine Schülerdaten eingeben.">
        <div className="zeile"><button className="knopf primaer" onClick={kopieren}>Prompt kopieren</button></div>
        <details className="prompt-vorschau"><summary>Prompt ansehen</summary><pre>{RASTER_PROMPT}</pre></details>
      </Gruppe>
      <Gruppe titel="2. Antwort der KI einfügen" unter="Das JSON hier einfügen – Text davor und danach stört nicht. Oder eine .json-Datei wählen (auch mehrere Raster als Liste).">
        <div className="zeile"><textarea rows={8} value={text} onChange={(e) => setText(e.target.value)} placeholder='{ "name": "…", "bereiche": [ … ], "kriterien": [ … ] }' style={{ fontFamily: 'ui-monospace, monospace', fontSize: 12 }} /></div>
        <div className="zeile"><input type="file" accept=".json,application/json,text/plain" onChange={datei} /></div>
      </Gruppe>
      {erg && !erg.ok && <Gruppe><div className="zeile"><span style={{ color: 'var(--rot)' }}>{erg.fehler}</span></div></Gruppe>}
      {erg?.ok && erg.raster.map((r, i) => (
        <div key={i}>
          <Gruppe titel={`Vorschau: ${r.name}`}><div className="zeile"><span className="sehrklein">{r.kriterien.length} Kriterien · {r.bereiche.map((b) => `${b.name} ${zahlText(b.prozent)} %`).join(' · ')}</span></div></Gruppe>
          <RasterAnsicht r={r} />
        </div>
      ))}
    </Blatt>
  )
}
