import 'fake-indexeddb/auto'
import { describe, it, expect } from 'vitest'
import { Store } from '../src/daten/store'
import { Sync, type Backend, type Profil, type ServerZeile } from '../src/daten/sync'
import type { Schuljahr } from '../src/daten/modell'

/** Nachbau des Servers inkl. „neuere Änderung gewinnt“-Trigger. */
class FakeServer implements Backend {
  profil: Profil | null = null
  zeilen = new Map<string, ServerZeile>()
  private uhr = 0
  async holeProfil() { return this.profil }
  async speichereProfil(p: Profil) { this.profil = p }
  async hochladen(liste: ServerZeile[]) {
    for (const z of liste) {
      const alt = this.zeilen.get(z.id)
      if (alt && z.geaendert < alt.geaendert) continue
      this.uhr++
      this.zeilen.set(z.id, { ...z, server_zeit: new Date(Date.UTC(2030, 0, 1) + this.uhr * 60_000).toISOString() })
    }
  }
  async holen(seit: string | null, limit: number) {
    return [...this.zeilen.values()]
      .filter((z) => !seit || z.server_zeit! > seit)
      .sort((a, b) => a.server_zeit!.localeCompare(b.server_zeit!))
      .slice(0, limit)
  }
}

const neuesSchuljahr = (s: Store, name: string) =>
  s.anlegen<Schuljahr>({ typ: 'schuljahr', name, beginn: '2026-08-01' })

describe('Sync', () => {
  it('überträgt verschlüsselt zwischen zwei Geräten', async () => {
    const server = new FakeServer()
    const mac = new Store('mac'); await mac.laden()
    const ipad = new Store('ipad'); await ipad.laden()
    const syncMac = new Sync(mac, server)
    const syncIpad = new Sync(ipad, server)

    expect(await syncMac.entsperren('geheim-123')).toBe('neu')
    expect(await syncIpad.entsperren('falsch')).toBe('falsch')
    expect(await syncIpad.entsperren('geheim-123')).toBe('ok')

    const sj = neuesSchuljahr(mac, 'Geheimes Schuljahr')
    await syncMac.jetzt()
    // Server enthält keinen Klartext
    const roh = JSON.stringify([...server.zeilen.values()])
    expect(roh).not.toContain('Geheimes')

    await syncIpad.jetzt()
    expect(ipad.get<Schuljahr>(sj.id)?.name).toBe('Geheimes Schuljahr')
  })

  it('neuere Änderung gewinnt, Löschen wird übertragen', async () => {
    const server = new FakeServer()
    const a = new Store('a2'); await a.laden()
    const b = new Store('b2'); await b.laden()
    const sa = new Sync(a, server); const sb = new Sync(b, server)
    await sa.entsperren('pw'); await sb.entsperren('pw')

    const sj = neuesSchuljahr(a, 'v1')
    await sa.jetzt(); await sb.jetzt()

    // B ändert später als A – B muss gewinnen, auch wenn A danach hochlädt
    const alt = a.aendern(a.get<Schuljahr>(sj.id)!, { name: 'von A' })
    await new Promise((r) => setTimeout(r, 5))
    b.aendern(b.get<Schuljahr>(sj.id)!, { name: 'von B' })
    await sb.jetzt()
    await sa.jetzt()
    expect(alt.name).toBe('von A')
    expect(a.get<Schuljahr>(sj.id)?.name).toBe('von B')

    b.loeschen(sj.id)
    await sb.jetzt(); await sa.jetzt()
    expect(a.get(sj.id)).toBeUndefined()
  })

  it('merkt sich den Schlüssel für den nächsten Start', async () => {
    const server = new FakeServer()
    const s = new Store('c3'); await s.laden()
    await new Sync(s, server).entsperren('pw')
    const neu = new Sync(s, server)
    expect(await neu.gemerktenSchluesselLaden()).toBe(true)
  })
})
