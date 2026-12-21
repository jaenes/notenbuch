import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { Backend, Profil, ServerZeile } from './sync'

// Zugangsdaten: entweder beim Bauen (VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY)
// oder in der App unter „Sync“ eingetragen (bleibt im Browser gespeichert).
// Der „anon key“ ist öffentlich – geschützt wird über Anmeldung + Row Level Security.

const LS_URL = 'notenbuch.supabaseUrl'
const LS_KEY = 'notenbuch.supabaseKey'

export function supabaseKonfig(): { url: string; key: string } | null {
  const url = localStorage.getItem(LS_URL) || import.meta.env.VITE_SUPABASE_URL
  const key = localStorage.getItem(LS_KEY) || import.meta.env.VITE_SUPABASE_ANON_KEY
  return url && key ? { url, key } : null
}

export function supabaseKonfigSpeichern(url: string, key: string) {
  localStorage.setItem(LS_URL, url.trim())
  localStorage.setItem(LS_KEY, key.trim())
}

let client: SupabaseClient | null = null
export function supabase(): SupabaseClient | null {
  const k = supabaseKonfig()
  if (!k) return null
  if (!client) client = createClient(k.url, k.key, { auth: { persistSession: true, autoRefreshToken: true } })
  return client
}

export class SupabaseBackend implements Backend {
  constructor(private sb: SupabaseClient) {}

  async holeProfil(): Promise<Profil | null> {
    const { data, error } = await this.sb.from('notenbuch_profil').select('salz, pruefwert').maybeSingle()
    if (error) throw new Error(error.message)
    return data ? { salz: data.salz, pruefwert: data.pruefwert } : null
  }

  async speichereProfil(p: Profil) {
    const { error } = await this.sb.from('notenbuch_profil').insert({ salz: p.salz, pruefwert: p.pruefwert })
    if (error) throw new Error(error.message)
  }

  async hochladen(zeilen: ServerZeile[]) {
    const { error } = await this.sb
      .from('notenbuch_daten')
      .upsert(zeilen.map(({ server_zeit: _, ...z }) => z), { onConflict: 'user_id,id' })
    if (error) throw new Error(error.message)
  }

  async allesLoeschen() {
    // RLS beschränkt auf eigene Zeilen; der Filter ist nur nötig, weil delete() einen verlangt
    const a = await this.sb.from('notenbuch_daten').delete().neq('id', '')
    if (a.error) throw new Error(a.error.message)
    const b = await this.sb.from('notenbuch_profil').delete().not('salz', 'is', null)
    if (b.error) throw new Error(b.error.message)
  }

  async holen(seit: string | null, limit: number): Promise<ServerZeile[]> {
    let q = this.sb.from('notenbuch_daten').select('id, geaendert, geloescht, iv, daten, server_zeit').order('server_zeit').limit(limit)
    if (seit) q = q.gt('server_zeit', seit)
    const { data, error } = await q
    if (error) throw new Error(error.message)
    return data as ServerZeile[]
  }
}
