import { store, useDaten } from '../daten/store'
import { FARBEN, type Kategorie, type Lerngruppe, type Schuljahr } from '../daten/modell'
import { Gruppe, Schalter, ZahlFeld, Zeile, bestaetigen, useBlatt } from './basis'
import { skalaName, zahlText, type Notenskala } from '../kern/notenformat'
import { runden } from '../kern/rechner'
import { geheZu } from '../App'
import { GewichtBlatt } from './leistung'
import { SymbolWahl } from './symbol'
import { VorlagenAuswahl, VorlagenBlatt } from './notenschluessel'
import { ausVorlage, passendeVorlage } from '../kern/vorlagen'

export function Gewichtung({ lg }: { lg: Lerngruppe }) {
  const q = useDaten()
  const { oeffnen } = useBlatt()
  const kats = q.kategorien(lg.id)
  const summe = kats.reduce((s, k) => s + k.gewicht, 0)
  const regeln = q.regeln(lg)
  const setze = (a: Partial<Lerngruppe>) => store.aendern(lg, a)
  return (
    <div className="seite">
      <Gruppe titel="Kategorien und Gewichtung"
        unter="Beliebig viele Kategorien, Gewichte sind relativ: 50/50, 1/1 oder 2/2 bedeuten dasselbe. Innerhalb einer Kategorie zählt jede Leistung mit ihrem eigenen Gewicht (unten oder in der Tabelle auf ×1 tippen).">
        {kats.map((k) => <KategorieZeile key={k.id} k={k} summe={summe} />)}
        <div className="zeile"><button className="link" onClick={() =>
          store.anlegen<Kategorie>({ typ: 'kategorie', lerngruppeId: lg.id, name: 'Neue Kategorie', gewicht: 1, sortierung: kats.length })}>＋ Kategorie hinzufügen</button></div>
      </Gruppe>

      {[1, 2].map((hj) => {
        const ls = q.leistungen(lg.id, hj)
        if (!ls.length) return null
        return (
          <Gruppe key={hj} titel={`Gewichte der Leistungen · ${hj}. Halbjahr`}>
            {ls.map((l) => {
              const kat = kats.find((k) => k.id === l.kategorieId)
              return (
                <div key={l.id} className="zeile klickbar" onClick={() => oeffnen(<GewichtBlatt id={l.id} />)}>
                  <div className="label">{l.titel}<div className="sehrklein">{kat?.name ?? 'ohne Kategorie – zählt nicht'}{l.geplant ? ' · geplant' : ''}</div></div>
                  <span className="gewicht-chip">×{zahlText(l.gewicht)}</span>
                </div>
              )
            })}
          </Gruppe>
        )
      })}

      <Gruppe unter={lg.leereKategorienUmverteilen
        ? 'Hat ein Schüler in einer Kategorie noch keine Note, zählen nur die übrigen. Das steht im Rechenweg.'
        : 'Solange eine Kategorie leer ist, wird keine Zeugnisnote berechnet.'}>
        <Schalter label="Gewicht leerer Kategorien verteilen" wert={lg.leereKategorienUmverteilen} setze={(b) => setze({ leereKategorienUmverteilen: b })} />
      </Gruppe>

      <Gruppe titel="Zeugnisnote" unter={lg.skala === 'punkte15' ? 'Notenpunkte werden ab ,5 aufgerundet (10,5 → 11).'
        : `Beispiel: Schnitt 2,50 → ${runden(2.5, regeln)}, Schnitt 2,49 → ${runden(2.49, regeln)}.`}>
        <Zeile label="Rundung">
          <select disabled={lg.skala === 'punkte15'} value={lg.rundungsgrenze} onChange={(e) => setze({ rundungsgrenze: Number(e.target.value) })}>
            <option value={0.5}>ab ,50 schlechter</option>
            <option value={0.51}>erst ab ,51 schlechter</option>
            <option value={0.45}>ab ,45 schlechter</option>
          </select>
        </Zeile>
        <Schalter label="2. Halbjahr = Jahresnote (beide Halbjahre)" wert={lg.jahresnoteAusBeidenHalbjahren} setze={(b) => setze({ jahresnoteAusBeidenHalbjahren: b })} />
        {lg.jahresnoteAusBeidenHalbjahren && (
          <>
            <Zeile label="Gewichtung der Halbjahre">
              <select value={lg.anteilHalbjahr1 ?? 50} onChange={(e) => setze({ anteilHalbjahr1: Number(e.target.value) })}>
                {[[50, '1. HJ 50 % · 2. HJ 50 %'], [40, '1. HJ 40 % · 2. HJ 60 %'], [100 / 3, '1. HJ 1/3 · 2. HJ 2/3'], [30, '1. HJ 30 % · 2. HJ 70 %'], [25, '1. HJ 25 % · 2. HJ 75 %'], [60, '1. HJ 60 % · 2. HJ 40 %']]
                  .map(([w, t]) => <option key={String(w)} value={w}>{t}</option>)}
              </select>
            </Zeile>
            <div className="zeile"><span className="sehrklein">Jahresnote = Schnitt 1. HJ × Anteil + Schnitt 2. HJ × Anteil, dann gerundet. Ist die Zeugnisnote im 1. HJ von Hand gesetzt, zählt diese.</span></div>
          </>
        )}
      </Gruppe>

      <Gruppe titel="Zusatzfunktionen" unter={lg.prozessnoten
        ? 'Im ＋-Menü gibt es den Import aus HeLP Desk. Die Noten landen als Leistungen in „Sonstige Leistungen“ (oder einer Kategorie deiner Wahl).'
        : 'Einschalten zeigt im ＋-Menü den Import aus HeLP Desk.'}>
        <Schalter label="Import aus HeLP Desk anbieten" wert={!!lg.prozessnoten} setze={(an) => setze({ prozessnoten: an })} />
      </Gruppe>

      <Gruppe titel="Notenschlüssel" unter="Gilt für neue Punkte-Leistungen dieser Lerngruppe. Bereits angelegte Leistungen behalten ihren Schlüssel – den kannst du in der Leistung ändern.">
        <Zeile label="Standard">
          <VorlagenAuswahl skala={q.regeln(lg).skala}
            aktuell={lg.standardSchluessel ? passendeVorlage(lg.standardSchluessel, lg.standardRundung ?? 'exakt', q.vorlagen(q.regeln(lg).skala), q.regeln(lg)) : undefined}
            waehle={(v) => setze({ standardSchluessel: ausVorlage(v, q.regeln(lg)), standardRundung: v.rundung })} />
        </Zeile>
        <Zeile><button className="link" onClick={() => oeffnen(<VorlagenBlatt />)}>Notenschlüssel verwalten / eigenen anlegen …</button></Zeile>
      </Gruppe>

      <Gruppe titel="Mindestanzahl Noten" unter="Wer bis zum Notenschluss weniger Noten hat, erscheint unter „Anstehend“ und ist in der Tabelle markiert. Schüler mit überschriebener Zeugnisnote zählen nicht. 0 schaltet die Warnung aus.">
        <Zeile label="Noten pro Halbjahr mindestens">
          <select value={q.mindestNoten(lg)} onChange={(e) => setze({ mindestNoten: Number(e.target.value) })}>
            {[0, 1, 2, 3, 4, 5, 6].map((n) => <option key={n} value={n}>{n === 0 ? 'keine Warnung' : n}</option>)}
          </select>
        </Zeile>
      </Gruppe>

      <Gruppe titel="Notenskala" unter="Beim Wechsel der Skala werden eingetragene Noten nicht umgerechnet. Der Tendenz-Abstand gilt für neu eingegebene Noten.">
        <Zeile label="Skala">
          <select value={lg.skala} onChange={(e) => setze({ skala: e.target.value as Notenskala })}>
            {Object.entries(skalaName).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </Zeile>
        {lg.skala === 'note1bis6' && (
          <Zeile label="Tendenzen">
            <select value={lg.tendenz} onChange={(e) => setze({ tendenz: Number(e.target.value) })}>
              <option value={0.25}>2+ = 1,75 · 2- = 2,25</option>
              <option value={0.3}>2+ = 1,7 · 2- = 2,3</option>
              <option value={1 / 3}>2+ = 1,67 · 2- = 2,33</option>
            </select>
          </Zeile>
        )}
      </Gruppe>

      <Gruppe titel="Lerngruppe">
        <Zeile label="Name"><input value={lg.name} onChange={(e) => setze({ name: e.target.value })} /></Zeile>
        <Zeile label="Fach"><input value={lg.fach} onChange={(e) => setze({ fach: e.target.value })} /></Zeile>
        <Zeile label="Farbe">
          <span style={{ display: 'flex', gap: 8 }}>
            {Object.entries(FARBEN).map(([k, c]) => (
              <button key={k} aria-label={k} onClick={() => setze({ farbe: k })} style={{ width: 22, height: 22, borderRadius: 11, background: c, border: lg.farbe === k ? '3px solid var(--text)' : 0 }} />
            ))}
          </span>
        </Zeile>
        <Zeile label="Abteilung">
          <select value={lg.abteilungId ?? ''} onChange={(e) => setze({ abteilungId: e.target.value || undefined })}>
            <option value="">keine (Standardtermin)</option>
            {(q.get<Schuljahr>(lg.schuljahrId)?.abteilungen ?? []).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
        </Zeile>
        <div className="zeile"><span className="sehrklein">Notenschluss: {[1, 2].map((h) => { const d = q.notenschluss(lg, h as 1 | 2); return `${h}. HJ ${d ? d.split('-').reverse().join('.') : '–'}` }).join(' · ')}
          {' '}– Abteilungen legst du beim Schuljahr an (Seitenleiste → „Notenschluss“).</span></div>
        <Zeile label="Symbol"><span style={{ fontSize: 22 }}>{lg.symbol ?? '–'}</span></Zeile>
        <SymbolWahl wert={lg.symbol} setze={(sym) => setze({ symbol: sym })} />
        <Zeile><button className="link" style={{ color: 'var(--rot)' }} onClick={() => {
          if (bestaetigen(`Lerngruppe „${lg.name}“ mit allen Schülern und Noten löschen?`)) { store.loeschen(lg.id); geheZu({ seite: 'start' }) }
        }}>Lerngruppe löschen</button></Zeile>
      </Gruppe>
    </div>
  )
}

function KategorieZeile({ k, summe }: { k: Kategorie; summe: number }) {
  return (
    <div className="zeile">
      <input className="links" value={k.name} onChange={(e) => store.aendern(k, { name: e.target.value })} aria-label="Name der Kategorie" />
      <ZahlFeld wert={k.gewicht} setze={(g) => g != null && g >= 0 && store.aendern(k, { gewicht: g })} className="zahl" />
      <span className="klein" style={{ width: 52, textAlign: 'right' }}>{summe > 0 ? `${Math.round((k.gewicht / summe) * 100)} %` : ''}</span>
      <button className="symbol" style={{ color: 'var(--rot)', fontSize: 16 }} aria-label="Kategorie löschen" onClick={() => {
        if (bestaetigen(`Kategorie „${k.name}“ löschen? Ihre Leistungen bleiben erhalten, zählen aber erst wieder, wenn du ihnen eine Kategorie gibst.`)) store.loeschen(k.id)
      }}>✕</button>
    </div>
  )
}
