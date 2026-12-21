import type { Datensatz } from './modell'
import type { Store } from './store'
import { entschluesseln, neuesSalz, passwortStimmt, pruefwertErzeugen, schluesselAus, verschluesseln, type Chiffre } from './krypto'

/** Was der Server speichert – ohne Klartext. */
export interface ServerZeile {
  id: string
  geaendert: number
  geloescht: boolean
  iv: string
  daten: string
  server_zeit?: string
}

export interface Profil { salz: string; pruefwert: Chiffre }

/** Schnittstelle zum Server – Supabase oder (in Tests) ein Nachbau im Speicher. */
export interface Backend {
  holeProfil(): Promise<Profil | null>
  speichereProfil(p: Profil): Promise<void>
  /** Speichert Zeilen; ältere Stände überschreiben neuere nicht (regelt der Server). */
  hochladen(zeilen: ServerZeile[]): Promise<void>
  /** Zeilen mit server_zeit > seit, aufsteigend sortiert. */
  holen(seit: string | null, limit: number): Promise<ServerZeile[]>
  /** Alle eigenen Daten und das Profil auf dem Server löschen (für neues Notenbuch-Passwort). */
  allesLoeschen(): Promise<void>
}

export type SyncStatus =
  | { art: 'aus' }
  | { art: 'bereit'; zuletzt?: number; ungesendet: number }
  | { art: 'laeuft' }
  | { art: 'fehler'; text: string }

export class Sync {
  private key?: CryptoKey
  private laeuft = false
  private nochmal = false
  private timer?: ReturnType<typeof setTimeout>
  status: SyncStatus = { art: 'aus' }
  onStatus?: (s: SyncStatus) => void

  constructor(private store: Store, private backend: Backend) {}

  /** Erstes Gerät: Profil anlegen. Weitere Geräte: Passwort prüfen. */
  async entsperren(passwort: string): Promise<'neu' | 'ok' | 'falsch'> {
    const profil = await this.backend.holeProfil()
    if (!profil) {
      const salz = neuesSalz()
      const key = await schluesselAus(passwort, salz)
      await this.backend.speichereProfil({ salz, pruefwert: await pruefwertErzeugen(key) })
      this.key = key
      await this.store.setzeMeta('syncSchluessel', key)
      // Neues (leeres) Konto: alles, was auf diesem Gerät liegt, hochladen – auch früher schon gesendete Daten
      await this.store.setzeMeta('syncSeit', null)
      await this.store.allesAlsGeaendert()
      return 'neu'
    }
    const key = await schluesselAus(passwort, profil.salz)
    if (!(await passwortStimmt(key, profil.pruefwert))) return 'falsch'
    this.key = key
    await this.store.setzeMeta('syncSchluessel', key) // CryptoKey wird nicht exportierbar in IndexedDB gemerkt
    return 'ok'
  }

  /**
   * Neues Notenbuch-Passwort: erst alles vom Server holen, dann Server leeren,
   * neues Profil anlegen und alle Datensätze mit dem neuen Schlüssel hochladen.
   * Geht nur auf einem entsperrten Gerät (hat alle Daten im Klartext).
   */
  async neuVerschluesseln(passwort: string): Promise<void> {
    if (!this.key) throw new Error('Erst entsperren.')
    while (this.laeuft) await new Promise((r) => setTimeout(r, 100))
    this.laeuft = true
    this.setze({ art: 'laeuft' })
    try {
      await this.herunterladen()
      const salz = neuesSalz()
      const key = await schluesselAus(passwort, salz)
      const pruefwert = await pruefwertErzeugen(key)
      await this.backend.allesLoeschen()
      await this.backend.speichereProfil({ salz, pruefwert })
      this.key = key
      await this.store.setzeMeta('syncSchluessel', key)
      await this.store.setzeMeta('syncSeit', null)
      await this.store.allesAlsGeaendert()
      await this.hochladen()
      this.setze({ art: 'bereit', zuletzt: Date.now(), ungesendet: this.store.anzahlUngesendet() })
    } catch (e) {
      this.setze({ art: 'fehler', text: e instanceof Error ? e.message : String(e) })
      throw e
    } finally {
      this.laeuft = false
    }
  }

  /** Passt der gemerkte Schlüssel noch zum Profil auf dem Server? Sonst sperren (Passwort wurde woanders geändert). */
  async schluesselPruefen(): Promise<boolean> {
    if (!this.key) return false
    const profil = await this.backend.holeProfil()
    if (profil && (await passwortStimmt(this.key, profil.pruefwert))) return true
    await this.sperren()
    return false
  }

  /** Gibt es schon ein erstes Gerät (Profil auf dem Server)? */
  async hatProfil(): Promise<boolean> {
    return !!(await this.backend.holeProfil())
  }

  /** Schlüssel aus einem früheren Start wiederverwenden. */
  async gemerktenSchluesselLaden(): Promise<boolean> {
    const key = await this.store.meta<CryptoKey>('syncSchluessel')
    if (key) this.key = key
    return !!key
  }

  get entsperrt() {
    return !!this.key
  }

  private setze(s: SyncStatus) {
    this.status = s
    this.onStatus?.(s)
  }

  /** Nach Änderungen kurz warten und dann synchronisieren. */
  bald(ms = 1500) {
    if (!this.key) return
    clearTimeout(this.timer)
    this.timer = setTimeout(() => void this.jetzt(), ms)
  }

  async jetzt(): Promise<void> {
    if (!this.key) return
    if (this.laeuft) {
      this.nochmal = true
      return
    }
    this.laeuft = true
    this.setze({ art: 'laeuft' })
    try {
      await this.hochladen()
      await this.herunterladen()
      this.setze({ art: 'bereit', zuletzt: Date.now(), ungesendet: this.store.anzahlUngesendet() })
    } catch (e) {
      this.setze({ art: 'fehler', text: e instanceof Error ? e.message : String(e) })
    } finally {
      this.laeuft = false
      if (this.nochmal) {
        this.nochmal = false
        void this.jetzt()
      }
    }
  }

  private async hochladen() {
    const liste = this.store.geaenderte()
    for (let i = 0; i < liste.length; i += 200) {
      const teil = liste.slice(i, i + 200)
      const zeilen: ServerZeile[] = []
      for (const d of teil) {
        const c = await verschluesseln(this.key!, JSON.stringify(d))
        zeilen.push({ id: d.id, geaendert: d.geaendert, geloescht: !!d.geloescht, ...c })
      }
      await this.backend.hochladen(zeilen)
      await this.store.alsSynchronMarkieren(teil)
    }
  }

  private async herunterladen() {
    let seit = (await this.store.meta<string>('syncSeit')) ?? null
    // Beim ersten Abruf 30 s Überlappung: Zeilen, deren Transaktion etwas später fertig wurde, gehen so nicht verloren.
    let abfrageSeit = seit ? new Date(new Date(seit).getTime() - 30_000).toISOString() : null
    for (;;) {
      const zeilen = await this.backend.holen(abfrageSeit, 1000)
      if (zeilen.length === 0) break
      const daten: Datensatz[] = []
      for (const z of zeilen) {
        try {
          daten.push(JSON.parse(await entschluesseln(this.key!, z)) as Datensatz)
        } catch {
          // Zeile mit anderem Schlüssel – überspringen statt alles abzubrechen
        }
      }
      await this.store.vonServer(daten)
      seit = zeilen[zeilen.length - 1].server_zeit ?? seit
      abfrageSeit = seit
      await this.store.setzeMeta('syncSeit', seit)
      if (zeilen.length < 1000) break
    }
  }

  async sperren() {
    this.key = undefined
    await this.store.setzeMeta('syncSchluessel', null)
    await this.store.setzeMeta('syncSeit', null)
    this.setze({ art: 'aus' })
  }
}
