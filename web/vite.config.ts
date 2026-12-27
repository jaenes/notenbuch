/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { execSync } from 'node:child_process'

/**
 * „Was ist neu?“ – beim Bauen aus den Commit-Nachrichten erzeugt (wie bei HeLP Desk).
 * Erste Zeile = Neuerung, Zeilen „- …“ darunter = Einzelheiten. Commits mit „intern:“ erscheinen nicht.
 */
export interface Neuigkeit { id: string; datum: string; text: string; punkte: string[] }
function neuigkeitenLesen(): Neuigkeit[] {
  try {
    const roh = execSync('git log -n 80 --date=short --format=%h%x1f%ad%x1f%B%x1e -- src index.html public', { encoding: 'utf8' })
    return roh.split('\x1e').map((b) => b.trim()).filter(Boolean).map((b) => {
      const [id, datum, nachricht] = b.split('\x1f')
      const zeilen = nachricht.split('\n').map((z) => z.trim())
      const punkte = zeilen.filter((z) => z.startsWith('- ')).map((z) => z.slice(2))
      return { id, datum, text: zeilen[0], punkte }
    }).filter((n) => n.text && !/^intern:/i.test(n.text) && !/^co-authored/i.test(n.text)).slice(0, 60)
  } catch { return [] }
}
const NEUIGKEITEN = neuigkeitenLesen()
const VERSION = NEUIGKEITEN[0]?.id ?? 'lokal'

// BASE: bei GitHub Pages der Repository-Name, z. B. /notenbuch/
export default defineConfig({
  base: process.env.BASE ?? '/',
  define: {
    __NEUIGKEITEN__: JSON.stringify(NEUIGKEITEN),
    __VERSION__: JSON.stringify(VERSION),
  },
  // jsPDF lädt diese nur für HTML- und SVG-Import, den es hier nicht gibt
  resolve: { alias: Object.fromEntries(['html2canvas', 'dompurify', 'canvg'].map((p) => [p, decodeURIComponent(new URL('./src/leer.ts', import.meta.url).pathname)])) },
  plugins: [
    react(),
    {
      name: 'neuigkeiten',
      generateBundle() {
        this.emitFile({ type: 'asset', fileName: 'neuigkeiten.json', source: JSON.stringify({ version: VERSION, neuigkeiten: NEUIGKEITEN }) })
      },
    },
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['icon.svg'],
      workbox: { globPatterns: ['**/*.{js,css,html,webp,svg,ttf}'] },
      manifest: {
        name: 'Notenbuch',
        short_name: 'Notenbuch',
        description: 'Notenbuch für Lehrkräfte – rechnet nachvollziehbar.',
        lang: 'de',
        display: 'standalone',
        background_color: '#f3f4fa',
        theme_color: '#4f46e5',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
        ]
      }
    })
  ],
  test: { environment: 'node' }
})
