// PDF zeichnen (jsPDF). Wird erst beim Export geladen. Alles entsteht auf dem Gerät, nichts wird hochgeladen.

import { jsPDF } from 'jspdf'
import autoTable, { type CellHookData } from 'jspdf-autotable'
import normalUrl from '../schrift/inter-400.ttf?url'
import fettUrl from '../schrift/inter-600.ttf?url'
import type { DruckNote, Klassenliste, Notenblatt, Peerzettel, Rasterblatt } from '../daten/notenblatt'
import { guete, type Notenskala } from '../kern/notenformat'
import { STUFEN_FARBE, STUFEN_TEXT } from '../kern/raster'

type RGB = [number, number, number]
const TEXT: RGB = [28, 26, 34], GRAU: RGB = [105, 102, 118], LINIE: RGB = [220, 217, 227], HELL: RGB = [245, 244, 248]
const RAND = 40

const hex = (h: string): RGB => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as RGB
function notenFarbe(wert: number | undefined, skala: Notenskala): RGB {
  if (wert == null) return GRAU
  const g = guete(wert, skala)
  return g >= 0.7 ? [34, 120, 60] : g >= 0.5 ? [30, 100, 130] : g >= 0.3 ? [165, 85, 10] : [185, 30, 40]
}

const schriften = new Map<string, string>()
async function schriftLaden(url: string): Promise<string> {
  const da = schriften.get(url)
  if (da) return da
  const r = await fetch(url)
  if (!r.ok) throw new Error('Schrift nicht geladen')
  const b = new Uint8Array(await r.arrayBuffer())
  let s = ''
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000))
  const fertig = btoa(s)
  schriften.set(url, fertig)
  return fertig
}

async function neuesPdf(quer: boolean, titel: string): Promise<jsPDF> {
  const [normal, fett] = await Promise.all([schriftLaden(normalUrl), schriftLaden(fettUrl)])
  const doc = new jsPDF({ unit: 'pt', format: 'a4', orientation: quer ? 'landscape' : 'portrait', compress: true })
  doc.addFileToVFS('inter-400.ttf', normal); doc.addFont('inter-400.ttf', 'Inter', 'normal')
  doc.addFileToVFS('inter-600.ttf', fett); doc.addFont('inter-600.ttf', 'Inter', 'bold')
  doc.setProperties({ title: titel, creator: 'Notenbuch' })
  return doc
}

function text(doc: jsPDF, t: string, x: number, y: number, gr: number, o: { fett?: boolean; farbe?: RGB; rechts?: boolean; breite?: number } = {}) {
  doc.setFont('Inter', o.fett ? 'bold' : 'normal'); doc.setFontSize(gr); doc.setTextColor(...(o.farbe ?? TEXT))
  const zeilen: string[] = o.breite ? doc.splitTextToSize(t, o.breite) : [t]
  doc.text(zeilen, x, y, { align: o.rechts ? 'right' : 'left' })
  return zeilen.length
}

/** Fußzeile auf den Seiten von … bis, mit Seitenzahl innerhalb dieses Abschnitts */
function fuss(doc: jsPDF, von: number, bis: number, links: string) {
  const b = doc.internal.pageSize.getWidth(), h = doc.internal.pageSize.getHeight()
  for (let p = von; p <= bis; p++) {
    doc.setPage(p)
    text(doc, links, RAND, h - 22, 8, { farbe: GRAU })
    text(doc, `Seite ${p - von + 1} von ${bis - von + 1}`, b - RAND, h - 22, 8, { farbe: GRAU, rechts: true })
  }
}

const tabelleEnde = (doc: jsPDF) => (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY

export async function notenblaetterPdf(blaetter: Notenblatt[], skala: Notenskala, farbe: string): Promise<Blob> {
  const doc = await neuesPdf(false, blaetter.length === 1 ? `Notenblatt ${blaetter[0].name}` : 'Notenblätter')
  const breite = doc.internal.pageSize.getWidth(), hoehe = doc.internal.pageSize.getHeight()
  const innen = breite - 2 * RAND
  const akzent = hex(farbe)
  blaetter.forEach((b, i) => {
    if (i) doc.addPage()
    const start = doc.getNumberOfPages()
    doc.setFillColor(...akzent); doc.rect(0, 0, breite, 6, 'F')
    const zn = text(doc, b.name, RAND, 56, 20, { fett: true, breite: innen - 130 })
    text(doc, `Stand ${b.stand}`, breite - RAND, 50, 9, { farbe: GRAU, rechts: true })
    if (b.zwischenstand) text(doc, 'Zwischenstand', breite - RAND, 63, 9, { fett: true, farbe: GRAU, rechts: true })
    let y = 56 + (zn - 1) * 23 + 18
    y += (text(doc, b.untertitel, RAND, y, 10.5, { farbe: GRAU, breite: innen - 130 }) - 1) * 13 + 20

    if (b.noten.length) {
      const kb = (innen - (b.noten.length - 1) * 10) / b.noten.length
      b.noten.forEach((n, j) => {
        const x = RAND + j * (kb + 10)
        doc.setFillColor(...HELL); doc.roundedRect(x, y, kb, 50, 6, 6, 'F')
        text(doc, n.titel, x + 12, y + 29, 10, { farbe: GRAU })
        text(doc, n.note.text, x + kb - 12, y + 33, 20, { fett: true, farbe: notenFarbe(n.note.wert, skala), rechts: true })
      })
      y += 50 + 26
    } else y += 6

    if (!b.kategorien.length) text(doc, 'Noch keine Noten eingetragen.', RAND, y + 6, 10.5, { farbe: GRAU })
    for (const k of b.kategorien) {
      if (y > hoehe - 150) { doc.addPage(); y = 50 }
      text(doc, k.name, RAND, y, 12, { fett: true })
      text(doc, k.anteil, breite - RAND, y, 9, { farbe: GRAU, rechts: true })
      autoTable(doc, {
        startY: y + 8, margin: { left: RAND, right: RAND, top: 44, bottom: 44 }, theme: 'plain', rowPageBreak: 'avoid',
        styles: { font: 'Inter', fontSize: 9.5, textColor: TEXT, cellPadding: { top: 5, bottom: 5, left: 6, right: 6 }, lineColor: LINIE, lineWidth: { bottom: 0.5 }, valign: 'top' },
        headStyles: { fontStyle: 'normal', fontSize: 8, textColor: GRAU, fillColor: HELL },
        columnStyles: { 0: { cellWidth: 70 }, 2: { cellWidth: 92, halign: 'right' }, 3: { cellWidth: 48, halign: 'right', fontStyle: 'bold' } },
        head: [['Datum', 'Leistung', { content: 'Ergebnis', styles: { halign: 'right' } }, { content: 'Note', styles: { halign: 'right' } }]],
        body: [
          ...k.zeilen.flatMap((z) => {
            const unten = z.details.length ? 0 : 0.5
            const st = { lineWidth: { bottom: unten }, cellPadding: { top: 5, bottom: z.details.length ? 1 : 5, left: 6, right: 6 } }
            const haupt = [
              { content: z.datum, styles: { ...st, textColor: GRAU } }, { content: z.titel + (z.gewicht ? ` (${z.gewicht})` : ''), styles: st },
              { content: z.ergebnis, styles: st }, { content: z.note.text, styles: { ...st, textColor: notenFarbe(z.note.wert, skala) } },
            ]
            return z.details.length ? [haupt, [{ content: '', styles: { fontSize: 6, cellPadding: 0 } }, { content: z.details.join('\n'), colSpan: 3, styles: { fontSize: 8.5, fontStyle: 'normal' as const, halign: 'left' as const, textColor: GRAU, cellPadding: { top: 0, bottom: 6, left: 6, right: 6 } } }]] : [haupt]
          }),
          ['', { content: `Schnitt ${k.name}`, styles: { fontStyle: 'bold' } }, '', { content: k.schnitt.text, styles: { textColor: notenFarbe(k.schnitt.wert, skala) } }],
        ],
      })
      y = tabelleEnde(doc) + 28
    }
    fuss(doc, start, doc.getNumberOfPages(), `${b.name} · ${b.untertitel}`)
  })
  return doc.output('blob')
}

export async function klassenlistePdf(k: Klassenliste, skala: Notenskala, farbe: string): Promise<Blob> {
  const doc = await neuesPdf(true, k.titel)
  const breite = doc.internal.pageSize.getWidth()
  const innen = breite - 2 * RAND
  const nameB = 150, kopfH = 112
  // Passt nicht alles nebeneinander, geht es auf weiteren Seiten mit wiederholtem Namen weiter
  const proSeite = Math.floor((innen - nameB) / 32)
  const spalteB = Math.min(48, Math.max(32, (innen - nameB) / Math.min(k.spalten.length, proSeite)))
  // Bis etwa 30 Schüler sollen auf eine Seite passen: Zeilen bei Bedarf enger setzen
  const frei = (doc.internal.pageSize.getHeight() - 72 - 44 - kopfH - 24) / (k.zeilen.length + 1)
  const schriftG = frei < 15 ? 8 : 8.5
  const luft = Math.min(3.4, Math.max(1.1, (frei - schriftG * 1.15) / 2 - 0.1))
  const farbeZelle = (n: DruckNote) => notenFarbe(n.wert, skala)
  const seitenKopf = () => {
    doc.setFillColor(...hex(farbe)); doc.rect(0, 0, breite, 6, 'F')
    text(doc, k.titel, RAND, 42, 16, { fett: true })
    text(doc, k.untertitel, RAND, 57, 9.5, { farbe: GRAU })
    text(doc, `Stand ${k.stand}${k.zwischenstand ? ' · Zwischenstand' : ''}`, breite - RAND, 42, 9, { farbe: GRAU, rechts: true })
  }
  const stueck: number[][] = []
  for (let i = 0; i < k.spalten.length; i += proSeite) stueck.push(k.spalten.slice(i, i + proSeite).map((_, j) => i + j))
  stueck.forEach((idx, teil) => {
    if (teil) doc.addPage()
    autoTable(doc, {
      startY: 72, margin: { left: RAND, right: RAND, top: 72, bottom: 40 }, theme: 'plain', tableWidth: nameB + idx.length * spalteB,
      styles: { font: 'Inter', fontSize: schriftG, textColor: TEXT, cellPadding: { top: luft, bottom: luft, left: 1, right: 1 }, lineColor: LINIE, lineWidth: { bottom: 0.4 }, halign: 'center', valign: 'middle', overflow: 'ellipsize' },
      headStyles: { minCellHeight: kopfH, fontStyle: 'normal' },
      alternateRowStyles: { fillColor: [250, 249, 252] },
      columnStyles: Object.fromEntries([[0, { cellWidth: nameB, halign: 'left' as const }], ...idx.map((s, j) => [j + 1, { cellWidth: spalteB, fontStyle: k.spalten[s].fett ? 'bold' as const : 'normal' as const }])]),
      head: [['', ...idx.map(() => '')]],
      body: k.zeilen.map((z) => [z.name, ...idx.map((s) => ({ content: z.noten[s].text, styles: { textColor: farbeZelle(z.noten[s]) } }))]),
      foot: [[{ content: 'Klassenschnitt', styles: { halign: 'left' } }, ...idx.map((s) => ({ content: k.schnitt[s].text, styles: { textColor: farbeZelle(k.schnitt[s]) } }))]],
      footStyles: { fontStyle: 'bold', fillColor: HELL }, showFoot: 'lastPage',
      willDrawPage: seitenKopf,
      didDrawCell: (d: CellHookData) => {
        if (d.section !== 'head') return
        const { x, y, width: w, height: h } = d.cell
        if (d.column.index === 0) { text(doc, `${k.zeilen.length} Schüler`, x + 3, y + h - 7, 8.5, { farbe: GRAU }); return }
        const s = k.spalten[idx[d.column.index - 1]]
        if (s.fett) { doc.setFillColor(...HELL); doc.rect(x, y, w, h - 0.4, 'F') }
        // Titel senkrecht, höchstens zwei Zeilen
        doc.setFont('Inter', s.fett ? 'bold' : 'normal'); doc.setFontSize(8)
        const alle: string[] = doc.splitTextToSize(s.titel, h - 14)
        const zeilen = alle.slice(0, 2)
        if (alle.length > 2) zeilen[1] = zeilen[1].replace(/.{0,2}$/, '…')
        const n = zeilen.length + (s.unter ? 1 : 0)
        const x0 = x + w / 2 - ((n - 1) * 9.5) / 2 + 3
        doc.setTextColor(...TEXT)
        zeilen.forEach((z, i) => doc.text(z, x0 + i * 9.5, y + h - 6, { angle: 90 }))
        if (s.unter) { doc.setFont('Inter', 'normal'); doc.setFontSize(7); doc.setTextColor(...GRAU); doc.text(s.unter, x0 + zeilen.length * 9.5, y + h - 6, { angle: 90 }) }
      },
    })
  })
  if (k.spiegel) {
    let y = tabelleEnde(doc) + 16
    if (y > doc.internal.pageSize.getHeight() - 34) { doc.addPage(); seitenKopf(); y = 84 }
    text(doc, k.spiegel, RAND, y, 9, { fett: true })
  }
  fuss(doc, 1, doc.getNumberOfPages(), `${k.titel} · ${skala === 'note1bis6' ? 'NF6' : 'NF00'} = nicht abgegeben oder unentschuldigt · NF = nicht feststellbar, zählt nicht · entsch. = entschuldigt, Nachtermin offen`)
  return doc.output('blob')
}

/** Ein ausgefülltes Raster ab der aktuellen Seite zeichnen */
function rasterZeichnen(doc: jsPDF, b: Rasterblatt, skala: Notenskala, farbe: string, gr: number) {
  const breite = doc.internal.pageSize.getWidth(), hoehe = doc.internal.pageSize.getHeight()
  const innen = breite - 2 * RAND
  const start = doc.getNumberOfPages()
  doc.setFillColor(...hex(farbe)); doc.rect(0, 0, breite, 6, 'F')
  const platz = innen - (b.note ? 150 : 0)
  let y = 40
  y += (text(doc, b.name, RAND, y, 17, { fett: true, breite: platz }) - 1) * 20 + 17
  y += (text(doc, b.leistung, RAND, y, 11.5, { fett: true, breite: platz }) - 1) * 14 + 13
  y += (text(doc, b.untertitel + (b.raster && b.raster !== b.leistung ? ` · Raster: ${b.raster}` : ''), RAND, y, 9, { farbe: GRAU, breite: platz }) - 1) * 11
  if (b.note) {
    doc.setFillColor(...HELL); doc.roundedRect(breite - RAND - 130, 22, 130, 46, 6, 6, 'F')
    text(doc, skala === 'punkte15' ? 'Punkte' : 'Note', breite - RAND - 118, 49, 10, { farbe: GRAU })
    text(doc, b.note.text, breite - RAND - 12, 53, 20, { fett: true, farbe: notenFarbe(b.note.wert, skala), rechts: true })
  }
  y = Math.max(y, 68) + 12

  // Fußnoten mit den Quellen: Platz dafür auf jeder Seite freihalten
  doc.setFont('Inter', 'normal'); doc.setFontSize(6.5)
  const noten: string[] = b.quellen.flatMap((q) => doc.splitTextToSize(q, innen) as string[])
  const unten = noten.length ? noten.length * 8 + 8 : 0

  const kritB = 122, stufeB = (innen - kritB) / 6
  type RB = Rasterblatt['bereiche'][number]
  const zeilen = b.bereiche.flatMap((x): { bereich?: RB; k?: RB['kriterien'][number] }[] => [{ bereich: x }, ...x.kriterien.map((k) => ({ k }))])
  const gewaehlt = (d: CellHookData) => {
    const z = d.section === 'body' ? zeilen[d.row.index] : undefined
    return z?.k && d.column.index > 0 && z.k.gewaehlt === d.column.index - 1
  }
  autoTable(doc, {
    startY: y, margin: { left: RAND, right: RAND, top: 34, bottom: 40 + unten }, theme: 'plain', rowPageBreak: 'avoid', tableWidth: innen,
    styles: { font: 'Inter', fontSize: gr, textColor: GRAU, cellPadding: { top: gr * 0.5, bottom: gr * 0.5, left: 5, right: 5 }, lineColor: LINIE, lineWidth: 0.5, valign: 'top' },
    columnStyles: { 0: { cellWidth: kritB, textColor: TEXT }, ...Object.fromEntries(b.stufen.map((_, j) => [j + 1, { cellWidth: stufeB }])) },
    head: [[{ content: 'Kriterium', styles: { textColor: TEXT } }, ...b.stufen.map((st, j) => ({ content: `${st.name}\n${st.wert}`, styles: { fillColor: hex(STUFEN_FARBE[j]), textColor: hex(STUFEN_TEXT[j]) } }))]],
    body: zeilen.map((z) => (z.bereich
      ? [{ content: `${z.bereich.name} (${z.bereich.anteil})`, colSpan: 7, styles: { fillColor: HELL, textColor: TEXT, fontStyle: 'bold' as const } }]
      : [`${z.k!.titel}\n${z.k!.anteil}`, ...z.k!.stufen.map((t, j) => {
        const an = z.k!.gewaehlt === j
        return { content: (t || b.stufen[j].name) + (an && z.k!.punkte ? `\n${z.k!.punkte}` : ''), styles: an ? { fillColor: hex(STUFEN_FARBE[j]), textColor: hex(STUFEN_TEXT[j]), fontStyle: 'bold' as const } : {} }
      })])),
    // Rahmen um die gewählte Stufe, damit sie auch im Schwarz-Weiß-Druck auffällt
    didDrawCell: (d) => {
      if (!gewaehlt(d)) return
      doc.setDrawColor(...hex(STUFEN_TEXT[d.column.index - 1])); doc.setLineWidth(1.4)
      doc.rect(d.cell.x + 0.9, d.cell.y + 0.9, d.cell.width - 1.8, d.cell.height - 1.8, 'S')
    },
  })
  y = tabelleEnde(doc) + 16
  const absatz = (t: string, titel?: string) => {
    doc.setFont('Inter', 'normal'); doc.setFontSize(9)
    const z: string[] = doc.splitTextToSize(t, innen)
    if (y + (titel ? 13 : 0) + Math.min(z.length, 3) * 11.5 > hoehe - 36 - unten) { doc.addPage(); y = 44 }
    if (titel) { text(doc, titel, RAND, y, 9.5, { fett: true }); y += 13 }
    for (const s of z) { if (y > hoehe - 36 - unten) { doc.addPage(); y = 44 } text(doc, s, RAND, y, 9, titel ? {} : { farbe: GRAU }); y += 11.5 }
    y += 6
  }
  if (b.kommentar) absatz(b.kommentar, 'Kommentar')
  for (const h of b.hinweise) absatz(h)
  const ende = doc.getNumberOfPages()
  for (let p = start; noten.length && p <= ende; p++) {
    doc.setPage(p)
    const oben = hoehe - 34 - noten.length * 8
    doc.setDrawColor(...LINIE); doc.setLineWidth(0.5); doc.line(RAND, oben - 8, RAND + 120, oben - 8)
    noten.forEach((z, i) => text(doc, z, RAND, oben + i * 8, 6.5, { farbe: GRAU }))
  }
  fuss(doc, start, ende, `${b.name} · ${b.leistung} · ${b.untertitel}`)
  return doc.getNumberOfPages() - start + 1
}

/** Schrift so groß wie möglich, aber wenn es geht auf einer oder zwei Seiten; sonst gut lesbar auf mehreren */
const GROESSEN = [9, 8.5, 8, 7.5, 7]

/** Ein PDF mit allen Blättern (einzeln = false) oder eines je Schüler */
export async function rasterPdf(blaetter: Rasterblatt[], skala: Notenskala, farbe: string, einzeln: boolean): Promise<Blob[]> {
  const probe = await neuesPdf(true, '')
  const groesse = (b: Rasterblatt) => {
    const seiten = GROESSEN.map((g) => { probe.addPage(); return rasterZeichnen(probe, b, skala, farbe, g) })
    // Eine Seite, sonst zwei (Kursarbeit mit Inhaltsraster), sonst gut lesbar
    for (const n of [1, 2]) { const i = seiten.findIndex((x) => x <= n); if (i >= 0) return GROESSEN[i] }
    return 8.5
  }
  const fertig: Blob[] = []
  const gruppen = einzeln ? blaetter.map((b) => [b]) : [blaetter]
  for (const g of gruppen) {
    const doc = await neuesPdf(true, g.length === 1 ? `${g[0].leistung} ${g[0].name}` : g[0].leistung)
    g.forEach((b, i) => { if (i) doc.addPage(); rasterZeichnen(doc, b, skala, farbe, groesse(b)) })
    fertig.push(doc.output('blob'))
  }
  return fertig
}

/** Zettel zum Ausfüllen in der Gruppe, je Team eine Seite */
export async function peerZettelPdf(zettel: Peerzettel[], farbe: string): Promise<Blob> {
  const doc = await neuesPdf(false, `Peer-Bewertung ${zettel[0].titel}`)
  const breite = doc.internal.pageSize.getWidth(), innen = breite - 2 * RAND
  zettel.forEach((z, i) => {
    if (i) doc.addPage()
    doc.setFillColor(...hex(farbe)); doc.rect(0, 0, breite, 6, 'F')
    let y = 54
    text(doc, 'Peer-Bewertung', RAND, y, 20, { fett: true })
    y += 20
    y += (text(doc, z.titel, RAND, y, 12, { fett: true, breite: innen }) - 1) * 15 + 15
    text(doc, z.untertitel, RAND, y, 9.5, { farbe: GRAU, breite: innen })
    y += 26
    text(doc, z.team ? `Gruppe: ${z.team}` : 'Gruppe: ____________________________', RAND, y, 11, { fett: true })
    y += 22
    z.anleitung.forEach((t, n) => {
      text(doc, `${n + 1}.`, RAND, y, 10)
      y += text(doc, t, RAND + 16, y, 10, { breite: innen - 16 }) * 13.5 + 3
    })
    const leer = !z.namen.length
    const zeilen = leer ? ['', '', '', '', ''] : z.namen
    const hoehe = Math.max(34, Math.min(62, (doc.internal.pageSize.getHeight() - y - 130) / (zeilen.length + 1)))
    autoTable(doc, {
      startY: y + 6, margin: { left: RAND, right: RAND, top: 40, bottom: 40 }, theme: 'grid', rowPageBreak: 'avoid',
      styles: { font: 'Inter', fontSize: 10, textColor: TEXT, cellPadding: 6, lineColor: [150, 147, 160], lineWidth: 0.6, valign: 'middle' },
      headStyles: { fillColor: HELL, textColor: TEXT, fontStyle: 'bold', fontSize: 9.5 },
      columnStyles: { 0: { cellWidth: 125 }, 2: { cellWidth: 58 }, 3: { cellWidth: 120 } },
      head: [['Name', 'Mein Beitrag', 'Punkte', 'Unterschrift']],
      body: [...zeilen.map((n) => [{ content: n, styles: { minCellHeight: hoehe } }, '', '', '']),
        [{ content: z.gesamt ? `Summe (höchstens ${z.gesamt} Punkte)` : 'Summe (höchstens ______ Punkte)', colSpan: 2, styles: { halign: 'right' as const, fontStyle: 'bold' as const, minCellHeight: 30 } }, '', '']],
    })
    text(doc, 'Datum: ____________________', RAND, tabelleEnde(doc) + 34, 10)
  })
  return doc.output('blob')
}

/** Mehrere PDFs in eine ZIP-Datei packen */
export async function alsZip(dateien: File[]): Promise<Blob> {
  const { zipSync } = await import('fflate')
  const inhalt: Record<string, Uint8Array> = {}
  for (const f of dateien) {
    let n = f.name
    for (let i = 2; inhalt[n]; i++) n = f.name.replace(/\.pdf$/, ` (${i}).pdf`)
    inhalt[n] = new Uint8Array(await f.arrayBuffer())
  }
  return new Blob([zipSync(inhalt, { level: 0 })], { type: 'application/zip' })
}
