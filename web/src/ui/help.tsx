import { store, useDaten } from '../daten/store'
import type { Eintrag, Leistung, Lerngruppe, Schueler } from '../daten/modell'
import { Avatar, Gruppe, Note, Zeile, bestaetigen, useBlatt } from './basis'
import { HELP_ZEICHEN, NIVEAUS, NIVEAU_NOTE, ZUSAETZE, helpStand, versucheAnzahl, type HelpErgebnis, type HelpNiveau, type HelpVersuch } from '../kern/help'
import { heuteISO, kurzDatum } from '../kern/notenschluss'
import { EintragBlatt, eintragSetzen } from './eintrag'
import { StatusMarke } from './statusmarke'
import { geordnet } from '../kern/namen'
import { useOrdnung } from './namen'

const REGELN = 'A = 4, B = 3, C = 2. Jeder Zusatz verbessert eine bestandene Note um einen Schritt: 4 → 4+ (3,7) → 3- (3,3) → 3. Mehr als eine Notenstufe geht nicht, also zählen höchstens drei Zusätze. Angetreten, aber nichts bestanden = 5. Nie angetreten = 6, sobald der Plan abgeschlossen ist.'

/** Nächsten Versuch starten, Ergebnis eintragen, Zusätze abhaken */
function HelpSteuerung({ l, s, e }: { l: Leistung; s: Schueler; e?: Eintrag }) {
  const st = helpStand(e ?? {}, l.helpAbgeschlossen)
  const versuche = e?.versuche ?? []
  const setze = (a: Partial<Eintrag>) => eintragSetzen(l.id, s.id, a)
  const starten = (niveau: HelpNiveau) => setze({ versuche: [...versuche, { niveau, datum: heuteISO(), ergebnis: 'offen' }] })
  const werten = (ergebnis: HelpErgebnis) => setze({ versuche: versuche.map((v) => (v.ergebnis === 'offen' ? { ...v, ergebnis } : v)) })
  const offener = versuche.find((v) => v.ergebnis === 'offen')
  return (
    <div className="help-steuerung">
      {offener ? (
        <span className="help-block">
          <span className="sehrklein">KN {offener.niveau}:</span>
          <button className="help-knopf gut" onClick={() => werten('bestanden')}>✓ bestanden</button>
          <button className="help-knopf schlecht" onClick={() => werten('nicht')}>✗ nicht</button>
        </span>
      ) : st.bestes === 'C' ? (
        <span className="help-block sehrklein">höchstes Niveau geschafft</span>
      ) : (
        <span className="help-block">
          <span className="sehrklein">{st.bestes ? 'Höher:' : st.nichtBestanden ? 'Jetzt A:' : 'Start mit:'}</span>
          {NIVEAUS.map((n) => (
            <button key={n} className="help-knopf niveau" disabled={!st.erlaubt.includes(n)} aria-label={`${s.vorname} ${s.nachname}: Könnensnachweis ${n} starten`}
              title={st.erlaubt.includes(n) ? `Könnensnachweis ${n} (Note ${NIVEAU_NOTE[n]}) starten` : st.bestes ? 'schon geschafft' : 'Nach einem Fehlversuch geht es mit A weiter'}
              onClick={() => starten(n)}>{n}</button>
          ))}
        </span>
      )}
      <span className="help-block help-zusatz">
        {ZUSAETZE.map(([k, symbol, name]) => (
          <button key={k} className={'help-knopf' + (e?.[k] ? ' an' : '')} aria-pressed={!!e?.[k]} onClick={() => setze({ [k]: !e?.[k] || undefined })}>{symbol} {name}</button>
        ))}
      </span>
    </div>
  )
}

function VersuchMarken({ versuche }: { versuche: HelpVersuch[] }) {
  if (!versuche.length) return <span className="sehrklein">noch nicht angetreten</span>
  return (
    <span className="help-marken">
      {versuche.map((v, i) => <span key={i} className={'help-marke ' + v.ergebnis} title={`${i + 1}. Versuch ${v.datum ? `am ${kurzDatum(v.datum)}` : '(ohne Datum)'}`}>{v.niveau} {HELP_ZEICHEN[v.ergebnis]}</span>)}
      <span className="sehrklein">{versucheAnzahl(versuche.length)}</span>
    </span>
  )
}

/** Alle Schüler eines Plans auf einen Blick */
export function HelpPlan({ l, lg }: { l: Leistung; lg: Lerngruppe }) {
  const ordnung = useOrdnung()
  const q = useDaten()
  const { oeffnen } = useBlatt()
  const regeln = q.regeln(lg)
  const schueler = geordnet(q.schueler(lg.id), ordnung)
  const ohneKN = schueler.filter((s) => {
    const e = q.eintrag(l.id, s.id)
    return !e || (e.status === 'gewertet' && !e.versuche?.length && e.ueberschreibung == null)
  })
  const umschalten = () => {
    if (l.helpAbgeschlossen) { store.aendern(l, { helpAbgeschlossen: undefined }); return }
    const namen = ohneKN.map((s) => `${s.vorname} ${s.nachname}`).join(', ')
    if (bestaetigen(ohneKN.length ? `Plan abschließen? Ohne Könnensnachweis und damit Note 6: ${namen}.` : 'Plan abschließen? Alle sind angetreten.')) store.aendern(l, { helpAbgeschlossen: true })
  }
  return (
    <>
      <Gruppe unter={REGELN}>
        <Zeile label={l.helpAbgeschlossen ? '🔒 Plan ist abgeschlossen' : <>Plan läuft<div className="sehrklein">{ohneKN.length ? `${ohneKN.length} noch nicht angetreten` : 'alle angetreten'}</div></>}>
          <button className={'knopf' + (l.helpAbgeschlossen ? '' : ' primaer')} onClick={umschalten}>{l.helpAbgeschlossen ? 'Wieder öffnen' : 'Plan abschließen'}</button>
        </Zeile>
      </Gruppe>
      <Gruppe titel="Könnensnachweise" unter="Niveau antippen, wenn jemand antritt, und danach das Ergebnis eintragen. Auf den Namen tippen für Datum, Korrekturen, Fehlen und Kommentar.">
        {schueler.map((s) => {
          const e = q.eintrag(l.id, s.id)
          const z = q.eintragZaehlend(l, s.id)
          return (
            <div key={s.id} className="zeile help-zeile">
              <button className="help-name" onClick={() => oeffnen(<EintragBlatt leistungId={l.id} schuelerId={s.id} />)}>
                <Avatar s={s} groesse={30} />
                <span><strong>{s.vorname} {s.nachname}</strong><br /><VersuchMarken versuche={e?.versuche ?? []} /></span>
              </button>
              {!e || e.status === 'gewertet' ? <HelpSteuerung l={l} s={s} e={e} /> : <span className="help-steuerung" />}
              <span className="help-note">{e && e.status !== 'gewertet' ? <StatusMarke e={e} regeln={regeln} gross />
                : <Note wert={z && q.wirksamerWert(z, l, lg)} regeln={q.anzeigeRegeln(l, lg, e)} gross markiert={e?.ueberschreibung != null} />}</span>
            </div>
          )
        })}
      </Gruppe>
    </>
  )
}

/** Bewertung eines Schülers in einem Plan, mit allen Versuchen */
export function HelpEintrag({ l, lg, s }: { l: Leistung; lg: Lerngruppe; s: Schueler }) {
  const q = useDaten()
  const e = q.eintrag(l.id, s.id)
  const z = q.eintragZaehlend(l, s.id)
  const versuche = e?.versuche ?? []
  const setze = (v: HelpVersuch[]) => eintragSetzen(l.id, s.id, { versuche: v })
  const aendern = (i: number, a: Partial<HelpVersuch>) => setze(versuche.map((v, j) => (j === i ? { ...v, ...a } : v)))
  return (
    <>
      <Gruppe titel="Könnensnachweis" unter={REGELN}>
        <div className="zeile"><HelpSteuerung l={l} s={s} e={e} /></div>
        <Zeile label="Berechnete Note"><Note wert={z && q.berechneterWert(z, l, lg)} regeln={q.anzeigeRegeln(l, lg)} gross /></Zeile>
      </Gruppe>
      <Gruppe titel={`Bisher ${versucheAnzahl(versuche.length)}`}>
        {versuche.map((v, i) => (
          <div key={i} className="zeile help-versuch">
            <div className="label">{i + 1}. Versuch · Niveau <strong>{v.niveau}</strong></div>
            <input type="date" value={v.datum} aria-label={`Datum ${i + 1}. Versuch`} title={v.datum ? undefined : 'Datum unbekannt'} onChange={(ev) => ev.target.value && aendern(i, { datum: ev.target.value })} />
            <select value={v.ergebnis} aria-label={`Ergebnis ${i + 1}. Versuch`} onChange={(ev) => aendern(i, { ergebnis: ev.target.value as HelpErgebnis })}>
              <option value="offen">offen</option><option value="bestanden">bestanden</option><option value="nicht">nicht bestanden</option>
            </select>
            <button className="symbol" style={{ color: 'var(--rot)', fontSize: 16 }} aria-label={`${i + 1}. Versuch löschen`}
              onClick={() => bestaetigen(`${i + 1}. Versuch (Niveau ${v.niveau}) löschen?`) && setze(versuche.filter((_, j) => j !== i))}>✕</button>
          </div>
        ))}
        {!versuche.length && <div className="zeile"><span className="klein">Noch nicht angetreten.</span></div>}
      </Gruppe>
    </>
  )
}
