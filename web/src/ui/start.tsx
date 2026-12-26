import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { waehleSpruch, type SpruchArt } from '../kern/sprueche'
import { DesignZier } from './design'
import { Blatt, Gruppe, Zeile, useBlatt } from './basis'

const ART = 'startspruch'
const ZULETZT = 'startspruch.zuletzt'
const GEZEIGT = 'startspruch.gezeigt'
const DAUER = 4200

const lies = (s: Storage, k: string) => { try { return s.getItem(k) } catch { return null } }
const schreib = (s: Storage, k: string, v: string) => { try { s.setItem(k, v) } catch { /* privat */ } }
const gewaehlt = (): SpruchArt => {
  const a = lies(localStorage, ART)
  return a === 'sarkasmus' || a === 'gemischt' || a === 'aus' ? a : 'motivation'
}
function neuerSpruch(art: SpruchArt) {
  const s = waehleSpruch(art, lies(localStorage, ZULETZT))
  if (s) schreib(localStorage, ZULETZT, s)
  return s
}

// Einmal pro Öffnen der App, nicht bei jedem Neuladen. Außerhalb von React, damit der Spruch beim Zeichnen nicht wechselt.
let beimStart: string | undefined
if (!lies(sessionStorage, GEZEIGT)) {
  beimStart = neuerSpruch(gewaehlt())
  schreib(sessionStorage, GEZEIGT, '1')
}

export function Startanimation() {
  const [spruch, setSpruch] = useState(beimStart)
  return spruch ? <Vorhang spruch={spruch} fertig={() => { beimStart = undefined; setSpruch(undefined) }} /> : null
}

function Vorhang({ spruch, fertig }: { spruch: string; fertig: () => void }) {
  const [geht, setGeht] = useState(false)
  useEffect(() => {
    const t = setTimeout(() => setGeht(true), DAUER)
    const taste = () => setGeht(true)
    window.addEventListener('keydown', taste)
    return () => { clearTimeout(t); window.removeEventListener('keydown', taste) }
  }, [])
  useEffect(() => {
    if (!geht) return
    const t = setTimeout(fertig, 350)
    return () => clearTimeout(t)
  }, [geht])
  return createPortal(
    <div className={'start sl-flaeche' + (geht ? ' geht' : '')} onClick={() => setGeht(true)}>
      <svg className="start-logo" viewBox="0 0 96 96" aria-hidden>
        <rect className="start-heft" x="14" y="10" width="68" height="76" rx="12" />
        <path className="start-ringe" d="M8 26h12M8 42h12M8 58h12M8 74h12" />
        <path className="start-n" pathLength={1} d="M36 64V32l25 32V32" />
      </svg>
      <p className="start-spruch">{spruch}</p>
      <span className="start-hinweis">Tippen zum Überspringen</span>
      <DesignZier />
    </div>,
    document.body,
  )
}

export function StartBlatt() {
  const { schliessen } = useBlatt()
  const [art, setArt] = useState(gewaehlt)
  const [probe, setProbe] = useState<string>()
  return (
    <Blatt titel="Startspruch" links={<span />} rechts={<button className="knopf flach" onClick={schliessen}>Fertig</button>}>
      <Gruppe unter="Erscheint kurz, wenn du die App öffnest. Tippen überspringt ihn. Die Auswahl gilt für dieses Gerät.">
        {([['motivation', 'Motivierend'], ['sarkasmus', 'Sarkastisch'], ['gemischt', 'Gemischt'], ['aus', 'Aus']] as [SpruchArt, string][]).map(([w, name]) => (
          <label key={w} className="zeile klickbar"><span className="label">{name}</span>
            <input type="radio" name="startspruch" checked={art === w} onChange={() => { setArt(w); schreib(localStorage, ART, w) }} /></label>
        ))}
        {art !== 'aus' && <Zeile><button className="link" onClick={() => setProbe(neuerSpruch(art))}>Ansehen</button></Zeile>}
      </Gruppe>
      {probe && <Vorhang spruch={probe} fertig={() => setProbe(undefined)} />}
    </Blatt>
  )
}
