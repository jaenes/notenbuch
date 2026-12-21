// Notenspiegel als PNG zeichnen und in die Zwischenablage kopieren (Fallback: herunterladen).
import { dezimal, type Rechenregeln } from '../kern/notenformat'
import { notenspiegel } from '../kern/notenspiegel'

const FARBEN_1BIS6 = ['#2f9e44', '#74b816', '#f2c200', '#f08c00', '#e8590c', '#c92a2a']
const farbeFuer = (label: string, quer: boolean) => {
  const n = Number(label)
  if (quer) return FARBEN_1BIS6[n - 1]
  return FARBEN_1BIS6[n <= 0 ? 5 : 6 - Math.ceil(n / 3) - 1]
}

export function spiegelBild(titel: string, untertitel: string | undefined, werte: number[], regeln: Rechenregeln): HTMLCanvasElement {
  const sp = notenspiegel(werte, regeln.skala)
  const quer = regeln.skala === 'note1bis6'
  const spalten = sp.stufen.length
  const zellB = quer ? 86 : 44
  const kopfB = 92
  const rand = 28
  const breite = rand * 2 + kopfB + spalten * zellB
  const balkenH = 120
  const hoehe = 64 + (untertitel ? 22 : 0) + balkenH + 3 * 36 + 96
  const skala = 2
  const c = document.createElement('canvas')
  c.width = breite * skala; c.height = hoehe * skala
  const g = c.getContext('2d')!
  g.scale(skala, skala)
  const schrift = (gr: number, fett = false) => `${fett ? '600 ' : ''}${gr}px Inter, -apple-system, "Segoe UI", Helvetica, Arial, sans-serif`
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, breite, hoehe)

  let y = rand + 8
  g.fillStyle = '#1c1a22'; g.font = schrift(20, true); g.textBaseline = 'alphabetic'
  g.fillText(titel, rand, y + 10)
  y += 22
  if (untertitel) { g.fillStyle = '#6b6878'; g.font = schrift(13); g.fillText(untertitel, rand, y + 8); y += 22 }
  y += 14

  // Balken
  const x0 = rand + kopfB
  const max = Math.max(1, ...sp.stufen.map((s) => s.anzahl))
  sp.stufen.forEach((s, i) => {
    const h = (s.anzahl / max) * (balkenH - 20)
    const bx = x0 + i * zellB + zellB * 0.2
    g.fillStyle = farbeFuer(s.label, quer)
    g.globalAlpha = s.anzahl ? 0.9 : 0.15
    g.fillRect(bx, y + balkenH - h - 2, zellB * 0.6, Math.max(h, 2))
    g.globalAlpha = 1
  })
  y += balkenH

  // Tabelle
  const zeilen: [string, (i: number) => string, boolean][] = [
    [quer ? 'Note' : 'Punkte', (i) => sp.stufen[i].label, true],
    ['Anzahl', (i) => String(sp.stufen[i].anzahl), true],
    ['Anteil', (i) => (sp.anzahl ? `${Math.round(sp.stufen[i].anteil)} %` : '–'), false],
  ]
  g.strokeStyle = '#dcd9e3'; g.lineWidth = 1
  zeilen.forEach(([kopf, wert, fett], r) => {
    const zy = y + r * 36
    if (r === 0) { g.fillStyle = '#f3f2f7'; g.fillRect(rand, zy, kopfB + spalten * zellB, 36) }
    g.fillStyle = '#1c1a22'; g.font = schrift(13, true); g.textAlign = 'left'
    g.fillText(kopf, rand + 10, zy + 23)
    for (let i = 0; i < spalten; i++) {
      const zx = x0 + i * zellB
      const t = wert(i)
      g.textAlign = 'center'
      g.font = schrift(r === 1 ? 17 : 13, fett)
      g.fillStyle = r === 0 && sp.stufen[i].schwach ? '#c92a2a' : r === 1 && sp.stufen[i].anzahl === 0 ? '#b5b2bf' : r === 2 ? '#6b6878' : '#1c1a22'
      g.fillText(t, zx + zellB / 2, zy + 24)
    }
    g.textAlign = 'left'
    g.strokeRect(rand + 0.5, zy + 0.5, kopfB + spalten * zellB - 1, 36)
    for (let i = 0; i < spalten; i++) { g.beginPath(); g.moveTo(x0 + i * zellB + 0.5, zy); g.lineTo(x0 + i * zellB + 0.5, zy + 36); g.stroke() }
  })
  y += 3 * 36 + 30

  // Kennzahlen
  const teile = [
    `Durchschnitt: ${sp.schnitt != null ? dezimal(sp.schnitt) : '–'}`,
    ...(sp.schnittGanz != null ? [`aus ganzen Noten: ${dezimal(sp.schnittGanz)}`] : []),
    `${quer ? 'Mangelhaft/ungenügend' : 'Unter 5 Punkten'}: ${sp.schwach}${sp.anzahl ? ` (${Math.round(sp.schwachAnteil)} %)` : ''}`,
    `${sp.anzahl} ${sp.anzahl === 1 ? 'Note' : 'Noten'}`,
  ]
  g.font = schrift(14, true); g.fillStyle = '#1c1a22'
  g.fillText(teile[0], rand, y)
  g.font = schrift(13); g.fillStyle = '#4a4756'
  g.fillText(teile.slice(1).join('   ·   '), rand, y + 24)
  return c
}

const alsBlob = (c: HTMLCanvasElement) => new Promise<Blob>((ok, fehler) => c.toBlob((b) => (b ? ok(b) : fehler(new Error('Bild konnte nicht erzeugt werden'))), 'image/png'))

/** Kopiert das Bild; gibt 'kopiert' oder 'geladen' (Fallback Download) zurück. Muss direkt im Klick aufgerufen werden (Safari). */
export async function bildKopieren(c: HTMLCanvasElement, dateiname: string): Promise<'kopiert' | 'geladen'> {
  try {
    if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
      // Safari verlangt das Promise direkt im ClipboardItem, sonst gilt der Klick als „verbraucht“
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': alsBlob(c) })])
      return 'kopiert'
    }
  } catch { /* weiter zum Download */ }
  const url = URL.createObjectURL(await alsBlob(c))
  const a = document.createElement('a')
  a.href = url; a.download = `${dateiname.replace(/[^\p{L}\p{N} _.-]+/gu, '').trim() || 'Notenspiegel'}.png`
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
  return 'geladen'
}
