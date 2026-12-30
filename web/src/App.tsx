import { useEffect, useState } from 'react'
import { BlattStapel, Toast, useBlatt, useBreit } from './ui/basis'
import { useDaten } from './daten/store'
import { useVerbindung } from './daten/verbindung'
import { FARBEN, type Lerngruppe, type Schuljahr } from './daten/modell'
import { GesamtAnstehend } from './ui/anstehend'
import { heuteISO, kurzDatum } from './kern/notenschluss'
import { LerngruppeSeite } from './ui/lerngruppe'
import { SchuljahrFormular, LerngruppeFormular } from './ui/formulare'
import { SyncSeite } from './ui/syncseite'
import { VorlagenBlatt } from './ui/notenschluessel'
import { UpdateKarte, VersionZeile } from './ui/update'
import { RasterBlatt } from './ui/raster'
import { UebernahmeWaechter } from './ui/uebernahme'
import { KiBlatt, KiWaechter } from './ui/ki'
import { AppEinstellungen } from './ui/appeinstellungen'
import { SymbolBild, WerkzeugBild, ersatzSymbol } from './ui/symbol'
import { DesignZier, Schriftzug } from './ui/design'
import { Startanimation } from './ui/start'
import { beispieldatenAnlegen } from './daten/beispiel'

// Mini-Router über den Hash (funktioniert auf GitHub Pages ohne Server-Konfiguration)
export type Route = { seite: 'start' } | { seite: 'anstehend' } | { seite: 'lg'; id: string } | { seite: 'sync' } | { seite: 'app' }

function leseRoute(): Route {
  const h = location.hash.replace(/^#\/?/, '')
  const [a, b] = h.split('/')
  if (a === 'lg' && b) return { seite: 'lg', id: b }
  if (a === 'anstehend') return { seite: 'anstehend' }
  if (a === 'app') return { seite: 'app' }
  if (a === 'sync') return { seite: 'sync' }
  return { seite: 'start' }
}

export function geheZu(r: Route) {
  location.hash = r.seite === 'lg' ? `/lg/${r.id}` : r.seite === 'start' ? '/' : `/${r.seite}`
}

function useRoute() {
  const [r, setR] = useState(leseRoute)
  useEffect(() => {
    const f = () => setR(leseRoute())
    window.addEventListener('hashchange', f)
    return () => window.removeEventListener('hashchange', f)
  }, [])
  return r
}

export function App() {
  return (
    <BlattStapel>
      <Inhalt />
      <Toast />
      <UpdateKarte />
      <UebernahmeWaechter />
      <KiWaechter />
      <Startanimation />
    </BlattStapel>
  )
}

function Inhalt() {
  const route = useRoute()
  const breit = useBreit()
  const zeigeLeiste = breit || route.seite === 'start'
  const zeigeHaupt = breit || route.seite !== 'start'
  return (
    <div className={'app' + (breit ? '' : ' schmal')}>
      {zeigeLeiste && <Seitenleiste route={route} />}
      {zeigeHaupt && (
        <main className="hauptbereich">
          {route.seite === 'lg' ? <LerngruppeSeite key={route.id} id={route.id} zurueck={!breit} />
            : route.seite === 'sync' ? <SyncSeite zurueck={!breit} />
            : route.seite === 'app' ? <AppEinstellungen zurueck={!breit} />
            : <GesamtAnstehend zurueck={!breit && route.seite !== 'start'} />}
        </main>
      )}
    </div>
  )
}

function SyncAnzeige() {
  const v = useVerbindung()
  const [farbe, text] = !v.konfiguriert || !v.email || !v.entsperrt
    ? ['var(--text3)', 'Nur auf diesem Gerät']
    : v.status.art === 'fehler' ? ['var(--rot)', 'Sync-Fehler']
    : v.status.art === 'laeuft' ? ['var(--orange)', 'Synchronisiere …']
    : ['var(--gruen)', 'Synchronisiert']
  return (
    <button className={'sl-eintrag'} onClick={() => geheZu({ seite: 'sync' })}>
      <span className="sync-punkt" style={{ background: farbe }} />
      <span className="klein">{text}</span>
    </button>
  )
}

function MiniCountdown({ sj }: { sj: Schuljahr }) {
  const q = useDaten()
  const heute = heuteISO()
  const kommend = q.termine(sj).filter((t) => t.datum && t.datum >= heute)
    .map((t) => ({ ...t, st: q.schultageBis(sj, t.datum!, heute) }))
    .sort((a, b) => a.datum!.localeCompare(b.datum!))
  const geburtstage = q.geburtstage(sj.id, 0)
  if (!kommend.length && !geburtstage.length) return null
  const warnungen = q.lerngruppen(sj.id).reduce((n, lg) => n + q.anstehend(lg, q.halbjahrVon(lg)).slice(1).filter((p) => p.dringlichkeit >= 2).length, 0)
  return (
    <button className="mini-countdown" onClick={() => geheZu({ seite: 'anstehend' })}>
      <span className="text" style={{ gap: 6 }}>
        {kommend.map((t) => (
          <span key={t.abteilungId ?? 'ohne'} className="mini-zeile">
            <span className={`zahl ${t.st <= 5 ? 'rot' : t.st <= 15 ? 'orange' : ''}`}>{t.st}</span>
            <span style={{ display: 'flex', flexDirection: 'column' }}>
              <strong>{t.st === 1 ? 'Schultag' : 'Schultage'}{t.titel ? ` · ${t.titel}` : ' bis Notenschluss'}</strong>
              <span className="klein">{t.hj}. Halbjahr · {kurzDatum(t.datum!)}</span>
            </span>
          </span>
        ))}
        {geburtstage.length > 0 && <span className="klein">🎂 Heute: {geburtstage.map(({ s, lg }) => `${s.vorname} (${lg.name})`).join(', ')}</span>}
        {warnungen > 0 && <span className="klein">⚠️ {warnungen} dringende Punkte offen</span>}
      </span>
      <span className="klein" aria-hidden>›</span>
    </button>
  )
}

/** Lerngruppen nach Klasse gebündelt: mehrere Fächer stehen zusammen */
function klassenGruppen(q: ReturnType<typeof useDaten>, sjId: string): Lerngruppe[][] {
  const m = new Map<string, Lerngruppe[]>()
  for (const lg of q.lerngruppen(sjId)) m.set(q.klasseId(lg), [...(m.get(q.klasseId(lg)) ?? []), lg])
  return [...m.values()]
}

function Seitenleiste({ route }: { route: Route }) {
  const q = useDaten()
  const { oeffnen } = useBlatt()
  const schuljahre = q.schuljahre()
  const aktivLg = route.seite === 'lg' ? route.id : null
  const breit = useBreit()
  return (
    <nav className="seitenleiste sl-flaeche" aria-label="Lerngruppen">
      <div className="sl-titel">
        <h2><span className="logo" aria-hidden>N</span><Schriftzug /></h2>
        <button className={'symbol sl-zahnrad' + (route.seite === 'app' ? ' an' : '')} aria-label="App-Einstellungen" title="App-Einstellungen" onClick={() => geheZu({ seite: 'app' })}><WerkzeugBild art="zahnrad" /></button>
        <button className="symbol" aria-label="Neues Schuljahr" title="Neues Schuljahr" onClick={() => oeffnen(<SchuljahrFormular />)}>＋</button>
      </div>
      <button className={'sl-eintrag' + (route.seite === 'anstehend' ? ' aktiv' : '')} onClick={() => geheZu({ seite: 'anstehend' })}>
        <WerkzeugBild art="kalender" /> Anstehend
      </button>
      <SyncAnzeige />
      {!breit && schuljahre[0] && <MiniCountdown sj={schuljahre[0]} />}
      {schuljahre.map((sj) => (
        <div key={sj.id}>
          <div className="sl-abschnitt">
            <span>Schuljahr {sj.name}</span>
            <button className="link sehrklein" onClick={() => oeffnen(<SchuljahrFormular schuljahr={sj} />)}>Notenschluss</button>
          </div>
          {klassenGruppen(q, sj.id).map((fach) => fach.length > 1 && (
            <div key={'k' + fach[0].id} className="sl-klasse"><strong>{fach[0].name}</strong>{q.istKlassenlehrer(fach[0]) && <span className="klein">Klassenlehrer</span>}</div>
          )).flatMap((kopf, i) => [kopf, ...klassenGruppen(q, sj.id)[i].map((lg) => (
            <button key={lg.id} className={'sl-eintrag' + (aktivLg === lg.id ? ' aktiv' : '') + (kopf ? ' sl-fach' : '')} onClick={() => geheZu({ seite: 'lg', id: lg.id })}>
              <SymbolBild symbol={lg.symbol || ersatzSymbol(lg)} farbe={FARBEN[lg.farbe] ?? FARBEN.blau} groesse={30} />
              <span style={{ display: 'flex', flexDirection: 'column' }}>
                <strong>{kopf ? lg.fach || 'ohne Fach' : lg.name}</strong>
                {!kopf && (lg.fach || q.abteilung(lg) || q.istKlassenlehrer(lg)) && <span className="klein">{[lg.fach, q.abteilung(lg)?.name, q.istKlassenlehrer(lg) && 'Klassenlehrer'].filter(Boolean).join(' · ')}</span>}
              </span>
            </button>
          ))])}
          <button className="sl-eintrag link" style={{ color: 'var(--akzent)' }} onClick={() => oeffnen(<LerngruppeFormular schuljahr={sj} />)}>
            ＋ Lerngruppe hinzufügen
          </button>
        </div>
      ))}
      {schuljahre.length > 0 && (
        <>
          <div className="sl-abschnitt"><span>Werkzeuge</span></div>
          <button className="sl-eintrag" onClick={() => oeffnen(<KiBlatt />)}>
            <WerkzeugBild art="funken" /> Noten mit KI eintragen
          </button>
          <button className="sl-eintrag" onClick={() => oeffnen(<VorlagenBlatt />)}>
            <WerkzeugBild art="lineal" /> Notenschlüssel
          </button>
        </>
      )}
      {schuljahre.length > 0 && (
        <button className="sl-eintrag" onClick={() => oeffnen(<RasterBlatt />)}>
          <WerkzeugBild art="puzzle" /> Bewertungsraster
        </button>
      )}
      {schuljahre.length === 0 && (
        <div className="leer" style={{ padding: '30px 16px' }}>
          <p>Noch kein Schuljahr angelegt.</p>
          <p><button className="knopf primaer" onClick={() => oeffnen(<SchuljahrFormular />)}>Schuljahr anlegen</button></p>
          <p><button className="knopf" onClick={() => geheZu({ seite: 'lg', id: beispieldatenAnlegen() })}>Beispieldaten ausprobieren</button></p>
        </div>
      )}
      <VersionZeile />
      <DesignZier />
    </nav>
  )
}
