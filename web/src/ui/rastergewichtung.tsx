// Gewichtung eines Rasters für eine Leistung anpassen: Bereiche (Fach/Methode) und Kriterien innerhalb der Bereiche.
// Geändert wird nur die Kopie in dieser Spalte, die Vorlage und andere Leistungen bleiben, wie sie sind.

import { useState } from 'react'
import { useDaten } from '../daten/store'
import type { Leistung, Lerngruppe } from '../daten/modell'
import { Blatt, Gruppe, Note, ZahlFeld, Zeile, useBlatt, zeigeHinweis } from './basis'
import { dezimal, zahlText } from '../kern/notenformat'
import { anteile, bereichProzentSetzen, gewichtEinheiten, gewichtSetzen, gewichteAus, gewichtungGueltig, gleicheGewichte, type RasterDef } from '../kern/raster'
import { gewichtungAnwenden, gewichtungFolgen, rasterListe } from '../daten/rasterbewertung'

export const gewichtungText = (r: RasterDef) => r.bereiche.filter((b) => b.prozent > 0 || r.kriterien.some((k) => k.bereich === b.id)).map((b) => `${b.name} ${zahlText(b.prozent)} %`).join(' · ')

/** Eingabefelder; auch beim Anlegen einer Leistung */
export function GewichteFelder({ r, setze }: { r: RasterDef; setze: (r: RasterDef) => void }) {
  const a = anteile(r)
  const summe = r.bereiche.reduce((s, b) => s + b.prozent, 0)
  const kriterium = (i: number[], gewicht: number) => setze(gewichtSetzen(r, i, gewicht))
  return (
    <>
      <Gruppe titel="Bereiche" unter={Math.abs(summe - 100) < 0.01
        ? r.bereiche.length === 2 ? 'Änderst du einen Bereich, passt sich der andere an.' : 'Anteil der Bereiche an der Gesamtnote.'
        : <span style={{ color: 'var(--rot)' }}>Die Bereiche ergeben zusammen {zahlText(summe)} %. Es müssen 100 % sein.</span>}>
        {r.bereiche.map((b, i) => (
          <Zeile key={b.id} label={b.name}><ZahlFeld wert={b.prozent} setze={(p) => setze(bereichProzentSetzen(r, i, p ?? 0))} /><span className="klein">%</span></Zeile>
        ))}
      </Gruppe>
      {r.bereiche.map((b) => r.kriterien.some((k) => k.bereich === b.id) && (
        <Gruppe key={b.id} titel={`Innerhalb von ${b.name}`}>
          {gewichtEinheiten(r, b.id).map((k) => (
            <div key={k.id} className="zeile rg-zeile">
              <div className="label">{k.titel}<div className="sehrklein">{k.gewicht > 0 ? `${dezimal(k.stellen.reduce((s, i) => s + a[i], 0), 1)} % der Note` : 'zählt nicht'}</div></div>
              <button className="knopf" aria-label={`${k.titel} weniger gewichten`} disabled={k.gewicht <= 0} onClick={() => kriterium(k.stellen, k.gewicht - 0.5)}>−</button>
              <ZahlFeld wert={k.gewicht} setze={(g) => kriterium(k.stellen, g ?? 0)} />
              <button className="knopf" aria-label={`${k.titel} stärker gewichten`} onClick={() => kriterium(k.stellen, k.gewicht + 0.5)}>＋</button>
            </div>
          ))}
        </Gruppe>
      ))}
      <div className="rg-hinweis">Gewicht 2 zählt doppelt so viel wie Gewicht 1 im selben Bereich, 0 zählt nicht.</div>
    </>
  )
}

export function RasterGewichtungBlatt({ leistungId, nr }: { leistungId: string; nr: number }) {
  const q = useDaten()
  const { schliessen } = useBlatt()
  const l = q.get<Leistung>(leistungId)
  const lg = q.get<Lerngruppe>(l?.lerngruppeId)
  const alt = l && rasterListe(l)[nr]
  const [r, setR] = useState<RasterDef | undefined>(alt)
  if (!l || !lg || !alt || !r) return <Blatt titel="–"><p>Nicht gefunden.</p></Blatt>
  const regeln = q.regeln(lg)
  const vorlage = q.rastervorlagen().find((v) => v.name === alt.name)
  const original = vorlage && gewichteAus(r, vorlage)
  const geaendert = !gleicheGewichte(r, alt)
  const gueltig = gewichtungGueltig(r)
  const folgen = geaendert && gueltig ? gewichtungFolgen(q, l, lg, nr, r) : []
  const sonder = folgen.filter((f) => f.sonder).length
  return (
    <Blatt titel="Gewichtung" links={<button className="knopf flach" onClick={schliessen}>Abbrechen</button>}
      rechts={<button className="knopf flach" disabled={!geaendert || !gueltig} onClick={() => {
        gewichtungAnwenden(l.id, nr, r)
        zeigeHinweis(folgen.length ? `Gewichtung geändert, ${folgen.length} ${folgen.length === 1 ? 'Note' : 'Noten'} neu berechnet` : 'Gewichtung geändert')
        schliessen()
      }}>Sichern</button>}>
      <div className="rg-hinweis">Gilt für alle, die in „{l.titel}“ mit „{alt.name}“ bewertet werden. Die Vorlage und andere Leistungen ändern sich nicht.</div>
      <GewichteFelder r={r} setze={setR} />
      {original && !gleicheGewichte(r, original) && <Gruppe><Zeile><button className="link" onClick={() => setR(original)}>Gewichte aus der Vorlage übernehmen</button></Zeile></Gruppe>}
      {folgen.length > 0 && (
        <Gruppe titel={`${folgen.length} ${folgen.length === 1 ? 'Note ändert' : 'Noten ändern'} sich`}
          unter={sonder ? <span style={{ color: 'var(--rot)' }}>* Diese Note kam nicht allein aus den Stufen, z. B. mit Kolloquium aus der Methodenbox. Beim Sichern wird sie nur noch aus den Stufen berechnet.</span> : undefined}>
          {folgen.map((f) => (
            <Zeile key={f.s.id} label={`${f.s.vorname} ${f.s.nachname}${f.sonder ? ' *' : ''}${f.fest ? ' (von Hand überschrieben, bleibt)' : ''}`}>
              <Note wert={f.alt} regeln={regeln} dezimal /><span className="klein">→</span><Note wert={f.neu} regeln={regeln} dezimal />
            </Zeile>
          ))}
        </Gruppe>
      )}
      {geaendert && gueltig && !folgen.length && <div className="rg-hinweis">An den bisherigen Noten ändert sich dadurch nichts.</div>}
    </Blatt>
  )
}

/** Zeile „Gewichtung“ mit den aktuellen Anteilen, öffnet das Blatt */
export function GewichtungZeile({ leistungId, r, nr, mitName }: { leistungId: string; r: RasterDef; nr: number; mitName?: boolean }) {
  const { oeffnen } = useBlatt()
  return (
    <div className="zeile klickbar" onClick={() => oeffnen(<RasterGewichtungBlatt leistungId={leistungId} nr={nr} />)}>
      <div className="label">Gewichtung{mitName ? `: ${r.name}` : ''}<div className="sehrklein">{gewichtungText(r)}</div></div>
      <button className="link">Anpassen ›</button>
    </div>
  )
}
