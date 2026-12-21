import { useSyncExternalStore } from 'react'
import { store } from './store'
import { Sync, type SyncStatus } from './sync'
import { supabase, SupabaseBackend } from './supabase'

// Verbindet Speicher und Sync: nach Änderungen, beim Zurückkehren in die App und jede Minute.

let sync: Sync | null = null
let status: SyncStatus = { art: 'aus' }
let angemeldetAls: string | null = null
const hoerer = new Set<() => void>()
const melden = () => hoerer.forEach((h) => h())

export interface Verbindung { status: SyncStatus; email: string | null; entsperrt: boolean; konfiguriert: boolean }
let schnappschuss: Verbindung = { status, email: null, entsperrt: false, konfiguriert: false }
function neuerSchnappschuss() {
  schnappschuss = { status, email: angemeldetAls, entsperrt: !!sync?.entsperrt, konfiguriert: !!supabase() }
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

export async function verbindungStarten() {
  const sb = supabase()
  if (!sb) { neuerSchnappschuss(); return }
  const { data } = await sb.auth.getSession()
  angemeldetAls = data.session?.user.email ?? null
  sb.auth.onAuthStateChange((_e, session) => { angemeldetAls = session?.user.email ?? null; neuerSchnappschuss() })
  const s = holeSync()!
  if (angemeldetAls && (await s.gemerktenSchluesselLaden())) void s.jetzt()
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
  if (lokaleDatenLoeschen) await store.lokalLoeschen()
  neuerSchnappschuss()
}

export async function bestaetigungErneutSenden(email: string): Promise<string> {
  const sb = supabase()
  if (!sb) return 'Supabase ist noch nicht eingerichtet.'
  const { error } = await sb.auth.resend({ type: 'signup', email, options: { emailRedirectTo: location.origin + location.pathname } })
  return error ? fehlerText(error.message) : 'Bestätigungs-Mail ist unterwegs. Bitte auch im Spam-Ordner nachsehen, dann den Link anklicken und hier „Anmelden“.'
}
