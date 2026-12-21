import { useState } from 'react'
import { store, useDaten } from '../daten/store'
import type { Leistung, Leistungsart, Lerngruppe, Schluesselvorlage, Schueler } from '../daten/modell'
import { Avatar, Blatt, Gruppe, Note, Schalter, Segment, ZahlFeld, Zeile, bestaetigen, useBlatt, zeigeHinweis } from './basis'
import { anzeige, leseZahl, parseNote, zahlText } from '../kern/notenformat'
import { RUNDUNG_NAME, sortiert, standardSchluessel, type Notenschluessel, type Rundung } from '../kern/schluessel'
import { alsVorlagenStufen, ausVorlage, passendeVorlage } from '../kern/vorlagen'
import { SchluesselTabelle, VorlagenAuswahl } from './notenschluessel'
import { heuteISO } from '../kern/notenschluss'
import { eintragSetzen } from './eintrag'
import { StatusMarke } from './statusmarke'
import { statusKurz, zaehlt, type Eintragsstatus } from '../kern/rechner'
import { SpiegelTabelle } from './notenspiegel'

// ---------- Gewicht schnell ändern ----------

export function GewichtBlatt({ id }: { id: string }) {
  const q = useDaten()
  const { schliessen } = useBlatt()
  const l = q.get<Leistung>(id)
  if (!l) return null
  const kat = q.kategorien(l.lerngruppeId).find((k) => k.id === l.kategorieId)
  const andere = q.leistungen(l.lerngruppeId, l.halbjahr, l.kategorieId ?? null).filter((x) => !x.geplant)
  const summe = andere.reduce((s, x) => s + x.gewicht, 0)
  return (
    <Blatt titel={`Gewicht: ${l.titel}`} rechts={<button className="knopf flach" onClick={schliessen}>Fertig</button>}>
      <Gruppe unter={`Innerhalb von „${kat?.name ?? '–'}“. Gewicht 2 zählt doppelt, 0,5 halb so viel wie eine Leistung mit Gewicht 1. Gewicht 0 = zählt nicht.`}>
        <Zeile label="Gewicht"><ZahlFeld autoFocus wert={l.gewicht} setze={(g) => g != null && g >= 0 && store.aendern(l, { gewicht: g })} /></Zeile>
        <div style={{ display: 'flex', gap: 6, padding: '8px 14px 12px', flexWrap: 'wrap' }}>
          {[0.5, 1, 1.5, 2, 3].map((g) => (
            <button key={g} className={'knopf' + (Math.abs(l.gewicht - g) < 1e-9 ? ' primaer' : '')} onClick={() => store.aendern(l, { gewicht: g })}>×{zahlText(g)}</button>
          ))}
        </div>
      </Gruppe>
      {summe > 0 && (
        <Gruppe titel={`Anteile in „${kat?.name ?? 'ohne Kategorie'}“ (${l.halbjahr}. HJ)`}>
          {andere.map((x) => (
            <Zeile key={x.id} label={x.titel}><span className="klein">×{zahlText(x.gewicht)} = {Math.round((x.gewicht / summe) * 100)} %</span></Zeile>
          ))}
        </Gruppe>
      )}
    </Blatt>
  )
}

// ---------- Leistung: alle Schüler auf einmal erfassen ----------

export function LeistungDetail({ id }: { id: string }) {
  const q = useDaten()
  const { oeffnen, schliessen } = useBlatt()
  const l = q.get<Leistung>(id)
  const lg = q.get<Lerngruppe>(l?.lerngruppeId)
  if (!l || !lg) return <Blatt titel="–"><p>Gelöscht.</p></Blatt>
  const regeln = q.regeln(lg)
  const kat = q.kategorien(lg.id).find((k) => k.id === l.kategorieId)
  const schnitt = q.klassenschnitt(l, lg)
  return (
    <Blatt titel={l.titel} links={<button className="knopf flach" onClick={() => oeffnen(<LeistungFormular lg={lg} hj={l.halbjahr} leistung={l} />)}>Bearbeiten</button>}
      rechts={<button className="knopf flach" onClick={schliessen}>Fertig</button>}>
      <Gruppe>
        <Zeile label="Kategorie"><span className="klein" style={kat ? undefined : { color: 'var(--rot)' }}>{kat?.name ?? 'keine – zählt nicht!'}</span></Zeile>
        <Zeile label="Datum"><span className="klein">{l.datum.split('-').reverse().join('.')}</span></Zeile>
        <Zeile label="Gewicht in der Kategorie" onClick={() => oeffnen(<GewichtBlatt id={l.id} />)}><span className="gewicht-chip">×{zahlText(l.gewicht)}</span></Zeile>
        {l.art === 'punkte' && <Zeile label="Gesamtpunkte"><span className="klein">{zahlText(l.maxPunkte)}</span></Zeile>}
        {schnitt != null && <Zeile label="Klassenschnitt"><Note wert={schnitt} regeln={regeln} dezimal /></Zeile>}
        {l.quelle && <Zeile label="Importiert aus"><span className="klein">{l.quelle}</span></Zeile>}
        {l.geplant && <Zeile><button className="link" onClick={() => store.aendern(l, { geplant: false })}>Als geschrieben markieren</button></Zeile>}
      </Gruppe>
      {!l.geplant && <SpiegelTabelle werte={q.eintraegeVon(l.id).filter((e) => zaehlt(e.status)).map((e) => q.wirksamerWert(e, l, lg)).filter((w): w is number => w != null)} regeln={regeln} />}
      <Gruppe titel={l.art === 'punkte' ? 'Punkte erfassen' : 'Noten erfassen'}
        unter={l.art === 'punkte' ? 'Punkte eintippen, die Note kommt aus dem Notenschlüssel. „e“ = entschuldigt (Nachtermin), „nf6“/„nf00“ oder „u“ = unentschuldigt, „nf“ = nicht feststellbar. Bei Entschuldigten einfach später die Nachtermin-Note eintippen. Enter springt weiter.'
          : 'Eingabe wie „2+“, „2-“, „2,3“, „1-2“ bzw. Notenpunkte. „e“ = entschuldigt (Nachtermin), „nf6“/„nf00“ oder „u“ = unentschuldigt, „nf“ = nicht feststellbar. Bei Entschuldigten einfach später die Nachtermin-Note eintippen. Enter springt weiter.'}>
        {q.schueler(lg.id).map((s) => <ErfassungsZeile key={s.id} l={l} lg={lg} s={s} />)}
      </Gruppe>
      {l.art === 'punkte' && (
        <Gruppe titel="Notenschlüssel">
          <div style={{ padding: '8px 14px 10px' }}>
            {(() => { const v = passendeVorlage(q.schluessel(l, lg), q.rundung(l, lg), q.vorlagen(regeln.skala), regeln); return v && <div className="klein" style={{ paddingBottom: 6 }}>Vorlage: <strong>{v.name}</strong></div> })()}
            <SchluesselTabelle s={q.schluessel(l, lg)} gesamt={l.maxPunkte} rundung={q.rundung(l, lg)} regeln={regeln} anzeigeNote={(w) => anzeige(w, regeln)} />
          </div>
        </Gruppe>
      )}
      <Gruppe>
        <Zeile><button className="link" style={{ color: 'var(--rot)' }} onClick={() => {
          if (bestaetigen(`„${l.titel}“ mit allen Noten löschen?`)) { store.loeschen(l.id); schliessen() }
        }}>Leistung löschen</button></Zeile>
      </Gruppe>
    </Blatt>
  )
}

/** Kurzeingaben in der Schnellerfassung */
const KUERZEL: Record<string, Eintragsstatus> = {
  e: 'fehlt', f: 'fehlt', ent: 'fehlt',
  nf: 'nichtGewertet', ng: 'nichtGewertet',
  nf6: 'unentschuldigt', nf00: 'unentschuldigt', nf0: 'unentschuldigt', u: 'unentschuldigt',
}

function ErfassungsZeile({ l, lg, s }: { l: Leistung; lg: Lerngruppe; s: Schueler }) {
  const q = useDaten()
  const regeln = q.regeln(lg)
  const e = q.eintrag(l.id, s.id)
  const nf6 = statusKurz('unentschuldigt', regeln.skala).toLowerCase()
  const textAus = () => !e ? '' : e.status === 'fehlt' ? 'e' : e.status === 'nichtGewertet' ? 'nf' : e.status === 'unentschuldigt' ? nf6
    : l.art === 'punkte' ? zahlText(e.punkte) : e.wert != null ? anzeige(e.wert, regeln) : ''
  const [text, setText] = useState(textAus)
  const t = text.trim().toLowerCase()
  const code = KUERZEL[t]
  const gueltig = t === '' || code != null || (l.art === 'punkte' ? leseZahl(t) != null : parseNote(t, regeln) != null)
  const uebernehmen = () => {
    if (!gueltig) return
    if (t === textAus().toLowerCase()) return
    // Note für jemanden, der entschuldigt gefehlt hat = Note aus dem Nachtermin
    const nt = e?.status === 'fehlt' || (e?.nachtermin ?? false) ? { nachtermin: true } : {}
    if (t === '') eintragSetzen(l.id, s.id, { status: 'gewertet', wert: undefined, punkte: undefined })
    else if (code) eintragSetzen(l.id, s.id, { status: code, nachtermin: undefined })
    else if (l.art === 'punkte') eintragSetzen(l.id, s.id, { status: 'gewertet', punkte: leseZahl(t), ...nt })
    else eintragSetzen(l.id, s.id, { status: 'gewertet', wert: parseNote(t, regeln), ...nt })
  }
  return (
    <div className="zeile">
      <Avatar s={s} groesse={28} />
      <div className="label">{s.vorname} {s.nachname}</div>
      {e && <StatusMarke e={e} regeln={regeln} />}
      {l.art === 'punkte' && e?.status === 'gewertet' && <Note wert={q.wirksamerWert(e, l, lg)} regeln={regeln} markiert={e.ueberschreibung != null} />}
      <input className={'feld' + (gueltig ? '' : ' ungueltig')} style={{ width: 80, textAlign: 'right' }} value={text}
        inputMode={l.art === 'punkte' ? 'decimal' : 'text'} autoCapitalize="off" data-erfassung
        placeholder={l.art === 'punkte' ? 'Punkte' : 'Note'}
        onFocus={(ev) => { const el = ev.currentTarget; setTimeout(() => el.select(), 0) }}
        onChange={(ev) => setText(ev.target.value)} onBlur={uebernehmen}
        onKeyDown={(ev) => {
          if (ev.key !== 'Enter') return
          uebernehmen()
          const felder = [...document.querySelectorAll<HTMLInputElement>('input[data-erfassung]')]
          felder[felder.indexOf(ev.currentTarget) + 1]?.focus()
        }} />
    </div>
  )
}

// ---------- Leistung anlegen / bearbeiten ----------

export function LeistungFormular({ lg, hj, leistung, geplant: geplantStart }: { lg: Lerngruppe; hj: 1 | 2; leistung?: Leistung; geplant?: boolean }) {
  const q = useDaten()
  const { schliessen } = useBlatt()
  const regeln = q.regeln(lg)
  const kats = q.kategorien(lg.id)
  const [titel, setTitel] = useState(leistung?.titel ?? '')
  const [datum, setDatum] = useState(leistung?.datum ?? heuteISO())
  const [halbjahr, setHalbjahr] = useState<1 | 2>(leistung?.halbjahr ?? hj)
  const [kategorieId, setKategorieId] = useState(leistung?.kategorieId ?? kats[0]?.id ?? '')
  const [art, setArt] = useState<Leistungsart>(leistung?.art ?? 'note')
  const [maxPunkte, setMaxPunkte] = useState<number | undefined>(leistung?.maxPunkte || undefined)
  const [gewicht, setGewicht] = useState<number | undefined>(leistung?.gewicht ?? 1)
  const [geplant, setGeplant] = useState(leistung?.geplant ?? !!geplantStart)
  const [notiz, setNotiz] = useState(leistung?.notiz ?? '')
  const [schluessel, setSchluessel] = useState<Notenschluessel>(leistung?.schluessel ?? lg.standardSchluessel ?? standardSchluessel(regeln))
  const [rundung, setRundung] = useState<Rundung>(leistung ? q.rundung(leistung, lg) : lg.standardRundung ?? 'exakt')
  const [alsStandard, setAlsStandard] = useState(false)
  const [schluesselOffen, setSchluesselOffen] = useState(false)
  const gueltig = titel.trim() && kategorieId && gewicht != null && gewicht >= 0 && (art === 'note' || (maxPunkte ?? 0) > 0)

  const sichern = () => {
    const daten = {
      titel: titel.trim(), datum, halbjahr, kategorieId, art, maxPunkte: art === 'punkte' ? maxPunkte ?? 0 : 0,
      gewicht: gewicht ?? 1, geplant, notiz, schluessel: art === 'punkte' ? schluessel : undefined, rundung: art === 'punkte' ? rundung : undefined,
    }
    if (leistung) store.aendern(leistung, daten)
    else store.anlegen<Leistung>({ typ: 'leistung', lerngruppeId: lg.id, quelle: '', ...daten })
    if (art === 'punkte' && alsStandard) store.aendern(lg, { standardSchluessel: schluessel.map(({ abPunkte: _, ...x }) => x), standardRundung: rundung })
    schliessen()
  }

  const bestehen = sortiert(schluessel).filter((s) => (regeln.skala === 'note1bis6' ? s.wert < 4.5 : s.wert >= 5)).pop()
  return (
    <Blatt titel={leistung ? 'Leistung bearbeiten' : 'Neue Leistung'} links={<button className="knopf flach" onClick={schliessen}>Abbrechen</button>}
      rechts={<button className="knopf flach" disabled={!gueltig} onClick={sichern}>Sichern</button>}>
      <Gruppe>
        <Zeile><input className="links" autoFocus={!leistung} value={titel} onChange={(e) => setTitel(e.target.value)} placeholder="Titel, z. B. 1. Klassenarbeit" /></Zeile>
        <Zeile label="Datum"><input type="date" value={datum} onChange={(e) => setDatum(e.target.value)} /></Zeile>
        <Zeile label="Halbjahr"><Segment werte={[[1, '1. HJ'], [2, '2. HJ']]} wert={halbjahr} setze={setHalbjahr} /></Zeile>
        <Zeile label="Kategorie">
          <select value={kategorieId} onChange={(e) => setKategorieId(e.target.value)}>
            {kats.map((k) => <option key={k.id} value={k.id}>{k.name}</option>)}
          </select>
        </Zeile>
        <Schalter label="Noch nicht geschrieben (geplant)" wert={geplant} setze={setGeplant} />
      </Gruppe>
      <Gruppe unter={art === 'punkte' ? 'Du trägst je Schüler die erreichten Punkte ein, die Note ergibt sich aus dem Notenschlüssel.'
        : 'Gewicht 2 zählt doppelt so viel wie Gewicht 1 in derselben Kategorie; 0,5 halb so viel. Beliebige Werte möglich.'}>
        <div style={{ padding: 10 }}><Segment breit werte={[['note', 'Note'], ['punkte', 'Punkte']]} wert={art} setze={setArt} /></div>
        {art === 'punkte' && <Zeile label="Gesamtpunkte"><ZahlFeld wert={maxPunkte} setze={setMaxPunkte} platzhalter="z. B. 48" /></Zeile>}
        <Zeile label="Gewicht in der Kategorie"><ZahlFeld wert={gewicht} setze={setGewicht} platzhalter="1" /></Zeile>
      </Gruppe>
      {art === 'punkte' && (
        <Gruppe titel="Notenschlüssel">
          <Zeile label={`Beste Note ab ${zahlText(sortiert(schluessel)[0]?.abProzent)} %, ausreichend ab ${zahlText(bestehen?.abProzent ?? 0)} %`} onClick={() => setSchluesselOffen(!schluesselOffen)}>
            <span className="link">{schluesselOffen ? 'Zuklappen' : 'Grenzen ansehen/ändern'}</span>
          </Zeile>
          <Zeile label="Vorlage">
            <VorlagenAuswahl skala={regeln.skala} aktuell={schluessel.some((x) => x.abPunkte != null) ? undefined : passendeVorlage(schluessel, rundung, q.vorlagen(regeln.skala), regeln)}
              waehle={(v) => { setSchluessel(ausVorlage(v, regeln)); setRundung(v.rundung) }} />
          </Zeile>
          {schluesselOffen && <>
            <Zeile label="Punktgrenzen">
              <select value={rundung} onChange={(e) => setRundung(e.target.value as Rundung)}>
                {(Object.keys(RUNDUNG_NAME) as Rundung[]).map((r) => <option key={r} value={r}>{RUNDUNG_NAME[r]}</option>)}
              </select>
            </Zeile>
            <div style={{ padding: '4px 14px 10px' }}>
              <SchluesselTabelle s={schluessel} gesamt={maxPunkte ?? 0} rundung={rundung} regeln={regeln} setze={setSchluessel} anzeigeNote={(w) => anzeige(w, regeln)} />
            </div>
            <Zeile><button className="link" onClick={() => {
              const name = prompt('Name des neuen Notenschlüssels:')?.trim()
              if (name) { store.anlegen<Schluesselvorlage>({ typ: 'schluesselvorlage', name, skala: regeln.skala, rundung, stufen: alsVorlagenStufen(schluessel, regeln) }); zeigeHinweis(`Schlüssel „${name}“ gespeichert`) }
            }}>Als eigenen Schlüssel speichern …</button></Zeile>
          </>}
          <Schalter label="Als Standard dieser Lerngruppe merken" wert={alsStandard} setze={setAlsStandard} />
        </Gruppe>
      )}
      <Gruppe titel="Notiz">
        <Zeile><textarea value={notiz} onChange={(e) => setNotiz(e.target.value)} rows={2} placeholder="Thema, Hinweise …" /></Zeile>
      </Gruppe>
    </Blatt>
  )
}

