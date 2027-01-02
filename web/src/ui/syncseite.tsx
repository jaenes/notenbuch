import { useEffect, useState } from 'react'
import { Gruppe, Zeile, bestaetigen, zeigeHinweis } from './basis'
import { geheZu } from '../App'
import { abmelden, anmelden, bestaetigungErneutSenden, entsperren, fehlerText, holeSync, linkMeldungGelesen, neuesKontoPasswort, notenbuchPasswortAendern, passwortVergessen, profilVorhanden, useVerbindung } from '../daten/verbindung'
import { supabaseKonfig, supabaseKonfigSpeichern } from '../daten/supabase'
import { store } from '../daten/store'
import { entschluesseln, neuesSalz, schluesselAus, verschluesseln } from '../daten/krypto'
import type { Datensatz } from '../daten/modell'
import { SyncHinweis, VerschluesselungErklaert } from './synchinweis'

export function SyncSeite({ zurueck }: { zurueck: boolean }) {
  const v = useVerbindung()
  return (
    <>
      <div className="kopf">
        {zurueck && <button className="symbol" onClick={() => geheZu({ seite: 'start' })} aria-label="Zurück">‹</button>}
        <h1>Sync &amp; Sicherung</h1>
      </div>
      <div className="inhalt">
        <div className="seite">
          {v.linkMeldung && (
            <div className="hinweis-karte">
              <span>{v.linkMeldung}</span>
              <button className="link" onClick={linkMeldungGelesen}>OK</button>
            </div>
          )}
          {(!v.email || !v.entsperrt) && !v.wiederherstellen && <SyncHinweis />}
          {!v.konfiguriert ? <Einrichten /> : v.email && v.wiederherstellen ? <NeuesKontoPasswort email={v.email} /> : !v.email ? <Anmelden /> : !v.entsperrt ? <Entsperren email={v.email} /> : <Status />}
          <Sicherung />
          <Gruppe titel="Datenschutz" unter={v.email && v.entsperrt ? 'Sync ist an: Deine Daten werden verschlüsselt über einen Server von Supabase in Deutschland (Frankfurt am Main) übertragen und dort gespeichert.' : undefined}>
            {v.email && v.entsperrt && <div className="zeile"><VerschluesselungErklaert /></div>}
            <Zeile label="Gespeichert auf diesem Gerät"><span className="klein">{store.alle().length} Datensätze</span></Zeile>
          </Gruppe>
        </div>
      </div>
    </>
  )
}

function Einrichten() {
  const k = supabaseKonfig()
  const [url, setUrl] = useState(k?.url ?? '')
  const [key, setKey] = useState(k?.key ?? '')
  return (
    <Gruppe titel="Sync einrichten" unter="Einmalig: Werte aus deinem Supabase-Projekt (Project Settings → API). Die Anleitung steht in ANLEITUNG.md im Projekt.">
      <Zeile><input className="links" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="Project URL (https://….supabase.co)" autoCapitalize="off" /></Zeile>
      <Zeile><input className="links" value={key} onChange={(e) => setKey(e.target.value)} placeholder="anon public key" autoCapitalize="off" /></Zeile>
      <Zeile><button className="knopf primaer" disabled={!/^https:\/\/.+/.test(url) || key.length < 20} onClick={() => {
        supabaseKonfigSpeichern(url, key)
        location.reload()
      }}>Speichern</button></Zeile>
    </Gruppe>
  )
}

function Anmelden() {
  const [email, setEmail] = useState('')
  const [pw, setPw] = useState('')
  const [fehler, setFehler] = useState<string | null>(null)
  const [laeuft, setLaeuft] = useState(false)
  const [zeigen, setZeigen] = useState(false)
  const los = async (neu: boolean) => {
    setLaeuft(true); setFehler(null)
    try { setFehler(await anmelden(email.trim(), pw, neu)) } catch (e) { setFehler(fehlerText(e instanceof Error ? e.message : String(e))) }
    setLaeuft(false)
  }
  return (
    <Gruppe titel="Anmelden" unter="Auf weiteren Geräten (z. B. iPad) einfach „Anmelden“ – mit derselben E-Mail und demselben Konto-Passwort. Es kommt dabei keine Mail. „Konto anlegen“ nur ein einziges Mal beim allerersten Gerät.">
      <Zeile><input className="links" type="email" autoComplete="username" autoCapitalize="off" autoCorrect="off" spellCheck={false} value={email} onChange={(e) => setEmail(e.target.value)} placeholder="E-Mail" /></Zeile>
      <Zeile>
        <input className="links" type={zeigen ? 'text' : 'password'} autoComplete="current-password" autoCapitalize="off" autoCorrect="off" spellCheck={false}
          value={pw} onChange={(e) => setPw(e.target.value)} placeholder="Konto-Passwort (mind. 6 Zeichen)" />
        <button type="button" className="link" onClick={() => setZeigen(!zeigen)} aria-label="Passwort anzeigen">{zeigen ? '🙈 verbergen' : '👁 anzeigen'}</button>
      </Zeile>
      {fehler && <div className="hinweis" style={{ color: 'var(--orange)' }}>{fehler}
        {/bestätig/i.test(fehler) && email && <> <button className="link" onClick={async () => setFehler(await bestaetigungErneutSenden(email.trim()))}>Bestätigungs-Mail erneut senden</button></>}
      </div>}
      <Zeile>
        <button className="knopf primaer" disabled={laeuft || !email || pw.length < 6} onClick={() => los(false)}>Anmelden</button>
        <button className="knopf" disabled={laeuft || !email || pw.length < 6} onClick={() => los(true)}>Konto anlegen</button>
      </Zeile>
      <Zeile>
        <button className="link" disabled={laeuft} onClick={async () => {
          if (!/.+@.+\..+/.test(email.trim())) { setFehler('Bitte oben zuerst deine E-Mail-Adresse eintragen.'); return }
          setLaeuft(true); setFehler(await passwortVergessen(email.trim())); setLaeuft(false)
        }}>Konto-Passwort vergessen?</button>
      </Zeile>
    </Gruppe>
  )
}

function NeuesKontoPasswort({ email }: { email: string }) {
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const [fehler, setFehler] = useState<string | null>(null)
  const [laeuft, setLaeuft] = useState(false)
  return (
    <Gruppe titel="Neues Konto-Passwort festlegen" unter={`Für ${email}. Das ist nur das Passwort zum Anmelden – dein Notenbuch-Passwort (für die Verschlüsselung) bleibt unverändert, deine Noten bleiben erhalten.`}>
      <Zeile><input className="links" type="password" autoComplete="new-password" name="password" value={pw} onChange={(e) => setPw(e.target.value)} placeholder="Neues Konto-Passwort (mind. 6 Zeichen)" /></Zeile>
      <Zeile><input className="links" type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} placeholder="Wiederholen" /></Zeile>
      {fehler && <div className="hinweis" style={{ color: 'var(--rot)' }}>{fehler}</div>}
      <Zeile>
        <button className="knopf primaer" disabled={laeuft || pw.length < 6 || pw !== pw2} onClick={async () => {
          setLaeuft(true); setFehler(await neuesKontoPasswort(pw)); setLaeuft(false)
        }}>Speichern</button>
        {pw2 && pw2 !== pw && <span className="klein ungueltig">stimmt nicht überein</span>}
      </Zeile>
    </Gruppe>
  )
}

function Entsperren({ email }: { email: string }) {
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const [fehler, setFehler] = useState<string | null>(null)
  const [laeuft, setLaeuft] = useState(false)
  const [zeigen, setZeigen] = useState(false)
  const [erstes, setErstes] = useState<boolean | null>(null) // null = noch unbekannt
  useEffect(() => { void profilVorhanden().then((p) => setErstes(p == null ? null : !p)) }, [])
  const ok = pw.length >= 10 && (erstes ? pw2 === pw : true)
  // Sagt, warum „Entsperren“ noch grau ist
  const fehlt = 10 - pw.length
  const grund = ok ? null
    : !pw ? (erstes ? 'Denk dir ein neues Passwort mit mindestens 10 Zeichen aus, nicht das Konto-Passwort.' : null)
    : fehlt > 0 ? `Noch ${fehlt} Zeichen: Das Notenbuch-Passwort hat mindestens 10.${erstes ? '' : ' Das kürzere Konto-Passwort passt hier nicht.'}`
    : !pw2 ? 'Jetzt unten noch einmal dasselbe Passwort eingeben.'
    : 'Die beiden Passwörter stimmen nicht überein.'
  return (
    <Gruppe titel={erstes ? 'Notenbuch-Passwort festlegen' : 'Notenbuch-Passwort eingeben'}
      unter={erstes
        ? `Angemeldet als ${email}. Dieses zweite Passwort verschlüsselt deine Noten. Du gibst es später auf jedem weiteren Gerät ein. Gut merken – es lässt sich nicht zurücksetzen!`
        : `Angemeldet als ${email}. Gib dasselbe Notenbuch-Passwort ein, das du auf deinem ersten Gerät festgelegt hast – nicht das Konto-Passwort. Falls Safari ein „starkes Passwort“ vorschlägt: ablehnen.`}>
      <Zeile><input className="links" type={zeigen ? 'text' : 'password'} name="notenbuch-schluessel" autoComplete={erstes ? 'new-password' : 'off'} data-1p-ignore data-lpignore="true"
        autoCapitalize="off" autoCorrect="off" spellCheck={false}
        value={pw} onChange={(e) => setPw(e.target.value)} placeholder="Notenbuch-Passwort (mind. 10 Zeichen)" />
        <button type="button" className="link" onClick={() => setZeigen(!zeigen)} aria-label="Passwort anzeigen">{zeigen ? '🙈 verbergen' : '👁 anzeigen'}</button></Zeile>
      {erstes && <Zeile><input className="links" type={zeigen ? 'text' : 'password'} name="notenbuch-schluessel-2" autoComplete="new-password" autoCapitalize="off" autoCorrect="off"
        value={pw2} onChange={(e) => setPw2(e.target.value)} placeholder="Wiederholen" /></Zeile>}
      {grund && <div className="hinweis" role="status">{grund}</div>}
      {fehler && <div className="hinweis" style={{ color: 'var(--rot)' }}>{fehler}</div>}
      <Zeile>
        <button className="knopf primaer" disabled={laeuft || !ok} onClick={async () => {
          setLaeuft(true); setFehler(null)
          try {
            const r = await entsperren(pw)
            if (r === 'falsch') setFehler('Dieses Notenbuch-Passwort passt nicht zu deinen Daten auf dem Server. Häufige Ursache: das Konto-Passwort statt des Notenbuch-Passworts eingegeben, oder Safari hat ein vorgeschlagenes Passwort eingesetzt. Groß-/Kleinschreibung beachten.')
            else zeigeHinweis(r === 'neu' ? 'Sync ist eingerichtet. Deine Daten werden verschlüsselt hochgeladen.' : 'Entsperrt – Daten werden geladen.')
          } catch (e) {
            setFehler(fehlerText(e instanceof Error ? e.message : String(e)))
          }
          setLaeuft(false)
        }}>Entsperren</button>
        <span style={{ flex: 1 }} />
        <button className="link" onClick={() => abmelden(false)}>Abmelden</button>
      </Zeile>
    </Gruppe>
  )
}

function Status() {
  const v = useVerbindung()
  const s = v.status
  return (
    <Gruppe titel="Sync">
      <Zeile label="Konto"><span className="klein">{v.email}</span></Zeile>
      <Zeile label="Status">
        <span className="klein" style={s.art === 'fehler' ? { color: 'var(--rot)' } : undefined}>
          {s.art === 'laeuft' ? 'synchronisiere …' : s.art === 'fehler' ? `Fehler: ${fehlerText(s.text)}`
            : s.art === 'bereit' ? `zuletzt ${new Date(s.zuletzt ?? 0).toLocaleTimeString('de-DE')}${s.ungesendet ? ` · ${s.ungesendet} offen` : ''}` : '–'}
        </span>
      </Zeile>
      <Zeile>
        <button className="knopf" onClick={() => void holeSync()?.jetzt()}>Jetzt synchronisieren</button>
        <span style={{ flex: 1 }} />
        <button className="link" onClick={async () => {
          const loeschen = bestaetigen('Abmelden. Sollen die Noten auch von DIESEM Gerät entfernt werden? (OK = entfernen, Abbrechen = behalten)')
          await abmelden(loeschen)
        }}>Abmelden</button>
      </Zeile>
      <KontoPasswortAendern />
      <NotenbuchPasswortAendern />
    </Gruppe>
  )
}

function KontoPasswortAendern() {
  const [offen, setOffen] = useState(false)
  const [pw, setPw] = useState('')
  const [zeigen, setZeigen] = useState(false)
  const [fehler, setFehler] = useState<string | null>(null)
  const [laeuft, setLaeuft] = useState(false)
  if (!offen) return <Zeile><button className="link" onClick={() => setOffen(true)}>Konto-Passwort ändern …</button></Zeile>
  return (
    <div className="pw-aendern">
      <b>Neues Konto-Passwort</b>
      <p className="klein">Das Passwort zum Anmelden auf weiteren Geräten. Noten und Notenbuch-Passwort bleiben unverändert.</p>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <input className="feld" style={{ flex: 1 }} type={zeigen ? 'text' : 'password'} autoComplete="new-password" name="password" autoCapitalize="off" autoCorrect="off" spellCheck={false}
          value={pw} onChange={(e) => setPw(e.target.value)} placeholder="Neues Konto-Passwort (mind. 6 Zeichen)" />
        <button type="button" className="link" onClick={() => setZeigen(!zeigen)}>{zeigen ? '🙈 verbergen' : '👁 anzeigen'}</button>
      </div>
      {fehler && <div className="hinweis" style={{ color: 'var(--rot)' }}>{fehler}</div>}
      <div style={{ display: 'flex', gap: 8 }}>
        <button className="knopf primaer" disabled={laeuft || pw.length < 6} onClick={async () => {
          setLaeuft(true); setFehler(null)
          const f = await neuesKontoPasswort(pw)
          setLaeuft(false)
          if (f) setFehler(f)
          else { zeigeHinweis('Neues Konto-Passwort gespeichert.'); setOffen(false); setPw('') }
        }}>Speichern</button>
        <button className="knopf" disabled={laeuft} onClick={() => { setOffen(false); setPw(''); setFehler(null) }}>Abbrechen</button>
      </div>
    </div>
  )
}

function NotenbuchPasswortAendern() {
  const [offen, setOffen] = useState(false)
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const [fehler, setFehler] = useState<string | null>(null)
  const [laeuft, setLaeuft] = useState(false)
  if (!offen) return <Zeile><button className="link" onClick={() => setOffen(true)}>Notenbuch-Passwort ändern …</button></Zeile>
  return (
    <div className="pw-aendern">
      <b>Neues Notenbuch-Passwort</b>
      <p className="klein">Dieses Gerät verschlüsselt alle Noten mit dem neuen Passwort neu und ersetzt die Daten auf dem Server. Das alte Passwort brauchst du dafür nicht. Andere Geräte fragen danach nach dem neuen Passwort. Lade vorher zur Sicherheit unten eine Sicherung herunter.</p>
      <input className="feld" type="password" autoComplete="new-password" name="notenbuch-neu" value={pw} onChange={(e) => setPw(e.target.value)} placeholder="Neues Notenbuch-Passwort (mind. 10 Zeichen)" />
      <input className="feld" type="password" autoComplete="new-password" name="notenbuch-neu-2" value={pw2} onChange={(e) => setPw2(e.target.value)} placeholder="Wiederholen" />
      {fehler && <div className="hinweis" style={{ color: 'var(--rot)' }}>{fehler}</div>}
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        <button className="knopf primaer" disabled={laeuft || pw.trim().length < 10 || pw !== pw2} onClick={async () => {
          if (!bestaetigen('Notenbuch-Passwort jetzt ändern? Alle Daten werden neu verschlüsselt und auf dem Server ersetzt.')) return
          setLaeuft(true); setFehler(null)
          const f = await notenbuchPasswortAendern(pw)
          setLaeuft(false)
          if (f) setFehler(f)
          else { zeigeHinweis('Neues Notenbuch-Passwort ist aktiv.'); setOffen(false); setPw(''); setPw2('') }
        }}>{laeuft ? 'Verschlüssele neu …' : 'Passwort ändern'}</button>
        <button className="knopf" disabled={laeuft} onClick={() => { setOffen(false); setPw(''); setPw2(''); setFehler(null) }}>Abbrechen</button>
        {pw2 && pw2 !== pw && <span className="klein ungueltig">stimmt nicht überein</span>}
      </div>
    </div>
  )
}

function Sicherung() {
  const [laeuft, setLaeuft] = useState(false)
  const exportieren = async () => {
    const pw = prompt('Passwort für die Sicherungsdatei (mind. 10 Zeichen):')
    if (!pw || pw.length < 10) { if (pw != null) zeigeHinweis('Passwort zu kurz.'); return }
    setLaeuft(true)
    const salz = neuesSalz()
    const key = await schluesselAus(pw, salz)
    const c = await verschluesseln(key, JSON.stringify(store.alle()))
    const blob = new Blob([JSON.stringify({ format: 'notenbuch-sicherung', version: 1, salz, ...c })], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `Notenbuch-Sicherung-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    setLaeuft(false)
  }
  const importieren = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    try {
      const d = JSON.parse(await f.text())
      if (d.format !== 'notenbuch-sicherung') throw new Error('Keine Notenbuch-Sicherung.')
      const pw = prompt('Passwort der Sicherungsdatei:')
      if (!pw) return
      const liste = JSON.parse(await entschluesseln(await schluesselAus(pw, d.salz), d)) as Datensatz[]
      if (!bestaetigen(`${liste.length} Datensätze einspielen? Vorhandene Einträge mit gleicher ID werden überschrieben.`)) return
      store.alleSchreiben(liste)
      zeigeHinweis('Sicherung eingespielt.')
    } catch (err) {
      zeigeHinweis(err instanceof Error && err.message.includes('Notenbuch') ? err.message : 'Falsches Passwort oder beschädigte Datei.')
    }
  }
  return (
    <Gruppe titel="Sicherung" unter="Verschlüsselte Datei zum Aufbewahren (z. B. vor dem Schuljahreswechsel). Funktioniert auch ganz ohne Sync.">
      <Zeile>
        <button className="knopf" disabled={laeuft} onClick={exportieren}>Sicherung herunterladen</button>
        <label className="knopf" style={{ display: 'inline-block' }}>Sicherung einspielen<input type="file" accept=".json" hidden onChange={importieren} /></label>
      </Zeile>
    </Gruppe>
  )
}
