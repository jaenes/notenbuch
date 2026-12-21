// Bewertungsraster aus der HeLP-Methodenbox laden.
// Die Methodenbox veröffentlicht ihre Inhalte als Skript (js/daten.js). Das Skript läuft hier in einem
// abgeschotteten iframe (sandbox ohne allow-same-origin): Es kommt nicht an die Noten im Speicher dieser Seite
// und liefert nur die Daten als JSON zurück.

import { store } from './store'
import type { Rastervorlage } from './modell'
import { ausMethodenbox, type MbFach, type MbMethode, type RasterDef } from '../kern/raster'

export const METHODENBOX_URL = 'https://jaenes.github.io/help-methodenbox/'

const SANDBOX = `<!doctype html><script>
addEventListener('message', (e) => {
  try {
    new Function(e.data)();
    const m = (window.METHODEN || []).map((x) => ({ id: x.id, titel: x.titel, icon: x.icon, raster: x.raster || null }));
    parent.postMessage({ ok: true, json: JSON.stringify({ methoden: m, fach: window.FACH_STANDARD || [] }) }, '*');
  } catch (err) { parent.postMessage({ ok: false, fehler: String(err && err.message || err) }, '*'); }
});
<\/script>`

function imSandkastenAuswerten(code: string): Promise<{ methoden: MbMethode[]; fach: MbFach[] }> {
  return new Promise((ok, fehler) => {
    const f = document.createElement('iframe')
    f.setAttribute('sandbox', 'allow-scripts')
    f.style.display = 'none'
    f.srcdoc = SANDBOX
    const ende = () => { removeEventListener('message', an); f.remove(); clearTimeout(t) }
    const an = (e: MessageEvent) => {
      if (e.source !== f.contentWindow) return
      ende()
      if (e.data?.ok) { try { ok(JSON.parse(e.data.json)) } catch (x) { fehler(x) } } else fehler(new Error(e.data?.fehler ?? 'Unbekannter Fehler'))
    }
    const t = setTimeout(() => { ende(); fehler(new Error('Zeitüberschreitung')) }, 10000)
    addEventListener('message', an)
    f.onload = () => f.contentWindow?.postMessage(code, '*')
    document.body.appendChild(f)
  })
}

export async function methodenboxRasterHolen(): Promise<RasterDef[]> {
  const r = await fetch(`${METHODENBOX_URL}js/daten.js`, { cache: 'no-store' })
  if (!r.ok) throw new Error(`Methodenbox nicht erreichbar (${r.status})`)
  const { methoden, fach } = await imSandkastenAuswerten(await r.text())
  return methoden.map((m) => ausMethodenbox(m, fach)).filter((x): x is RasterDef => !!x)
}

/** Lädt alle Raster der Methodenbox und legt sie als Vorlagen an bzw. aktualisiert sie. Gibt [neu, aktualisiert] zurück. */
export async function methodenboxRasterUebernehmen(): Promise<[number, number]> {
  const liste = await methodenboxRasterHolen()
  const q = store.getSnapshot()
  const vorhanden = new Map(q.rastervorlagen().filter((v) => v.quelle === 'Methodenbox' && v.methodeId).map((v) => [v.methodeId!, v]))
  let neu = 0, aktualisiert = 0
  for (const r of liste) {
    const alt = vorhanden.get(r.methodeId!)
    if (!alt) { store.anlegen<Rastervorlage>({ typ: 'rastervorlage', ...r }); neu++ }
    else if (JSON.stringify({ ...alt, id: 0, geaendert: 0, typ: 0 }) !== JSON.stringify({ ...alt, ...r, id: 0, geaendert: 0, typ: 0 })) { store.aendern(alt, r); aktualisiert++ }
  }
  return [neu, aktualisiert]
}
