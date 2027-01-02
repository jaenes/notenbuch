// Kursarbeit Englisch/Französisch: Sprachteil (IQB-Raster) und frei benannte Teilnoten für den Inhalt.

import type { RasterDef, RasterWahl } from '../kern/raster'
import { anteile, bereichProzentSetzen, stufeVon, teilnotenGesamt } from '../kern/raster'
import { IQB_INHALT_URL, IQB_URL, artAusName, bandbreiteHinweise, inhaltArten, inhaltTeile, inhaltVorschlaege, neueTeilnote, teilAendern, teilnotenFehler, type InhaltArt } from '../kern/kursarbeit'
import { dezimal, zahlText, type Rechenregeln } from '../kern/notenformat'
import { Gruppe, NotenFeld, Schalter, ZahlFeld, Zeile } from './basis'

/** Aufbau festlegen: Verhältnis Sprache : Inhalt und die Teilnoten des Inhalts. fest = es gibt schon Bewertungen. */
export function KursarbeitAufbau({ r, setze, fach, mss, fest }: { r: RasterDef; setze: (r: RasterDef) => void; fach: string; mss: boolean; fest: boolean }) {
  const a = anteile(r)
  const fehler = teilnotenFehler(r)
  const teile = inhaltTeile(r)
  const passend = teile.filter((t) => !t.art && artAusName(t.name))
  return (
    <>
      <Gruppe titel="Aufbau der Kursarbeit" unter={<>Die Sprache bewertest du mit dem <a href={IQB_URL} target="_blank" rel="noreferrer">IQB-Raster</a> (Lexik, Grammatik und Textgestaltung zählen gleich viel). RLP gibt fürs Abitur 60 : 40 vor.</>}>
        {r.bereiche.map((b, i) => <Zeile key={b.id} label={b.name}><ZahlFeld wert={b.prozent} setze={(p) => setze(bereichProzentSetzen(r, i, p ?? 0))} /><span className="klein">%</span></Zeile>)}
        {mss && <Schalter label={<>Sperrklausel<div className="sehrklein">0 Punkte in Sprache oder Inhalt: höchstens 3 Punkte</div></>} wert={!!r.sperrklausel} setze={(an) => setze({ ...r, sperrklausel: an })} />}
      </Gruppe>
      <Gruppe titel="Teilnoten für den Inhalt" unter={fehler ? <span style={{ color: 'var(--rot)' }}>{fehler}</span>
        : fest ? 'Es gibt schon Bewertungen: Entfernen und Raster wechseln geht nicht mehr. Mit Gewicht 0 zählt eine Teilnote nicht. Änderungen berechnen die Noten neu.' : 'Gewicht 2 zählt doppelt so viel wie Gewicht 1. Du kannst auch Prozente eintragen, z. B. 30, 30 und 40.'}>
        {!fest && <div className="zeile ka-vorschlaege">{inhaltVorschlaege(fach).map((v) => (
          <button key={v.join()} className="knopf" onClick={() => setze({ ...r, kriterien: [...r.kriterien.filter((k) => !k.frei && !k.teil), ...v.map((t) => neueTeilnote(t))] })}>{v.join(', ')}</button>
        ))}</div>}
        {teile.map((t) => (
          <div key={t.id} className="ka-block">
            <div className="zeile ka-teil">
              <input className="feld" value={t.name} placeholder="z. B. Mediation" aria-label="Name der Teilnote" onChange={(e) => setze(teilAendern(r, t.id, { name: e.target.value }))} />
              <span className="sehrklein">{t.gewicht > 0 ? `${dezimal(t.stellen.reduce((s, i) => s + a[i], 0), 1)} %` : 'zählt nicht'}</span>
              <ZahlFeld wert={t.gewicht} setze={(g) => setze(teilAendern(r, t.id, { gewicht: Math.max(0, g ?? 0) }))} />
              {!fest && <button className="symbol" style={{ color: 'var(--rot)' }} aria-label={`${t.name || 'Teilnote'} entfernen`} disabled={teile.length < 2} onClick={() => setze({ ...r, kriterien: r.kriterien.filter((_, j) => !t.stellen.includes(j)) })}>✕</button>}
            </div>
            <div className="zeile ka-art">
              <select value={t.art ?? ''} disabled={fest} aria-label={`${t.name || 'Teilnote'} bewerten mit`} onChange={(e) => setze(teilAendern(r, t.id, { art: (e.target.value || undefined) as InhaltArt | undefined }))}>
                <option value="">Note direkt eintragen</option>
                {inhaltArten(fach).map(([art, name]) => <option key={art} value={art}>Raster: {name}</option>)}
              </select>
            </div>
          </div>
        ))}
        {!fest && passend.length > 0 && <Zeile><button className="link" onClick={() => setze(passend.reduce((x, t) => teilAendern(x, t.id, { art: artAusName(t.name) }), r))}>Passende Raster für {passend.map((t) => t.name).join(', ')} nehmen</button></Zeile>}
        <Zeile><button className="link" onClick={() => setze({ ...r, kriterien: [...r.kriterien, neueTeilnote('', teile[teile.length - 1]?.gewicht || 1)] })}>＋ Teilnote</button></Zeile>
      </Gruppe>
      {!fest && <div className="rg-hinweis">Mit Raster klickst du je Kriterium eine Stufe an, die App rechnet daraus die Teilnote. Die Kriterien folgen den <a href={IQB_INHALT_URL} target="_blank" rel="noreferrer">Hinweisen des IQB zum Inhalt</a>, die Stufen stehen in kurzen eigenen Worten. Alle Kriterien einer Teilnote zählen gleich viel. Sobald es Bewertungen gibt, lässt sich das Raster nicht mehr wechseln.</div>}
    </>
  )
}

/** Teilnoten eintragen */
export function TeilnotenFelder({ r, wahl, punkte, regeln, setze }: {
  r: RasterDef; wahl: RasterWahl; punkte: (number | null)[]; regeln: Rechenregeln; setze: (wahl: RasterWahl, punkte: (number | null)[]) => void
}) {
  const a = anteile(r)
  const mss = regeln.skala === 'punkte15'
  return (
    <>{r.bereiche.map((b) => r.kriterien.some((k) => k.frei && k.bereich === b.id) && (
      <Gruppe key={b.id} titel={`${b.name} (${zahlText(b.prozent)} %)`} unter={`Leer heißt: noch offen. Nicht bearbeitete Aufgaben bitte mit ${mss ? '0 Punkten' : 'Note 6'} eintragen.`}>
        {r.kriterien.map((k, i) => k.frei && k.bereich === b.id && (
          <Zeile key={k.id} label={<>{k.titel}<div className="sehrklein">{k.gewicht > 0 ? `${dezimal(a[i], 1)} % der Note` : 'zählt nicht'}</div></>}>
            <NotenFeld regeln={regeln} wert={wahl[i] == null ? undefined : punkte[i] ?? undefined} platzhalter={mss ? '0–15' : 'z. B. 2+'} setze={(n) => {
              const w = Array.from(r.kriterien, (_, j) => wahl[j] ?? null), p = Array.from(r.kriterien, (_, j) => punkte[j] ?? null)
              w[i] = n == null ? null : stufeVon(n, regeln.skala)
              p[i] = n ?? null
              setze(w, p)
            }} />
          </Zeile>
        ))}
      </Gruppe>
    ))}</>
  )
}

/** Zeilen für den Ergebnisbalken: Teilnoten, offene Teile, Sperrklausel */
export function teilnotenZeilen(r: RasterDef, wahl: RasterWahl, punkte: (number | null)[], skala: Rechenregeln['skala']): string[] {
  const g = teilnotenGesamt(r, wahl, skala, punkte)
  return [
    ...g.teile.map((t) => `${t.bereich.name} (${zahlText(t.bereich.prozent)} %): ${t.wert == null ? 'noch offen' : dezimal(t.wert, 2)}${t.wert != null && t.offen ? `, ${t.offen} offen` : ''}`),
    ...(g.gekappt ? ['Sperrklausel: 0 Punkte in einem Bereich, höchstens 3 Punkte'] : []),
  ]
}

export function BandbreiteHinweis({ r, wahl }: { r: RasterDef; wahl: RasterWahl }) {
  const h = bandbreiteHinweise(r, wahl)
  return h.length ? <div className="ka-hinweis" role="status">{h.map((x) => <div key={x}>⚠️ {x}</div>)}</div> : null
}
