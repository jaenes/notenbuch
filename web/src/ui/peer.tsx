// Peer-Bewertung: Einstellung in der Leistung, Verteilung im Team und die Erklärung für die Lehrkraft.

import type { ReactNode } from 'react'
import { useDaten } from '../daten/store'
import type { Leistung, Lerngruppe, Schueler } from '../daten/modell'
import { Blatt, Gruppe, Note, Schalter, Segment, ZahlFeld, Zeile, useBlatt } from './basis'
import { anzeige, zahlText } from '../kern/notenformat'
import { JE_KOPF, type PeerRegel } from '../kern/peer'
import type { RasterTeam } from '../kern/raster'
import { gruppennoteVon, peerStandVon, rechenwegVon } from '../daten/rasterbewertung'
import { PeerZettelExport } from './pdfexport'

export const PEER_STANDARD: PeerRegel = { basis: 'kopf', prozent: 100 }

/** Link, der die Erklärung öffnet */
export function PeerHilfeLink() {
  const { oeffnen } = useBlatt()
  return <button className="link" onClick={() => oeffnen(<PeerHilfe />)}>So funktioniert die Peer-Bewertung ›</button>
}

/** Im Formular der Leistung */
export function PeerEinstellung({ peer, setze, mitRaster, ausGesperrt, basisGesperrt }: {
  peer?: PeerRegel; setze: (p?: PeerRegel) => void; mitRaster: boolean; ausGesperrt: boolean; basisGesperrt: boolean
}) {
  return (
    <Gruppe titel="Gruppenarbeit" unter={!peer ? undefined : ausGesperrt ? 'Zum Ausschalten erst die Teams auflösen, denn die Noten kommen aus den Teams.' : basisGesperrt ? 'Es sind schon Peer-Punkte eingetragen, deshalb lässt sich die Variante nicht mehr wechseln.'
      : mitRaster ? 'Die Verteilung wirkt nur auf die Teamkriterien. Einzelkriterien wie der Vortrag bleiben unberührt.' : 'Du gibst jedem Team eine Gruppennote. Die Teams bildest du nach dem Sichern: auf den Titel der Leistung tippen, dann auf „Teams, Peer-Punkte und Noten eintragen“.'}>
      {ausGesperrt ? <Zeile label="Peer-Bewertung im Team"><span className="klein">an</span></Zeile>
        : <Schalter label="Peer-Bewertung im Team" wert={!!peer} setze={(an) => setze(an ? PEER_STANDARD : undefined)} />}
      {peer && <>
        <div style={{ padding: 10 }}>{basisGesperrt
          ? <span className="klein">{peer.basis === 'kopf' ? `${JE_KOPF} Punkte pro Kopf, vor der Note verteilt` : 'Gruppennote × Mitglieder, nach der Note verteilt'}</span>
          : <Segment breit wert={peer.basis} setze={(basis) => setze({ ...peer, basis })} werte={[['kopf', `${JE_KOPF} Punkte pro Kopf`], ['note', 'Gruppennote verteilen']]} />}
          {!basisGesperrt && <div className="sehrklein" style={{ paddingTop: 8 }}>{peer.basis === 'kopf' ? 'Die Gruppe verteilt ihre Punkte, bevor sie die Note kennt.' : 'Die Gruppe kennt ihre Note und verteilt Gruppennote × Mitglieder.'}</div>}
        </div>
        <Zeile label="So stark zählt die Verteilung"><span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}><ZahlFeld wert={peer.prozent} setze={(p) => p != null && p >= 0 && p <= 100 && setze({ ...peer, prozent: p })} /> %</span></Zeile>
      </>}
      <Zeile><PeerHilfeLink /></Zeile>
    </Gruppe>
  )
}

/** Im Team: ausgehandelte Punkte eintragen */
export function PeerVerteilung({ l, lg, team, speichern }: { l: Leistung; lg: Lerngruppe; team: RasterTeam; speichern: (a: Partial<RasterTeam>) => void }) {
  const q = useDaten()
  const { oeffnen } = useBlatt()
  const regeln = q.regeln(lg)
  const st = peerStandVon(l, team, regeln.skala)
  if (!l.peer || !st || !team.mitglieder.length) return null
  const g = gruppennoteVon(l, team, regeln.skala)
  const rest = st.gesamt == null ? undefined : st.gesamt - st.summe
  const fehlt = team.mitglieder.filter((m) => { const e = q.eintrag(l.id, m); return e && e.status !== 'gewertet' })
  const stand: ReactNode = st.gesamt == null ? 'Trag zuerst die Gruppennote ein, daraus ergeben sich die Punkte zum Verteilen.'
    : st.zuviel ? `${zahlText(-rest!)} ${rest === -1 ? 'Punkt' : 'Punkte'} zu viel verteilt. So lange gilt für alle die Gruppennote.`
      : st.offen ? `Noch ${zahlText(rest)} zu verteilen. Gilt erst, wenn bei allen Punkte stehen.`
        : rest ? `${zahlText(rest)} ${rest === 1 ? 'Punkt ist' : 'Punkte sind'} nicht verteilt. Das ist erlaubt.` : 'Alle Punkte sind verteilt.'
  return (
    <Gruppe titel="Peer-Bewertung" rechts={<button className="link" onClick={() => oeffnen(<PeerZettelExport leistungId={l.id} teamId={team.id} />)}>Zettel drucken</button>}
      unter={l.peer.prozent < 100 ? `Die Verteilung zählt zu ${zahlText(l.peer.prozent)} %.` : undefined}>
      <Zeile label={st.gesamt == null ? 'Punkte zum Verteilen' : `${zahlText(st.summe)} von ${zahlText(st.gesamt)} Punkten`}>
        {st.soll != null && <button className="link" onClick={() => speichern({ peer: Object.fromEntries(team.mitglieder.map((m) => [m, st.soll])) })}>Gleich verteilen</button>}
      </Zeile>
      <div className={'peer-stand' + (st.zuviel ? ' zuviel' : st.gilt ? ' gilt' : '')} role="status">{stand}</div>
      {st.gesamt != null && team.mitglieder.map((m) => {
        const s = q.get<Schueler>(m)
        const e = q.eintrag(l.id, m)
        const weg = !fehlt.includes(m) && rechenwegVon(l, m, e, regeln.skala)
        return s && (
          <div key={m} className="zeile peer-zeile">
            <div className="label">{s.vorname} {s.nachname}{fehlt.includes(m) && <div className="sehrklein">fehlt, bekommt keine Note aus dem Team</div>}{weg && <div className="sehrklein">{weg.map((z) => <div key={z}>{z}</div>)}</div>}</div>
            <ZahlFeld className="feld peer-feld" wert={team.peer?.[m]} platzhalter={zahlText(st.soll)} setze={(p) => (p == null || p >= 0) && speichern({ peer: { ...team.peer, [m]: p } })} />
            <span className="peer-note">{e?.status === 'gewertet' ? <Note wert={q.wirksamerWert(e, l, lg)} regeln={regeln} markiert={e.ueberschreibung != null} /> : <span className="n-leer">–</span>}</span>
          </div>
        )
      })}
      {fehlt.length > 0 && <Zeile><button className="link" onClick={() => speichern({ mitglieder: team.mitglieder.filter((m) => !fehlt.includes(m)) })}>Wer fehlt, aus dem Team nehmen</button></Zeile>}
      {g != null && <Zeile label={l.art === 'note' ? 'Gruppennote' : 'Note der Teamkriterien'}><span className="klein">{anzeige(g, regeln)}</span></Zeile>}
      <Zeile><PeerHilfeLink /></Zeile>
    </Gruppe>
  )
}

export function PeerHilfe() {
  const { schliessen } = useBlatt()
  const tabelle = (kopf: string[], zeilen: string[][]) => (
    <table className="liste"><thead><tr>{kopf.map((k) => <th key={k}>{k}</th>)}</tr></thead>
      <tbody>{zeilen.map((z) => <tr key={z[0]}>{z.map((x, i) => <td key={i}>{i === z.length - 1 ? <b>{x}</b> : x}</td>)}</tr>)}</tbody></table>
  )
  return (
    <Blatt titel="Peer-Bewertung" rechts={<button className="knopf flach" onClick={schliessen}>Fertig</button>}>
      <div className="erst-text peer-hilfe">
        <section><h3>Worum es geht</h3>
          <p>Du benotest das Ergebnis der Gruppe. Die Gruppe entscheidet selbst, wer wie viel dazu beigetragen hat, und verteilt dafür Punkte. Aus beidem berechnet die App die Einzelnoten.</p></section>
        <section><h3>So gehst du vor</h3>
          <ol>
            <li>Schalte beim Anlegen der Leistung (Art „Note“ oder „Raster“) die Peer-Bewertung ein und sichere.</li>
            <li>Tippe in der Notenübersicht auf den Titel der Leistung und dann auf „Teams, Peer-Punkte und Noten eintragen“. Dort bildest du die Teams.</li>
            <li>Drucke den Zettel. Die Gruppe handelt die Punkte aus, alle unterschreiben.</li>
            <li>Trag im Team die Gruppennote ein oder bewerte die Teamkriterien im Raster.</li>
            <li>Übertrag die Punkte vom Zettel. Die Einzelnoten stehen sofort daneben.</li>
          </ol></section>
        <section><h3>Variante 1: 20 Punkte pro Kopf</h3>
          <p>Die Gruppe verteilt, bevor sie ihre Note kennt. Einzelnote = Gruppennote × eigene Punkte ÷ 20. Beispiel: drei Personen, also 60 Punkte, Gruppennote 11 MSS-Punkte (2).</p>
          {tabelle(['Person', 'Punkte', 'Rechnung', 'Einzelnote'], [['A', '23', '11 × 23 ÷ 20 = 12,65', '13 (1−)'], ['B', '18', '11 × 18 ÷ 20 = 9,9', '10 (2−)'], ['C', '19', '11 × 19 ÷ 20 = 10,45', '10 (2−)']])}</section>
        <section><h3>Variante 2: Gruppennote verteilen</h3>
          <p>Die Gruppe kennt ihre Note. Sie bekommt Gruppennote × Mitglieder als Punkte, und die eigenen Punkte sind gleich die Einzelnote. Beispiel: 10 MSS-Punkte × 3 Personen = 30 Punkte.</p>
          {tabelle(['Person', 'Einzelnote'], [['A', '14 (1)'], ['B', '8 (3)'], ['C', '8 (3)']])}
          <p style={{ marginTop: 8 }}>Beide Varianten rechnen im Kern gleich. Der Unterschied ist, ob die Gruppe ihre Note beim Verhandeln schon kennt.</p></section>
        <section><h3>Was die App dabei beachtet</h3>
          <ul>
            <li>Die Verteilung gilt erst, wenn bei allen Punkte stehen und nicht zu viel verteilt ist. Bis dahin bekommen alle die Gruppennote. Weniger zu verteilen ist erlaubt.</li>
            <li>Mehr als 15 Punkte bzw. eine bessere Note als 1 gibt es nicht. Nur eine 1+ der Gruppe bleibt erhalten.</li>
            <li>Gerundet wird nur einmal am Ende: 10,45 ergibt 10 Punkte.</li>
            <li>Bei Noten von 1 bis 6 rechnet die App in MSS-Punkten und danach zurück (1 = 14, 2 = 11, 3 = 8, 4 = 5, 5 = 2, 6 = 0).</li>
            <li>Im Raster wirkt die Verteilung nur auf die Teamkriterien, nicht auf Einzelkriterien wie den Vortrag.</li>
            <li>Mit „So stark zählt die Verteilung“ dämpfst du die Wirkung. Beispiel bei 50 %: Gruppennote 10, Verteilung allein 5, zusammen 7,5, also 8 Punkte. Den Rechenweg siehst du im Team und im Eintrag.</li>
            <li>Wer gefehlt hat, gehört nicht ins Team. Sonst stimmt die Punktsumme nicht.</li>
          </ul></section>
        <section><h3>Du entscheidest</h3>
          <p>Die Verteilung ist ein Vorschlag der Gruppe, die Note gibst du. Wirkt sie unfair, sprich mit der Gruppe oder überschreibe die Einzelnote im Eintrag des Schülers. Kläre die Regeln am besten, bevor die Arbeit beginnt.</p></section>
      </div>
    </Blatt>
  )
}
