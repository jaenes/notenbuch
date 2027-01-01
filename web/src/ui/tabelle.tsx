import { GeburtstagMarke } from './geburtstag'
import { useState } from 'react'
import { useDaten } from '../daten/store'
import type { Eintrag, Kategorie, Leistung, Lerngruppe, Schueler } from '../daten/modell'
import { Avatar, Note, useBlatt } from './basis'
import { zahlText } from '../kern/notenformat'
import { kurzDatum } from '../kern/notenschluss'
import type { Ergebnis } from '../kern/rechner'
import { EintragBlatt } from './eintrag'
import { LeistungDetail, LeistungFormular, GewichtBlatt } from './leistung'
import { LeistungSpiegel, SpiegelBlatt } from './notenspiegel'
import { SchuelerDetail } from './schueler'
import { SchuelerHinzufuegen } from './formulare'
import { helpStand, versucheText } from '../kern/help'
import { StatusMarke } from './statusmarke'
import { mitTeilnoten, teilSpalten, teilWert, type RasterDef, type TeilSpalte } from '../kern/raster'
import { wirksam } from '../daten/rasterbewertung'
import { geordnet, namePasst } from '../kern/namen'
import { useOrdnung } from './namen'

type HJ = 1 | 2
type Spalte = (
  | { art: 'leistung'; l: Leistung }
  | { art: 'teil'; l: Leistung; r: RasterDef; t: TeilSpalte; letzte: boolean }
  | { art: 'kategorie'; k: Kategorie }
  | { art: 'gesamt' }
  | { art: 'zeugnis' }
  | { art: 'leer' }
) & { hj: HJ; grenze?: boolean }

const mittel = (w: (number | undefined)[]) => {
  const x = w.filter((v): v is number => v != null)
  return x.length ? x.reduce((a, b) => a + b, 0) / x.length : undefined
}
const zahlen = (w: (number | undefined)[]) => w.filter((v): v is number => v != null)

/** Welche Halbjahre aufgeklappt sind – pro Lerngruppe auf diesem Gerät gemerkt. */
function useOffen(lgId: string, aktuell: HJ): [Set<HJ>, (h: HJ) => void] {
  const schluessel = `hjOffen.${lgId}`
  const [offen, setOffen] = useState<Set<HJ>>(() => {
    try {
      const g = localStorage.getItem(schluessel)
      if (g != null) return new Set(g.split(',').filter(Boolean).map(Number) as HJ[])
    } catch { /* privat */ }
    return new Set([aktuell])
  })
  const umschalten = (h: HJ) => {
    const neu = new Set(offen)
    if (neu.has(h)) neu.delete(h)
    else neu.add(h)
    setOffen(neu)
    try { localStorage.setItem(schluessel, [...neu].join(',')) } catch { /* privat */ }
  }
  return [offen, umschalten]
}

/** Welche Kursarbeiten in Sprache, Inhalt und Teilnoten aufgeklappt sind – auf diesem Gerät gemerkt */
function useTeile(lgId: string): [Set<string>, (id: string) => void] {
  const schluessel = `teileOffen.${lgId}`
  const [offen, setOffen] = useState<Set<string>>(() => {
    try { return new Set((localStorage.getItem(schluessel) ?? '').split(',').filter(Boolean)) } catch { return new Set() }
  })
  return [offen, (id) => {
    const neu = new Set(offen)
    if (!neu.delete(id)) neu.add(id)
    setOffen(neu)
    try { localStorage.setItem(schluessel, [...neu].join(',')) } catch { /* privat */ }
  }]
}
const klappbar = (l: Leistung) => l.art === 'raster' && !!l.raster && mitTeilnoten(l.raster) && !l.geplant

/** Letztes Niveau und Zahl der Versuche unter der Note */
function HelpKurz({ e }: { e: Eintrag }) {
  const st = helpStand(e)
  const letzter = e.versuche![e.versuche!.length - 1]
  return <span className="sehrklein" title={versucheText(e)}>{st.offen ? `${letzter.niveau} …` : st.bestes ? `${st.bestes} ✓` : `${letzter.niveau} ✗`} · {st.anzahl}×</span>
}

export function Tabelle({ lg, aktuell, suche }: { lg: Lerngruppe; aktuell: HJ; suche: string }) {
  const q = useDaten()
  const { oeffnen } = useBlatt()
  const [offen, umschalten] = useOffen(lg.id, aktuell)
  const [teile, teileUmschalten] = useTeile(lg.id)
  const regeln = q.regeln(lg)
  const ordnung = useOrdnung()
  // Schnitte und Notenspiegel gelten immer für alle, der Filter blendet nur Zeilen aus
  const schueler = q.schueler(lg.id)
  const sichtbar = geordnet(schueler, ordnung).filter((s) => namePasst(s, suche))
  const kats = q.kategorien(lg.id)
  const summe = kats.reduce((s, k) => s + k.gewicht, 0)

  const gruppen: { hj: HJ; spalten: Spalte[] }[] = ([1, 2] as HJ[]).map((hj) => {
    const sp: Spalte[] = []
    const mitTeilen = (l: Leistung): Spalte[] => {
      const t = klappbar(l) && teile.has(l.id) ? teilSpalten(l.raster!) : []
      return [{ art: 'leistung', l, hj }, ...t.map((x, i): Spalte => ({ art: 'teil', l, r: l.raster!, t: x, letzte: i === t.length - 1, hj }))]
    }
    if (offen.has(hj)) {
      for (const k of kats) {
        const ls = q.leistungen(lg.id, hj, k.id)
        for (const l of ls) sp.push(...mitTeilen(l))
        if (ls.length) sp.push({ art: 'kategorie', k, hj })
      }
      for (const l of q.leistungen(lg.id, hj, null)) sp.push(...mitTeilen(l))
      if (!sp.length) sp.push({ art: 'leer', hj })
      sp.push({ art: 'gesamt', hj })
    }
    sp.push({ art: 'zeugnis', hj })
    if (hj === 2) sp[0].grenze = true
    return { hj, spalten: sp }
  })
  const spalten = gruppen.flatMap((g) => g.spalten)

  if (schueler.length === 0) {
    return (
      <div className="leer"><div style={{ fontSize: 40 }}>👥</div><h3>Noch keine Schüler</h3>
        <button className="knopf primaer" onClick={() => oeffnen(<SchuelerHinzufuegen lg={lg} />)}>Schüler hinzufügen</button></div>
    )
  }
  const erg = new Map<string, Ergebnis>()
  for (const hj of [1, 2] as HJ[]) for (const s of schueler) erg.set(`${hj}|${s.id}`, q.ergebnis(lg, s, hj))
  const e = (hj: HJ, s: Schueler) => erg.get(`${hj}|${s.id}`)!
  const zuWenig = q.zuWenigNoten(lg, aktuell)
  const mindest = q.mindestNoten(lg)

  const teil = (sp: Extract<Spalte, { art: 'teil' }>, s: Schueler): { wert?: number; offen: number } => {
    const ein = q.eintrag(sp.l.id, s.id)
    if (ein?.status !== 'gewertet') return { offen: 0 }
    const w = wirksam(sp.l, s.id, ein)
    return teilWert(sp.r, sp.t.kriterien, w.wahl, regeln.skala, w.punkte)
  }
  const teilKlasse = (sp: Extract<Spalte, { art: 'teil' }>) => kl(sp, 'teil-spalte' + (sp.t.bereich ? ' bereich' : '') + (sp.letzte ? ' letzte' : ''))

  /** Werte einer Schnitt-Spalte für alle Schüler */
  const spaltenwerte = (sp: Spalte): (number | undefined)[] => schueler.map((s) => {
    if (sp.art === 'teil') return teil(sp, s).wert
    const r = e(sp.hj, s)
    if (sp.art === 'kategorie') return r.kategorien.find((k) => k.id === sp.k.id)?.schnitt
    if (sp.art === 'gesamt') return r.berechneterSchnitt
    if (sp.art === 'zeugnis') return r.zeugnisnote
    return undefined
  })
  const spiegel = (sp: Spalte, titel: string, untertitel: string) =>
    oeffnen(<SpiegelBlatt titel={titel} untertitel={untertitel} werte={zahlen(spaltenwerte(sp))} regeln={regeln} />)

  const kl = (sp: Spalte, basis = '') => [basis, sp.grenze ? 'hj-grenze' : ''].filter(Boolean).join(' ')

  const auf = (l: Leistung) => klappbar(l) && teile.has(l.id)
  const teileOffen = spalten.some((sp) => sp.art === 'teil')
  /** Zeile über den Spaltentiteln: ein Band über allem, was zur aufgeklappten Kursarbeit gehört */
  const baender = spalten.flatMap((sp, i) => {
    if (sp.art === 'teil') return []
    if (sp.art !== 'leistung' || !auf(sp.l)) return [<th key={i} className={kl(sp, 'band-leer' + (sp.art === 'leistung' || sp.art === 'leer' ? '' : ' schnitt-spalte' + (sp.art === 'zeugnis' ? ' stark' : '')))} />]
    const l = sp.l
    return [
      <th key={i} className={kl(sp, 'band')} colSpan={1 + spalten.filter((x) => x.art === 'teil' && x.l.id === l.id).length}>
        <button className="band-knopf" aria-expanded title="Teilnoten ausblenden" onClick={() => teileUmschalten(l.id)}><span className="band-text">▾ {l.titel}</span></button>
      </th>,
    ]
  })

  const kopf = (sp: Spalte) => {
    switch (sp.art) {
      case 'leistung': {
        const l = sp.l
        return (
          <th key={l.id} className={kl(sp, auf(l) ? 'teil-gesamt' : '')}>
            <div className={'kopfzelle' + (l.geplant ? ' geplant' : '')}>
              {l.geplant && <span className="sehrklein" style={{ color: 'var(--orange)', fontWeight: 600 }}>geplant</span>}
              <button className="link t kopf-link" title={l.art === 'help' ? 'Plan öffnen' : 'Notenspiegel'} onClick={() => oeffnen(l.art === 'help' ? <LeistungDetail id={l.id} /> : <LeistungSpiegel id={l.id} />)}>{auf(l) ? 'Gesamt' : l.titel}</button>
              <span className="sehrklein">{kurzDatum(l.datum)}{l.art === 'punkte' ? ` · /${zahlText(l.maxPunkte)}` : ''}{l.art === 'help' ? (l.helpAbgeschlossen ? ' · 🔒' : ' · läuft') : ''}</span>
              <button className="gewicht-chip" title="Gewicht ändern" onClick={() => oeffnen(<GewichtBlatt id={l.id} />)}>×{zahlText(l.gewicht)}</button>
              {klappbar(l) && !auf(l) && <button className="teile-knopf" aria-expanded={false} title="Sprache, Inhalt und Teilnoten nebeneinander zeigen" onClick={() => teileUmschalten(l.id)}>Teile ▸</button>}
              {!l.kategorieId && <span className="sehrklein" style={{ color: 'var(--rot)' }}>ohne Kategorie</span>}
            </div>
          </th>
        )
      }
      case 'teil':
        return (
          <th key={`${sp.l.id}|${sp.t.id}`} className={teilKlasse(sp)}>
            <button className="kopfzelle kopf-link" title={`${sp.t.titel}: Notenspiegel`} onClick={() => spiegel(sp, `${sp.l.titel}: ${sp.t.titel}`, `${zahlText(Math.round(sp.t.anteil * 10) / 10)} % der Note`)}>
              <span className="t">{sp.t.titel}</span><span className="sehrklein">{zahlText(Math.round(sp.t.anteil * 10) / 10)} %</span>
            </button>
          </th>
        )
      case 'kategorie':
        return (
          <th key={`${sp.hj}k${sp.k.id}`} className={kl(sp, 'schnitt-spalte')}>
            <button className="kopfzelle kopf-link" title="Notenspiegel"
              onClick={() => spiegel(sp, `Ø ${sp.k.name}`, `${sp.hj}. Halbjahr · Schnitte der Kategorie je Schüler`)}>
              <strong style={{ fontSize: 15 }}>Ø</strong><span className="t">{sp.k.name}</span>
              <span className="sehrklein">{summe > 0 ? `${Math.round((sp.k.gewicht / summe) * 100)} %` : ''}</span>
            </button>
          </th>
        )
      case 'gesamt':
        return (
          <th key={`${sp.hj}g`} className={kl(sp, 'schnitt-spalte')}>
            <button className="kopfzelle kopf-link" title="Notenspiegel" onClick={() => spiegel(sp, 'Schnitt (ungerundet)', `${sp.hj}. Halbjahr`)}>
              <span className="t">Schnitt</span><span className="sehrklein">ungerundet</span>
            </button>
          </th>
        )
      case 'zeugnis':
        return (
          <th key={`${sp.hj}z`} className={kl(sp, 'schnitt-spalte stark')}>
            <button className="kopfzelle kopf-link" title="Notenspiegel" onClick={() => spiegel(sp, `Zeugnisnoten ${sp.hj}. Halbjahr`, 'inklusive überschriebener Zeugnisnoten')}>
              <span className="t">Zeugnis</span><span className="sehrklein">{sp.hj}. HJ</span>
            </button>
          </th>
        )
      case 'leer':
        return (
          <th key={`${sp.hj}leer`} className={kl(sp)}>
            <button className="kopfzelle kopf-link" onClick={() => oeffnen(<LeistungFormular lg={lg} hj={sp.hj} />)}>
              <span style={{ fontSize: 20, color: 'var(--akzent)' }}>＋</span><span className="sehrklein">erste Leistung</span>
            </button>
          </th>
        )
    }
  }

  const zelle = (sp: Spalte, s: Schueler) => {
    const r = e(sp.hj, s)
    const detail = () => oeffnen(<SchuelerDetail id={s.id} hj={sp.hj} />)
    switch (sp.art) {
      case 'leistung': {
        const l = sp.l
        const ein = q.eintragZaehlend(l, s.id)
        let inhalt
        if (!ein) inhalt = <span className="n-leer">{l.geplant ? '' : '·'}</span>
        else if (ein.status !== 'gewertet') inhalt = <StatusMarke e={ein} regeln={regeln} gross />
        else inhalt = (
          <>
            <StatusMarke e={ein} regeln={regeln} />
            <Note wert={q.wirksamerWert(ein, l, lg)} regeln={q.anzeigeRegeln(l, lg, ein)} markiert={ein.ueberschreibung != null} />
            {l.art === 'punkte' && ein.punkte != null && <span className="sehrklein">{zahlText(ein.punkte)} P</span>}
            {l.art === 'help' && !!ein.versuche?.length && <HelpKurz e={ein} />}
            {ein.kommentar && <span style={{ position: 'absolute', top: 4, right: 6, fontSize: 8 }} aria-label="Kommentar">💬</span>}
          </>
        )
        return <td key={l.id} className={kl(sp, auf(l) ? 'teil-gesamt' : '')}><button className="zelle" onClick={() => oeffnen(<EintragBlatt leistungId={l.id} schuelerId={s.id} />)}>{inhalt}</button></td>
      }
      case 'teil': {
        const t = teil(sp, s)
        // einzelne Teilnoten so, wie sie eingetragen sind; Mittelwerte mit Nachkommastellen
        const genau = sp.t.kriterien.length === 1
        return <td key={`${sp.l.id}|${sp.t.id}`} className={teilKlasse(sp)}><button className="zelle" aria-label={`${s.vorname} ${s.nachname}, ${sp.t.titel}`} onClick={() => oeffnen(<EintragBlatt leistungId={sp.l.id} schuelerId={s.id} />)}>
          {t.wert == null ? <span className="n-leer">·</span> : <Note wert={t.wert} regeln={regeln} dezimal={!genau} />}
          {t.wert != null && t.offen > 0 && <span className="sehrklein">{t.offen} offen</span>}
        </button></td>
      }
      case 'kategorie': {
        const k = r.kategorien.find((x) => x.id === sp.k.id)
        return <td key={`${sp.hj}k${sp.k.id}`} className={kl(sp, 'schnitt-spalte')}><button className="zelle" onClick={detail}><Note wert={k?.schnitt} regeln={regeln} dezimal markiert={k?.ueberschreibung != null} /></button></td>
      }
      case 'gesamt':
        return <td key={`${sp.hj}g`} className={kl(sp, 'schnitt-spalte')}><button className="zelle" onClick={detail}><Note wert={r.berechneterSchnitt} regeln={regeln} dezimal /></button></td>
      case 'zeugnis':
        return <td key={`${sp.hj}z`} className={kl(sp, 'schnitt-spalte stark')}><button className="zelle" onClick={detail}><Note wert={r.zeugnisnote} regeln={regeln} gross markiert={r.ueberschriebeneZeugnisnote != null} /></button></td>
      case 'leer':
        return <td key={`${sp.hj}leer`} className={kl(sp)}><div className="zelle" /></td>
    }
  }

  const fuss = (sp: Spalte) => {
    const w = sp.art === 'leistung' ? q.klassenschnitt(sp.l, lg) : sp.art === 'leer' ? undefined : mittel(spaltenwerte(sp))
    const key = sp.art === 'leistung' ? sp.l.id : sp.art === 'teil' ? `${sp.l.id}|${sp.t.id}` : sp.art === 'kategorie' ? `${sp.hj}k${sp.k.id}` : `${sp.hj}${sp.art}`
    if (sp.art === 'teil') return <td key={key} className={teilKlasse(sp)} style={{ height: 40, fontSize: 13 }}><Note wert={w} regeln={regeln} dezimal /></td>
    const basis = sp.art === 'leistung' ? (auf(sp.l) ? 'teil-gesamt' : '') : sp.art !== 'leer' ? 'schnitt-spalte' : ''
    return <td key={key} className={kl(sp, basis)} style={{ height: 40, fontSize: 13 }}><Note wert={w} regeln={regeln} dezimal /></td>
  }

  return (
    <div className="tabelle-wrap">
      <table className="noten" ref={(t) => t?.style.setProperty('--namen', `${t.querySelector<HTMLElement>('th.namen')!.offsetWidth}px`)}>
        <thead>
          <tr className="hj-zeile">
            <th className="namen" rowSpan={teileOffen ? 3 : 2} style={{ minWidth: 150, textAlign: 'left', padding: '0 10px 8px', verticalAlign: 'bottom' }}>
              <span className="sehrklein">{sichtbar.length < schueler.length ? `${sichtbar.length} von ${schueler.length}` : schueler.length} Schüler</span>
            </th>
            {gruppen.map((g) => (
              <th key={g.hj} colSpan={g.spalten.length} className={'hj-kopf' + (g.hj === 2 ? ' hj-grenze' : '') + (offen.has(g.hj) ? ' offen' : '')}>
                <button className="hj-knopf" onClick={() => umschalten(g.hj)} aria-expanded={offen.has(g.hj)}
                  title={offen.has(g.hj) ? 'Zuklappen' : 'Aufklappen'}>
                  <span className="pfeil">{offen.has(g.hj) ? '▾' : '▸'}</span>
                  {offen.has(g.hj) ? `${g.hj}. Halbjahr` : `${g.hj}. HJ`}
                  {g.hj === aktuell && offen.has(g.hj) && <span className="sehrklein aktuell">aktuell</span>}
                </button>
              </th>
            ))}
          </tr>
          {teileOffen && <tr className="band-zeile">{baender}</tr>}
          <tr>{spalten.map(kopf)}</tr>
        </thead>
        <tbody>
          {sichtbar.map((s) => (
            <tr key={s.id}>
              <td className="namen">
                <button className="namenszelle" onClick={() => oeffnen(<SchuelerDetail id={s.id} hj={aktuell} />)}>
                  <Avatar s={s} groesse={30} />
                  <span style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                    <strong style={{ fontSize: 14, whiteSpace: 'nowrap' }}>{ordnung === 'vorname' ? s.vorname : s.nachname}<GeburtstagMarke s={s} /></strong>
                    <span className="sehrklein" style={{ whiteSpace: 'nowrap' }}>{ordnung === 'vorname' ? s.nachname : s.vorname}{s.klasse && s.klasse !== lg.name && <span className="stammklasse"> · {s.klasse}</span>}
                      {zuWenig[s.id] != null && <span className="zu-wenig" title={`Erst ${zuWenig[s.id]} von mindestens ${mindest} Noten im ${aktuell}. Halbjahr`}>⚠︎ {zuWenig[s.id]}/{mindest}</span>}
                    </span>
                  </span>
                </button>
              </td>
              {spalten.map((sp) => zelle(sp, s))}
            </tr>
          ))}
          <tr className="schnitt-zeile">
            <td className="namen sehrklein" style={{ padding: '0 10px', fontWeight: 600 }}>Klassenschnitt</td>
            {spalten.map(fuss)}
          </tr>
        </tbody>
      </table>
    </div>
  )
}
