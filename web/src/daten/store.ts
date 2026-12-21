import Dexie, { type Table } from 'dexie'
import { useSyncExternalStore } from 'react'
import { neueId, type Datensatz, type Neu } from './modell'
import { Abfragen } from './abfragen'

// Alles liegt im Speicher (ein Notenbuch ist klein) und wird in IndexedDB gesichert.
// Änderungen werden als „dirty“ markiert und vom Sync verschlüsselt hochgeladen.

interface Gespeichert {
  id: string
  typ: string
  dirty: 0 | 1
  daten: Datensatz
}

class DB extends Dexie {
  records!: Table<Gespeichert, string>
  meta!: Table<{ key: string; wert: unknown }, string>
  constructor(name: string) {
    super(name)
    this.version(1).stores({ records: 'id, typ, dirty', meta: 'key' })
  }
}

type Hoerer = () => void

export class Store {
  private db: DB
  private map = new Map<string, Datensatz>()
  private dirty = new Set<string>()
  private hoerer = new Set<Hoerer>()
  private version = 0
  private abfragen?: Abfragen
  geladen = false
  /** Wird nach lokalen Änderungen aufgerufen (Sync anstoßen). */
  onLokaleAenderung?: () => void

  constructor(dbName = 'notenbuch') {
    this.db = new DB(dbName)
  }

  async laden() {
    const alle = await this.db.records.toArray()
    for (const r of alle) {
      this.map.set(r.id, r.daten)
      if (r.dirty) this.dirty.add(r.id)
    }
    this.geladen = true
    this.benachrichtigen()
  }

  // ---- Lesen ----

  subscribe = (h: Hoerer) => {
    this.hoerer.add(h)
    return () => this.hoerer.delete(h)
  }

  getSnapshot = (): Abfragen => {
    if (!this.abfragen || this.abfragen.version !== this.version) {
      this.abfragen = new Abfragen([...this.map.values()].filter((d) => !d.geloescht), this.version)
    }
    return this.abfragen
  }

  get<T extends Datensatz>(id: string | undefined): T | undefined {
    if (!id) return undefined
    const d = this.map.get(id)
    return d && !d.geloescht ? (d as T) : undefined
  }

  private benachrichtigen() {
    this.version++
    for (const h of this.hoerer) h()
  }

  // ---- Schreiben ----

  anlegen<T extends Datensatz>(daten: Neu<T>): T {
    const d = { ...daten, id: daten.id ?? neueId(), geaendert: Date.now() } as T
    this.schreibe([d])
    return d
  }

  aendern<T extends Datensatz>(d: T, aenderung: Partial<T>): T {
    const neu = { ...d, ...aenderung, geaendert: Date.now() } as T
    this.schreibe([neu])
    return neu
  }

  /** Mehrere Datensätze in einem Rutsch (z. B. Import). */
  alleSchreiben(liste: Datensatz[]) {
    const jetzt = Date.now()
    this.schreibe(liste.map((d) => ({ ...d, geaendert: jetzt })))
  }

  /** Löscht einen Datensatz samt allem, was daran hängt (als „Grabstein“ für den Sync). */
  loeschen(id: string) {
    const q = this.getSnapshot()
    const ids = new Set<string>([id, ...q.abhaengige(id)])
    const jetzt = Date.now()
    const steine: Datensatz[] = []
    for (const i of ids) {
      const d = this.map.get(i)
      if (d) steine.push({ id: d.id, typ: d.typ, geaendert: jetzt, geloescht: true } as Datensatz)
    }
    this.schreibe(steine)
  }

  private schreibe(liste: Datensatz[]) {
    for (const d of liste) {
      this.map.set(d.id, d)
      this.dirty.add(d.id)
    }
    void this.db.records.bulkPut(liste.map((d) => ({ id: d.id, typ: d.typ, dirty: 1 as const, daten: d })))
    this.benachrichtigen()
    this.onLokaleAenderung?.()
  }

  // ---- Für den Sync ----

  /** Alles (auch Grabsteine) als ungesendet markieren – z. B. nach neuem Notenbuch-Passwort. */
  async allesAlsGeaendert() {
    const alle = [...this.map.values()]
    for (const d of alle) this.dirty.add(d.id)
    await this.db.records.bulkPut(alle.map((d) => ({ id: d.id, typ: d.typ, dirty: 1 as const, daten: d })))
  }

  geaenderte(): Datensatz[] {
    return [...this.dirty].map((id) => this.map.get(id)!).filter(Boolean)
  }

  /** Nach erfolgreichem Hochladen: nur zurücksetzen, wenn seitdem nicht erneut geändert. */
  async alsSynchronMarkieren(liste: Datensatz[]) {
    const fertig = liste.filter((d) => this.map.get(d.id)?.geaendert === d.geaendert)
    for (const d of fertig) this.dirty.delete(d.id)
    await this.db.records.bulkPut(fertig.map((d) => ({ id: d.id, typ: d.typ, dirty: 0 as const, daten: d })))
  }

  /** Daten vom Server übernehmen – neuere Änderung gewinnt. Gibt die Anzahl übernommener Sätze zurück. */
  async vonServer(liste: Datensatz[]): Promise<number> {
    const neu: Datensatz[] = []
    for (const r of liste) {
      const lokal = this.map.get(r.id)
      if (lokal && lokal.geaendert > r.geaendert) continue
      if (lokal && lokal.geaendert === r.geaendert && !!lokal.geloescht === !!r.geloescht) continue
      neu.push(r)
    }
    if (neu.length === 0) return 0
    for (const d of neu) {
      this.map.set(d.id, d)
      this.dirty.delete(d.id)
    }
    await this.db.records.bulkPut(neu.map((d) => ({ id: d.id, typ: d.typ, dirty: 0 as const, daten: d })))
    this.benachrichtigen()
    return neu.length
  }

  async meta<T>(key: string): Promise<T | undefined> {
    return (await this.db.meta.get(key))?.wert as T | undefined
  }

  async setzeMeta(key: string, wert: unknown) {
    await this.db.meta.put({ key, wert })
  }

  /** Alle (nicht gelöschten) Datensätze, z. B. für die Sicherung. */
  alle(): Datensatz[] {
    return [...this.map.values()].filter((d) => !d.geloescht)
  }

  anzahlUngesendet() {
    return this.dirty.size
  }

  /** Lokale Daten auf diesem Gerät komplett entfernen (z. B. beim Abmelden). */
  async lokalLoeschen() {
    this.map.clear()
    this.dirty.clear()
    await this.db.records.clear()
    await this.db.meta.clear()
    this.benachrichtigen()
  }
}

export const store = new Store()

export function useDaten(): Abfragen {
  return useSyncExternalStore(store.subscribe, store.getSnapshot)
}
