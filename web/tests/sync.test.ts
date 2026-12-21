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
  async allesLoeschen() { this.zeilen.clear(); this.profil = null }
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

  it('neues Notenbuch-Passwort: alles neu verschlüsselt, alte Geräte werden gesperrt', async () => {
    const server = new FakeServer()
    const mac = new Store('mac-neu'); await mac.laden()
    const ipad = new Store('ipad-neu'); await ipad.laden()
    const syncMac = new Sync(mac, server); const syncIpad = new Sync(ipad, server)
    await syncMac.entsperren('altes-passwort'); await syncIpad.entsperren('altes-passwort')
    const sj = neuesSchuljahr(mac, 'Schuljahr A')
    const weg = neuesSchuljahr(mac, 'Gelöscht'); mac.loeschen(weg.id)
    await syncMac.jetzt()

    await syncMac.neuVerschluesseln('neues-passwort')
    expect(server.zeilen.size).toBe(2) // inkl. Grabstein

    // altes Gerät merkt, dass sein Schlüssel nicht mehr passt
    expect(await syncIpad.schluesselPruefen()).toBe(false)
    expect(syncIpad.entsperrt).toBe(false)
    expect(await syncIpad.entsperren('altes-passwort')).toBe('falsch')

    // neues Gerät mit neuem Passwort bekommt alles
    const neu = new Store('ipad-neu-2'); await neu.laden()
    const syncNeu = new Sync(neu, server)
    expect(await syncNeu.entsperren('neues-passwort')).toBe('ok')
    await syncNeu.jetzt()
    expect(neu.get<Schuljahr>(sj.id)?.name).toBe('Schuljahr A')
    expect(neu.get(weg.id)).toBeUndefined()
    expect(await syncMac.schluesselPruefen()).toBe(true)
  })

  it('neues Konto nach Neuanfang: schon gesendete Daten werden wieder hochgeladen', async () => {
    const alt = new FakeServer()
    const mac = new Store('mac-neuanfang'); await mac.laden()
    const s1 = new Sync(mac, alt)
    await s1.entsperren('altes-passwort-1')
    const sj = neuesSchuljahr(mac, 'Bleibt erhalten')
    await s1.jetzt()
    expect(mac.anzahlUngesendet()).toBe(0)
    await s1.sperren()

    const neuerServer = new FakeServer()
    const s2 = new Sync(mac, neuerServer)
    expect(await s2.entsperren('neues-passwort-1')).toBe('neu')
    await s2.jetzt()
    const ipad = new Store('ipad-neuanfang'); await ipad.laden()
    const s3 = new Sync(ipad, neuerServer)
    expect(await s3.entsperren('neues-passwort-1')).toBe('ok')
    await s3.jetzt()
    expect(ipad.get<Schuljahr>(sj.id)?.name).toBe('Bleibt erhalten')
  })
})
