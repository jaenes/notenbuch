import { useId, useSyncExternalStore, type ReactNode } from 'react'
import { Blatt, useBlatt } from './basis'

const DESIGNS = [
  ['standard', 'Standard', 'hell oder dunkel wie dein Gerät'],
  ['wildblumen', 'Wildblumen', 'Altrosa mit Gold'],
  ['eukalyptus', 'Eukalyptus', 'Creme mit Blättern'],
  ['lavendel', 'Lavendel', 'zartes Violett'],
  ['schiefer', 'Schiefertafel', 'dunkel, mit Holzrahmen'],
  ['carbon', 'Carbon', 'dunkel, mit roten Streifen'],
  ['leder', 'Leder', 'Cognac mit Ziernaht'],
] as const
type Design = (typeof DESIGNS)[number][0]

const SCHLUESSEL = 'design' // wird auch in index.html gelesen, damit beim Öffnen nichts umspringt
const LEISTE: Partial<Record<Design, string>> = {
  wildblumen: '#cb8f97', eukalyptus: '#eae7da', lavendel: '#ded4f0', schiefer: '#2b4038', carbon: '#17181b', leder: '#6f3f23',
}
const gueltig = (d: string | null | undefined): Design => DESIGNS.find(([k]) => k === d)?.[0] ?? 'standard'

const aktuellesDesign = (): Design => gueltig(document.documentElement.dataset.design)

const hoerer = new Set<() => void>()
const useDesign = () => useSyncExternalStore((f) => { hoerer.add(f); return () => { hoerer.delete(f) } }, aktuellesDesign)

const metas = [...document.querySelectorAll<HTMLMetaElement>('meta[name=theme-color]')].map((m) => [m, m.content] as const)
function anwenden(d: Design) {
  document.documentElement.dataset.design = d
  for (const [m, normal] of metas) m.content = LEISTE[d] ?? normal
  hoerer.forEach((f) => f())
}
export function designStarten() {
  try { anwenden(gueltig(localStorage.getItem(SCHLUESSEL))) } catch { anwenden('standard') }
}
function designWaehlen(d: Design) {
  anwenden(d)
  try { localStorage.setItem(SCHLUESSEL, d) } catch { /* privat */ }
}

// ---------- Zeichnungen am unteren Rand (eigene Entwürfe) ----------

const bluete = (n: number, ry = 7) => Array.from({ length: n }, (_, i) => <ellipse key={i} cy={-ry - 3} rx={ry * 0.62} ry={ry} transform={`rotate(${(360 / n) * i})`} />)
const Blume = () => <>
  <path d="M0 0C-3-30 3-55 0-88M0-30C-12-34-17-44-18-52-7-50-1-42 0-30M0-46C11-50 15-59 16-66 6-64 1-57 0-46" />
  <g transform="translate(0 -96)"><circle r="3.5" />{bluete(7)}</g>
</>
const Dolde = () => <>
  <path d="M0 0C3-25-2-45 0-62M0-62L-20-80M0-62L-8-92M0-62L8-92M0-62L20-80" />
  {[[-20, -84], [-8, -96], [8, -96], [20, -84], [0, -104]].map(([x, y]) => <g key={x + ',' + y}><circle cx={x} cy={y} r="4" /><circle cx={x} cy={y} r="1.2" /></g>)}
  <path d="M0-62V-100" />
</>
const Gras = () => <path d="M0 0C2-25-3-45 2-70M1-22C-7-26-9-33-9-39M0-34C8-38 10-45 10-51M0-46C-7-50-8-56-8-62M1-56C7-60 8-66 8-71" />
const Zweig = () => <>
  <path d="M0 0C4-40-4-80 2-125" />
  {[[-13, -24, 13], [15, -42, 13], [-13, -62, 11], [12, -80, 10], [-9, -98, 8], [7, -113, 6]].map(([x, y, r]) => (
    <ellipse key={y} className="zf" cx={x} cy={y} rx={r} ry={r * 0.7} transform={`rotate(${x < 0 ? 25 : -25} ${x} ${y})`} />
  ))}
</>
const Lavendel = () => <>
  <path d="M0 0C-3-30 3-50 0-105M0-14C-10-20-13-30-13-40M0-20C9-26 11-34 11-42" />
  {[-58, -65, -72, -79, -86, -93].map((y, i) => <ellipse key={y} className="zf" cx={i % 2 ? 5 : -5} cy={y} rx={5 - i * 0.25} ry="3.6" />)}
  <ellipse className="zf" cy="-103" rx="3" ry="5" />
</>
const an = (x: number, y: number, teil: ReactNode, mehr = '') => <g key={`${x},${y}`} transform={`translate(${x} ${y}) ${mehr}`}>{teil}</g>

const ZIER: Partial<Record<Design, ReactNode>> = {
  wildblumen: <>{an(18, 152, <Gras />)}{an(48, 152, <Blume />, 'scale(1.15)')}{an(84, 152, <Dolde />)}{an(114, 152, <Gras />, 'scale(1.1)')}{an(144, 160, <Blume />, 'scale(.9)')}
    {an(176, 154, <Dolde />, 'scale(1.2)')}{an(208, 152, <Gras />, 'scale(.85)')}{an(236, 152, <Blume />)}{an(268, 158, <Dolde />, 'scale(.85)')}</>,
  eukalyptus: <>{an(28, 154, <Zweig />, 'rotate(6)')}{an(72, 164, <Zweig />, 'rotate(-7) scale(.8)')}{an(120, 154, <Zweig />, 'rotate(4) scale(1.05)')}{an(166, 166, <Zweig />, 'rotate(9) scale(.75)')}
    {an(212, 154, <Zweig />, 'rotate(-5)')}{an(256, 162, <Zweig />, 'rotate(5) scale(.85)')}</>,
  lavendel: <>{[[16, 152], [46, 170], [76, 154], [108, 172], [140, 152], [172, 166], [202, 154], [232, 172], [264, 156]].map(([x, y]) => an(x, y, <Lavendel />, `scale(${y > 160 ? 1 : 1.15})`))}</>,
  schiefer: <><path d="M24 128l46-60v60zM30 122h8v6M118 74c12 44 44 44 56 0M146 62v72M108 128h74M214 128V74l14 18 14-18v54M110 62l6 6M182 62l-6 6" /><circle cx="266" cy="82" r="13" /><path d="M253 82h26M254 112h24M254 120h24" /></>,
}

/** Verzierung; wiederholt sich in der Breite, passt also auf Handy und großen Bildschirm. */
function Zier({ design }: { design: Design }) {
  const id = useId().replace(/:/g, '')
  if (!ZIER[design]) return null
  return (
    <svg className={`zier zier-${design}`} aria-hidden>
      <defs><pattern id={id} width="290" height="152" patternUnits="userSpaceOnUse">{ZIER[design]}</pattern></defs>
      <rect width="100%" height="152" fill={`url(#${id})`} stroke="none" />
    </svg>
  )
}

export const DesignZier = () => <Zier design={useDesign()} />

export function DesignBlatt() {
  const { schliessen } = useBlatt()
  const d = useDesign()
  return (
    <Blatt titel="Design" links={<span />} rechts={<button className="knopf flach" onClick={schliessen}>Fertig</button>}>
      <div className="design-wahl" role="radiogroup" aria-label="Design">
        {DESIGNS.map(([k, name, info]) => (
          <button key={k} role="radio" aria-checked={d === k} className={'design-karte' + (d === k ? ' an' : '')} onClick={() => designWaehlen(k)}>
            <span className="design-bild sl-flaeche" data-design={k}><span className="design-titel">Notenbuch</span><Zier design={k} /></span>
            <span className="design-name"><strong>{name}</strong><span className="sehrklein">{info}</span></span>
          </button>
        ))}
      </div>
      <p className="klein" style={{ padding: '4px 4px 0' }}>Gilt sofort und nur für dieses Gerät.</p>
    </Blatt>
  )
}
