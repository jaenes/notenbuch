import { useSyncExternalStore } from 'react'
import { store } from './store'
import { Sync, type SyncStatus } from './sync'
import { supabase, SupabaseBackend } from './supabase'

// Verbindet Speicher und Sync: nach Änderungen, beim Zurückkehren in die App und jede Minute.

let sync: Sync | null = null
let status: SyncStatus = { art: 'aus' }
let angemeldetAls: string | null = null
let wiederherstellen = false
let linkMeldung: string | null = null
const hoerer = new Set<() => void>()
const melden = () => hoerer.forEach((h) => h())

export interface Verbindung {
  status: SyncStatus; email: string | null; entsperrt: boolean; konfiguriert: boolean
  /** über „Passwort vergessen“-Link gekommen: neues Konto-Passwort festlegen */
  wiederherstellen: boolean
  /** Meldung zu einem Link aus einer Supabase-Mail (bestätigt, abgelaufen …) */
  linkMeldung: string | null
}
let schnappschuss: Verbindung = { status, email: null, entsperrt: false, konfiguriert: false, wiederherstellen: false, linkMeldung: null }
function neuerSchnappschuss() {
  schnappschuss = { status, email: angemeldetAls, entsperrt: !!sync?.entsperrt, konfiguriert: !!supabase(), wiederherstellen, linkMeldung }
  melden()
}

export function useVerbindung(): Verbindung {
  return useSyncExternalStore((h) => { hoerer.add(h); return () => hoerer.delete(h) }, () => schnappschuss)
}

export function holeSync(): Sync | null {
  const sb = supabase()
  if (!sb) return null
  if (!sync) {
    sync = new Sync(store, new SupabaseBackend(sb))
    sync.onStatus = (s) => { status = s; neuerSchnappschuss() }
    store.onLokaleAenderung = () => sync?.bald()
  }
  return sync
}

// ---------- Links aus Supabase-Mails (Bestätigung, Passwort vergessen) ----------
// Sie kommen als #access_token=…&type=recovery bzw. #error=… zurück und würden sonst
// mit dem Hash-Router kollidieren. Deshalb beim Start auslesen und Adresse aufräumen.
const LINK_SPEICHER = 'notenbuch.authLink'

export function authLinkAusAdresse() {
  const h = location.hash.replace(/^#\/?/, '')
  if (!/(^|&)(access_token|error_code|error)=/.test(h)) return
  const p = new URLSearchParams(h)
  const link = {
    access_token: p.get('access_token'), refresh_token: p.get('refresh_token'), type: p.get('type'),
    error: p.get('error_code') || p.get('error'), beschreibung: p.get('error_description'),
  }
  try { sessionStorage.setItem(LINK_SPEICHER, JSON.stringify(link)) } catch { /* privat */ }
  history.replaceState(null, '', location.pathname + location.search + '#/sync')
}

async function authLinkVerarbeiten(sb: NonNullable<ReturnType<typeof supabase>>) {
  let roh: string | null = null
  try { roh = sessionStorage.getItem(LINK_SPEICHER); sessionStorage.removeItem(LINK_SPEICHER) } catch { /* privat */ }
  if (!roh) return
  const l = JSON.parse(roh) as { access_token: string | null; refresh_token: string | null; type: string | null; error: string | null; beschreibung: string | null }
  if (l.error) {
    linkMeldung = /expired|otp_expired/i.test(l.error + (l.beschreibung ?? ''))
      ? 'Der Link aus der Mail ist abgelaufen oder wurde schon benutzt. Bitte einen neuen anfordern.'
      : `Der Link aus der Mail hat nicht funktioniert (${l.beschreibung ?? l.error}).`
    return
  }
  if (!l.access_token || !l.refresh_token) return
  const { error } = await sb.auth.setSession({ access_token: l.access_token, refresh_token: l.refresh_token })
  if (error) { linkMeldung = fehlerText(error.message); return }
  if (l.type === 'recovery') wiederherstellen = true
  else if (l.type === 'signup' || l.type === 'email') linkMeldung = 'E-Mail-Adresse bestätigt – du bist angemeldet.'
}

export async function passwortVergessen(email: string): Promise<string> {
  const sb = supabase()
  if (!sb) return 'Supabase ist noch nicht eingerichtet.'
  const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname })
  return error ? fehlerText(error.message)
    : 'Falls es zu dieser E-Mail ein Konto gibt, ist jetzt eine Mail unterwegs (auch im Spam-Ordner nachsehen). Den Link darin am besten auf diesem Gerät öffnen – dann kannst du hier ein neues Konto-Passwort festlegen.'
}

export async function neuesKontoPasswort(passwort: string): Promise<string | null> {
  const sb = supabase()
  if (!sb) return 'Supabase ist noch nicht eingerichtet.'
  const { error } = await sb.auth.updateUser({ password: passwort })
  if (error) return /different from the old/i.test(error.message) ? 'Das neue Passwort muss sich vom alten unterscheiden.' : fehlerText(error.message)
  wiederherstellen = false
  linkMeldung = 'Neues Konto-Passwort gespeichert.'
  neuerSchnappschuss()
  return null
}

export function linkMeldungGelesen() { linkMeldung = null; neuerSchnappschuss() }

export async function verbindungStarten() {
  const sb = supabase()
  if (!sb) { neuerSchnappschuss(); return }
  await authLinkVerarbeiten(sb)
  const { data } = await sb.auth.getSession()
  angemeldetAls = data.session?.user.email ?? null
  sb.auth.onAuthStateChange((e, session) => {
    angemeldetAls = session?.user.email ?? null
    if (e === 'PASSWORD_RECOVERY') wiederherstellen = true
    neuerSchnappschuss()
  })
  const s = holeSync()!
  if (angemeldetAls && (await s.gemerktenSchluesselLaden())) {
    // Wurde das Notenbuch-Passwort auf einem anderen Gerät geändert, passt der gemerkte Schlüssel nicht mehr
    let passt = true
    try { passt = await s.schluesselPruefen() } catch { /* offline: später erneut */ }
    if (passt) void s.jetzt()
    else linkMeldung = 'Das Notenbuch-Passwort wurde auf einem anderen Gerät geändert. Bitte das neue Notenbuch-Passwort eingeben.'
  }
  neuerSchnappschuss()
}

if (typeof window !== 'undefined') {
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') void sync?.jetzt() })
  window.addEventListener('online', () => void sync?.jetzt())
  setInterval(() => { if (document.visibilityState === 'visible') void sync?.jetzt() }, 60_000)
}

/** Supabase-Fehler verständlich auf Deutsch */
export function fehlerText(m: string): string {
  const t = m.toLowerCase()
  if (t.includes('invalid login credentials')) return 'E-Mail oder Konto-Passwort stimmt nicht. Achtung: Hier gehört das Konto-Passwort hin, nicht das Notenbuch-Passwort.'
  if (t.includes('email not confirmed')) return 'Die E-Mail-Adresse ist noch nicht bestätigt. Bitte den Link in der Bestätigungs-E-Mail anklicken (auch im Spam-Ordner nachsehen) und dann hier anmelden.'
  if (t.includes('already registered') || t.includes('already been registered')) return 'Für diese E-Mail gibt es schon ein Konto. Bitte „Anmelden“ statt „Konto anlegen“ wählen.'
  if (t.includes('failed to fetch') || t.includes('network') || t.includes('load failed')) return 'Keine Verbindung zum Server. Bitte Internetverbindung prüfen.'
  if (t.includes('rate limit') || t.includes('too many')) return 'Zu viele Versuche. Bitte ein paar Minuten warten.'
  if (t.includes('password should be')) return 'Das Konto-Passwort ist zu kurz (mindestens 6 Zeichen).'
  if (t.includes('invalid email') || t.includes('unable to validate email')) return 'Die E-Mail-Adresse ist ungültig.'
  return m
}

export async function profilVorhanden(): Promise<boolean | null> {
  try { return (await holeSync()?.hatProfil()) ?? null } catch { return null }
}

export async function anmelden(email: string, passwort: string, registrieren: boolean): Promise<string | null> {
  const sb = supabase()
  if (!sb) return 'Supabase ist noch nicht eingerichtet.'
  const r = registrieren
    ? await sb.auth.signUp({ email, password: passwort, options: { emailRedirectTo: location.origin + location.pathname } })
    : await sb.auth.signInWithPassword({ email, password: passwort })
  if (r.error) return fehlerText(r.error.message)
  // Supabase meldet bei schon vorhandener E-Mail „Erfolg“ ohne Identitäten und schickt KEINE Mail
  if (registrieren && r.data.user && (r.data.user.identities?.length ?? 0) === 0)
    return 'Für diese E-Mail gibt es schon ein Konto – deshalb kommt keine neue Mail. Bitte einfach „Anmelden“ mit E-Mail und Konto-Passwort.'
  if (registrieren && !r.data.session) return 'Fast geschafft: Bitte bestätige die E-Mail, die Supabase dir geschickt hat, und melde dich dann an.'
  angemeldetAls = r.data.user?.email ?? email
  neuerSchnappschuss()
  return null
}

export async function entsperren(passwort: string) {
  const s = holeSync()
  if (!s) return 'falsch' as const
  const r = await s.entsperren(passwort.trim())
  if (r !== 'falsch') void s.jetzt()
  neuerSchnappschuss()
  return r
}

export async function abmelden(lokaleDatenLoeschen: boolean) {
  await sync?.sperren()
  await supabase()?.auth.signOut()
  angemeldetAls = null
  wiederherstellen = false
  if (lokaleDatenLoeschen) await store.lokalLoeschen()
  neuerSchnappschuss()
}

export async function bestaetigungErneutSenden(email: string): Promise<string> {
  const sb = supabase()
  if (!sb) return 'Supabase ist noch nicht eingerichtet.'
  const { error } = await sb.auth.resend({ type: 'signup', email, options: { emailRedirectTo: location.origin + location.pathname } })
  return error ? fehlerText(error.message) : 'Bestätigungs-Mail ist unterwegs. Bitte auch im Spam-Ordner nachsehen, dann den Link anklicken und hier „Anmelden“.'
}

export async function notenbuchPasswortAendern(passwort: string): Promise<string | null> {
  const s = holeSync()
  if (!s) return 'Supabase ist noch nicht eingerichtet.'
  try {
    await s.neuVerschluesseln(passwort.trim())
    linkMeldung = 'Neues Notenbuch-Passwort ist aktiv. Auf anderen Geräten musst du es beim nächsten Öffnen eingeben.'
    neuerSchnappschuss()
    return null
  } catch (e) {
    neuerSchnappschuss()
    return fehlerText(e instanceof Error ? e.message : String(e)) + ' – Deine Daten auf diesem Gerät sind unverändert. Bitte „Jetzt synchronisieren“ oder den Wechsel erneut versuchen.'
  }
}
