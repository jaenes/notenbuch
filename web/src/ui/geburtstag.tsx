import { useDaten } from '../daten/store'
import type { Schueler, Schuljahr } from '../daten/modell'
import { naechsterGeburtstag } from '../kern/geburtstag'
import { Avatar, Gruppe, useBlatt } from './basis'
import { SchuelerDetail } from './schueler'

/** Torte hinter dem Namen, wenn heute Geburtstag ist */
export function GeburtstagMarke({ s, text }: { s: Schueler; text?: boolean }) {
  const datum = useDaten().geburtsdatum(s)
  const g = datum ? naechsterGeburtstag(datum) : undefined
  if (g?.tage !== 0) return null
  const hinweis = `Hat heute Geburtstag und wird ${g.alter}`
  return text ? <span className="geburtstag-text">🎂 {hinweis}</span> : <span className="geburtstag" role="img" aria-label={hinweis} title={hinweis}>🎂</span>
}

const wann = (tage: number, datum: string) => {
  if (tage === 0) return 'heute'
  const tag = new Date(datum + 'T12:00').toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'numeric' })
  return tage === 1 ? `morgen, ${tag}` : tag
}

export function Geburtstage({ sj }: { sj: Schuljahr }) {
  const q = useDaten()
  const { oeffnen } = useBlatt()
  const liste = q.geburtstage(sj.id, 7)
  if (!liste.length) return null
  return (
    <Gruppe titel="Geburtstage" unter="Heute und in den nächsten 7 Tagen.">
      {liste.map(({ s, lg, klassen, datum, tage, alter }) => (
        <div key={s.id} className={'zeile klickbar' + (tage === 0 ? ' geburtstag-heute' : '')} onClick={() => oeffnen(<SchuelerDetail id={s.id} hj={q.halbjahrVon(lg)} />)}>
          <Avatar s={s} groesse={34} />
          <div className="label"><strong>{s.vorname} {s.nachname}</strong>{tage === 0 && ' 🎂'}<div className="klein">wird {alter} · {klassen.join(', ')}</div></div>
          <span className="klein">{wann(tage, datum)}</span>
        </div>
      ))}
    </Gruppe>
  )
}
