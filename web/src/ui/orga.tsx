// Orga-Spalten für Klassenlehrer: abhaken, was eingesammelt oder erledigt ist. Zählt nie in Noten.

import { store, useDaten } from '../daten/store'
import { GeburtstagMarke } from './geburtstag'
import type { Lerngruppe, OrgaSpalte } from '../daten/modell'
import { ORGA_VORSCHLAEGE, orgaHaken } from '../daten/klasse'
import { Avatar, Blatt, Gruppe, Zeile, bestaetigen, useBlatt, zeigeHinweis } from './basis'
import { heuteISO, kurzDatum } from '../kern/notenschluss'
import { SchuelerDetail } from './schueler'
import { geordnet, namePasst } from '../kern/namen'
import { useOrdnung } from './namen'

function spalteAnlegen(q: ReturnType<typeof useDaten>, lg: Lerngruppe, titel: string) {
  const spalten = q.orgaSpalten(lg)
  return store.anlegen<OrgaSpalte>({ typ: 'orgaspalte', klasseId: q.klasseId(lg), titel, sortierung: Math.max(-1, ...spalten.map((s) => s.sortierung)) + 1 })
}

export function OrgaTab({ lg, suche }: { lg: Lerngruppe; suche: string }) {
  const ordnung = useOrdnung()
  const q = useDaten()
  const { oeffnen } = useBlatt()
  const spalten = q.orgaSpalten(lg)
  const liste = q.klassenliste(lg)
  const sichtbar = geordnet(liste, ordnung).filter((x) => namePasst(x, suche))
  const heute = heuteISO()
  const neu = (titel = '') => { const s = spalteAnlegen(q, lg, titel || 'Neue Liste'); if (!titel) oeffnen(<OrgaBlatt id={s.id} lgId={lg.id} neu />) }
  const frei = ORGA_VORSCHLAEGE.filter((t) => !spalten.some((s) => s.titel === t))
  if (!spalten.length) return (
    <div className="leer"><div style={{ fontSize: 40 }}>☑️</div><h3>Was willst du abhaken?</h3>
      <p className="klein">Jede Liste wird eine Spalte mit allen {liste.length} Schülern der Klasse. Sie zählt nicht in die Noten.</p>
      <div className="orga-vorschlaege">{frei.map((t) => <button key={t} className="knopf" onClick={() => neu(t)}>{t}</button>)}</div>
      <p><button className="knopf primaer" onClick={() => neu()}>＋ Eigene Spalte</button></p></div>
  )
  return (
    <div className="tabelle-wrap">
      <table className="noten orga">
        <thead><tr>
          <th className="namen" style={{ minWidth: 150, padding: '0 10px 8px' }}><span className="sehrklein">{sichtbar.length < liste.length ? `${sichtbar.length} von ${liste.length}` : liste.length} Schüler</span></th>
          {spalten.map((s) => {
            const n = liste.filter((x) => q.orgaEintrag(s.id, q.person(x))?.erledigt).length
            const spaet = s.frist && s.frist < heute && n < liste.length
            return (
              <th key={s.id}><button className="kopfzelle kopf-link" title="Spalte bearbeiten" onClick={() => oeffnen(<OrgaBlatt id={s.id} lgId={lg.id} />)}>
                <span className="t">{s.titel}</span>
                {s.frist && <span className="sehrklein" style={spaet ? { color: 'var(--rot)', fontWeight: 600 } : undefined}>bis {kurzDatum(s.frist)}</span>}
                <span className={'gewicht-chip' + (n === liste.length && n ? ' orga-voll' : '')}>{n}/{liste.length}</span>
              </button></th>
            )
          })}
          <th><button className="kopfzelle kopf-link" aria-label="Neue Orga-Spalte" onClick={() => neu()}><span style={{ fontSize: 20, color: 'var(--akzent)' }}>＋</span><span className="sehrklein">Spalte</span></button></th>
        </tr></thead>
        <tbody>
          {sichtbar.map((x) => {
            const person = q.person(x)
            return (
              <tr key={person}>
                <td className="namen"><button className="namenszelle" onClick={() => oeffnen(<SchuelerDetail id={x.id} hj={q.halbjahrVon(lg)} />)}>
                  <Avatar s={x} groesse={30} />
                  <span style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}><strong style={{ fontSize: 14, whiteSpace: 'nowrap' }}>{ordnung === 'vorname' ? x.vorname : x.nachname}<GeburtstagMarke s={x} /></strong><span className="sehrklein" style={{ whiteSpace: 'nowrap' }}>{ordnung === 'vorname' ? x.nachname : x.vorname}</span></span>
                </button></td>
                {spalten.map((s) => {
                  const an = !!q.orgaEintrag(s.id, person)?.erledigt
                  return <td key={s.id}><button className="zelle" role="checkbox" aria-checked={an} aria-label={`${s.titel}: ${x.vorname} ${x.nachname}`}
                    onClick={() => store.alleSchreiben(orgaHaken(q, s, [person], !an))}><span className={'orga-haken' + (an ? ' an' : '')}>{an ? '✓' : ''}</span></button></td>
                })}
                <td />
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

function OrgaBlatt({ id, lgId, neu }: { id: string; lgId: string; neu?: boolean }) {
  const q = useDaten()
  const { schliessen } = useBlatt()
  const s = q.get<OrgaSpalte>(id)
  const lg = q.get<Lerngruppe>(lgId)
  if (!s || !lg) return <Blatt titel="–"><p>Gelöscht.</p></Blatt>
  const liste = q.klassenliste(lg)
  const frei = ORGA_VORSCHLAEGE.filter((t) => t === s.titel || !q.orgaSpalten(lg).some((x) => x.titel === t))
  const offen = liste.filter((x) => !q.orgaEintrag(s.id, q.person(x))?.erledigt)
  const alle = (an: boolean) => store.alleSchreiben(orgaHaken(q, s, liste.map((x) => q.person(x)), an))
  const kopieren = async () => {
    try { await navigator.clipboard.writeText(`${s.titel}, noch offen:\n${offen.map((x) => `${x.vorname} ${x.nachname}`).join('\n')}`); zeigeHinweis('Offene Namen kopiert') }
    catch { zeigeHinweis('Kopieren nicht möglich') }
  }
  return (
    <Blatt titel={neu ? 'Neue Orga-Spalte' : s.titel || 'Orga-Spalte'} links={<span />} rechts={<button className="knopf flach" onClick={schliessen}>Fertig</button>}>
      <Gruppe>
        <Zeile><input className="links" autoFocus={neu} onFocus={(e) => neu && e.target.select()} value={s.titel} aria-label="Titel" placeholder="z. B. Kopiergeld eingesammelt" onChange={(e) => store.aendern(s, { titel: e.target.value })} /></Zeile>
        <Zeile label="Frist (optional)"><input type="date" value={s.frist ?? ''} onChange={(e) => store.aendern(s, { frist: e.target.value || undefined })} /></Zeile>
      </Gruppe>
      {neu && frei.length > 0 && <div className="orga-vorschlaege im-blatt" role="group" aria-label="Vorschläge für den Titel">
        {frei.map((t) => <button key={t} className={'knopf' + (t === s.titel ? ' primaer' : '')} aria-pressed={t === s.titel} onClick={() => store.aendern(s, { titel: t })}>{t}</button>)}
      </div>}
      <Gruppe titel={offen.length ? `Noch offen: ${offen.length} von ${liste.length}` : 'Alle erledigt'}>
        {offen.length > 0 && <div className="zeile"><span className="klein">{offen.map((x) => `${x.vorname} ${x.nachname}`).join(', ')}</span></div>}
        <div className="zeile knopfreihe">
          {offen.length > 0 && <button className="link" onClick={() => alle(true)}>Alle abhaken</button>}
          {offen.length > 0 && <button className="link" onClick={kopieren}>Offene Namen kopieren</button>}
          {offen.length < liste.length && <button className="link" onClick={() => bestaetigen(`Alle ${liste.length - offen.length} Haken bei „${s.titel}“ entfernen?`) && alle(false)}>Alle Haken entfernen</button>}
        </div>
      </Gruppe>
      <Gruppe><Zeile><button className="link" style={{ color: 'var(--rot)' }} onClick={() => {
        if (bestaetigen(`Spalte „${s.titel}“ mit allen Haken löschen?`)) { store.loeschen(s.id); schliessen() }
      }}>Spalte löschen</button></Zeile></Gruppe>
    </Blatt>
  )
}
