import { useDaten } from '../daten/store'
import type { Kategorie, Leistung, Lerngruppe, Schueler } from '../daten/modell'
import { Avatar, Note, useBlatt } from './basis'
import { zahlText } from '../kern/notenformat'
import { kurzDatum } from '../kern/notenschluss'
import type { Ergebnis } from '../kern/rechner'
import { EintragBlatt } from './eintrag'
import { LeistungDetail, LeistungFormular, GewichtBlatt } from './leistung'
import { SchuelerDetail } from './schueler'
import { SchuelerHinzufuegen } from './formulare'

type Spalte = { art: 'leistung'; l: Leistung } | { art: 'kategorie'; k: Kategorie } | { art: 'gesamt' } | { art: 'zeugnis' }

const mittel = (w: (number | undefined)[]) => {
  const x = w.filter((v): v is number => v != null)
  return x.length ? x.reduce((a, b) => a + b, 0) / x.length : undefined
}

export function Tabelle({ lg, hj }: { lg: Lerngruppe; hj: 1 | 2 }) {
  const q = useDaten()
  const { oeffnen } = useBlatt()
  const regeln = q.regeln(lg)
  const schueler = q.schueler(lg.id)
  const kats = q.kategorien(lg.id)
  const summe = kats.reduce((s, k) => s + k.gewicht, 0)

  const spalten: Spalte[] = []
  for (const k of kats) {
    for (const l of q.leistungen(lg.id, hj, k.id)) spalten.push({ art: 'leistung', l })
    spalten.push({ art: 'kategorie', k })
  }
  for (const l of q.leistungen(lg.id, hj, null)) spalten.push({ art: 'leistung', l })
  spalten.push({ art: 'gesamt' }, { art: 'zeugnis' })

  if (schueler.length === 0) {
    return (
      <div className="leer"><div style={{ fontSize: 40 }}>👥</div><h3>Noch keine Schüler</h3>
        <button className="knopf primaer" onClick={() => oeffnen(<SchuelerHinzufuegen lg={lg} />)}>Schüler hinzufügen</button></div>
    )
  }
  const erg = new Map<string, Ergebnis>(schueler.map((s) => [s.id, q.ergebnis(lg, s, hj)]))
  const keineLeistung = q.leistungen(lg.id, hj).length === 0

  const kopf = (sp: Spalte) => {
    switch (sp.art) {
      case 'leistung': {
        const l = sp.l
        return (
          <th key={l.id}>
            <div className={'kopfzelle' + (l.geplant ? ' geplant' : '')}>
              {l.geplant && <span className="sehrklein" style={{ color: 'var(--orange)', fontWeight: 600 }}>geplant</span>}
              <button className="link t" style={{ color: 'var(--text)', textAlign: 'center' }} onClick={() => oeffnen(<LeistungDetail id={l.id} />)}>{l.titel}</button>
              <span className="sehrklein">{kurzDatum(l.datum)}{l.art === 'punkte' ? ` · /${zahlText(l.maxPunkte)}` : ''}</span>
              <button className="gewicht-chip" title="Gewicht ändern" onClick={() => oeffnen(<GewichtBlatt id={l.id} />)}>×{zahlText(l.gewicht)}</button>
              {!l.kategorieId && <span className="sehrklein" style={{ color: 'var(--rot)' }}>ohne Kategorie</span>}
            </div>
          </th>
        )
      }
      case 'kategorie':
        return (
          <th key={sp.k.id} className="schnitt-spalte">
            <div className="kopfzelle"><strong style={{ fontSize: 15 }}>Ø</strong><span className="t">{sp.k.name}</span>
              <span className="sehrklein">{summe > 0 ? `${Math.round((sp.k.gewicht / summe) * 100)} %` : ''}</span></div>
          </th>
        )
      case 'gesamt':
        return <th key="g" className="schnitt-spalte"><div className="kopfzelle"><span className="t">Schnitt</span><span className="sehrklein">ungerundet</span></div></th>
      case 'zeugnis':
        return <th key="z" className="schnitt-spalte stark"><div className="kopfzelle"><span className="t">Zeugnis</span><span className="sehrklein">{hj}. HJ</span></div></th>
    }
  }

  const zelle = (sp: Spalte, s: Schueler) => {
    const e = erg.get(s.id)!
    const detail = () => oeffnen(<SchuelerDetail id={s.id} hj={hj} />)
    switch (sp.art) {
      case 'leistung': {
        const l = sp.l
        const ein = q.eintrag(l.id, s.id)
        let inhalt
        if (!ein) inhalt = <span className="n-leer">{l.geplant ? '' : '·'}</span>
        else if (ein.status === 'fehlt') inhalt = <span className="sehrklein" style={{ color: 'var(--orange)', fontWeight: 600 }}>fehlt</span>
        else if (ein.status === 'nichtGewertet') inhalt = <span className="sehrklein">n. g.</span>
        else inhalt = (
          <>
            <Note wert={q.wirksamerWert(ein, l, lg)} regeln={regeln} markiert={ein.ueberschreibung != null} />
            {l.art === 'punkte' && ein.punkte != null && <span className="sehrklein">{zahlText(ein.punkte)} P</span>}
            {ein.kommentar && <span style={{ position: 'absolute', top: 4, right: 6, fontSize: 8 }} aria-label="Kommentar">💬</span>}
          </>
        )
        return <td key={l.id}><button className="zelle" onClick={() => oeffnen(<EintragBlatt leistungId={l.id} schuelerId={s.id} />)}>{inhalt}</button></td>
      }
      case 'kategorie': {
        const k = e.kategorien.find((x) => x.id === sp.k.id)
        return <td key={sp.k.id} className="schnitt-spalte"><button className="zelle" onClick={detail}><Note wert={k?.schnitt} regeln={regeln} dezimal markiert={k?.ueberschreibung != null} /></button></td>
      }
      case 'gesamt':
        return <td key="g" className="schnitt-spalte"><button className="zelle" onClick={detail}><Note wert={e.berechneterSchnitt} regeln={regeln} dezimal /></button></td>
      case 'zeugnis':
        return <td key="z" className="schnitt-spalte stark"><button className="zelle" onClick={detail}><Note wert={e.zeugnisnote} regeln={regeln} gross markiert={e.ueberschriebeneZeugnisnote != null} /></button></td>
    }
  }

  const fuss = (sp: Spalte) => {
    let w: number | undefined
    if (sp.art === 'leistung') w = q.klassenschnitt(sp.l, lg)
    else if (sp.art === 'kategorie') w = mittel(schueler.map((s) => erg.get(s.id)!.kategorien.find((k) => k.id === sp.k.id)?.schnitt))
    else if (sp.art === 'gesamt') w = mittel(schueler.map((s) => erg.get(s.id)!.berechneterSchnitt))
    else w = mittel(schueler.map((s) => erg.get(s.id)!.zeugnisnote))
    const key = sp.art === 'leistung' ? sp.l.id : sp.art === 'kategorie' ? sp.k.id : sp.art
    return <td key={key} className={sp.art !== 'leistung' ? 'schnitt-spalte' : ''} style={{ height: 40, fontSize: 13 }}><Note wert={w} regeln={regeln} dezimal /></td>
  }

  const zuWenig = q.zuWenigNoten(lg, hj)
  const mindest = q.mindestNoten(lg)

  return (
    <div className="tabelle-wrap">
      <table className="noten">
        <thead>
          <tr>
            <th className="namen" style={{ minWidth: 150, textAlign: 'left', padding: '0 10px 8px' }}>
              <span className="sehrklein">{schueler.length} Schüler</span>
            </th>
            {spalten.map(kopf)}
          </tr>
        </thead>
        <tbody>
          {schueler.map((s) => (
            <tr key={s.id}>
              <td className="namen">
                <button className="namenszelle" onClick={() => oeffnen(<SchuelerDetail id={s.id} hj={hj} />)}>
                  <Avatar s={s} groesse={30} />
                  <span style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                    <strong style={{ fontSize: 14, whiteSpace: 'nowrap' }}>{s.nachname}</strong>
                    <span className="sehrklein" style={{ whiteSpace: 'nowrap' }}>{s.vorname}
                      {zuWenig[s.id] != null && <span className="zu-wenig" title={`Erst ${zuWenig[s.id]} von mindestens ${mindest} Noten`}>⚠︎ {zuWenig[s.id]}/{mindest}</span>}
                    </span>
                  </span>
                </button>
              </td>
              {spalten.map((sp) => zelle(sp, s))}
            </tr>
          ))}
          <tr>
            <td className="namen sehrklein" style={{ padding: '0 10px', fontWeight: 600 }}>Klassenschnitt</td>
            {spalten.map(fuss)}
          </tr>
        </tbody>
      </table>
      {keineLeistung && (
        <div style={{ padding: 20, textAlign: 'center' }}>
          <button className="knopf primaer" onClick={() => oeffnen(<LeistungFormular lg={lg} hj={hj} />)}>＋ Erste Leistung im {hj}. Halbjahr</button>
        </div>
      )}
    </div>
  )
}
