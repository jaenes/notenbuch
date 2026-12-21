import { store } from './store'
import { neueId, type Datensatz, type Eintrag, type Kategorie, type Leistung, type Lerngruppe, type Schueler, type Schuljahr } from './modell'
import { parseNote, standardRegeln } from '../kern/notenformat'
import { standardSchluessel } from '../kern/schluessel'
import { heuteISO } from '../kern/notenschluss'

const tage = (n: number) => {
  const d = new Date()
  d.setDate(d.getDate() + n)
  return heuteISO(d)
}

/** Ein Schuljahr mit zwei Lerngruppen zum Ausprobieren. */
export function beispieldatenAnlegen() {
  const alle: Datensatz[] = []
  const add = <T extends Datensatz>(d: Omit<T, 'id' | 'geaendert'>): T => {
    const x = { ...d, id: neueId(), geaendert: 0 } as T
    alle.push(x)
    return x
  }
  const sj = add<Schuljahr>({ typ: 'schuljahr', name: 'Beispiel 2026/27', beginn: tage(-120), notenschlussHJ1: tage(24), notenschlussHJ2: tage(180),
    bundesland: 'HE', ferien: [{ name: 'Ferien (Beispiel)', von: tage(3), bis: tage(16) }] })

  const basis = { tendenz: 0.25, rundungsgrenze: 0.5, leereKategorienUmverteilen: true, jahresnoteAusBeidenHalbjahren: false }
  const m = add<Lerngruppe>({ typ: 'lerngruppe', schuljahrId: sj.id, name: '7b', fach: 'Mathematik', farbe: 'blau', skala: 'note1bis6', symbol: '📐', ...basis })
  const ka = add<Kategorie>({ typ: 'kategorie', lerngruppeId: m.id, name: 'Klassenarbeiten', gewicht: 50, sortierung: 0 })
  const so = add<Kategorie>({ typ: 'kategorie', lerngruppeId: m.id, name: 'Sonstige Leistungen', gewicht: 50, sortierung: 1 })
  const namen = [['Anna', 'Bauer'], ['Ben', 'Celik'], ['Clara', 'Diaz'], ['David', 'Engel'], ['Emma', 'Fischer'],
    ['Finn', 'Günther'], ['Greta', 'Hoffmann'], ['Hamza', 'Ibrahim'], ['Ida', 'Jung'], ['Jonas', 'Klein']]
  const schueler = namen.map(([v, n]) => add<Schueler>({ typ: 'schueler', lerngruppeId: m.id, vorname: v, nachname: n, notiz: '' }))
  const sch = standardSchluessel(standardRegeln)
  const L = (titel: string, d: number, kat: Kategorie, art: 'note' | 'punkte', max = 0, extra: Partial<Leistung> = {}) =>
    add<Leistung>({ typ: 'leistung', lerngruppeId: m.id, kategorieId: kat.id, titel, datum: tage(d), halbjahr: 1, art, maxPunkte: max,
      gewicht: 1, geplant: false, quelle: '', notiz: '', ...(art === 'punkte' ? { schluessel: sch } : {}), ...extra })
  const ka1 = L('1. Klassenarbeit', -60, ka, 'punkte', 48)
  const ka2 = L('2. Klassenarbeit', -12, ka, 'punkte', 52)
  const mdl = L('Mündlich Okt.', -40, so, 'note')
  const hue = L('HÜ Brüche', -25, so, 'note', 0, { gewicht: 0.5 })
  L('3. Klassenarbeit', 10, ka, 'punkte', 50, { geplant: true })
  const p1 = [45, 31, 40.5, 22, 38, 17, 44, 29.5, 35, 26]
  const p2 = [49, 28, 44, 25.5, 41, 21, 47.5, 33, -1, 30]
  const n1 = ['1-', '3', '2+', '4', '2', '4-', '1', '3+', '2-', '3']
  const n2 = ['2+', '3-', '2', '3', '1-', '5+', '1', '3', '2', '4+']
  const E = (l: Leistung, s: Schueler, x: Partial<Eintrag>) =>
    add<Eintrag>({ typ: 'eintrag', leistungId: l.id, schuelerId: s.id, status: 'gewertet', kommentar: '', ...x })
  schueler.forEach((s, i) => {
    E(ka1, s, { punkte: p1[i] })
    E(ka2, s, p2[i] < 0 ? { status: 'fehlt' } : { punkte: p2[i] })
    E(mdl, s, { wert: parseNote(n1[i], standardRegeln) })
    if (i !== 3) E(hue, s, { wert: parseNote(n2[i], standardRegeln) })
  })

  const d = add<Lerngruppe>({ typ: 'lerngruppe', schuljahrId: sj.id, name: 'Q1', fach: 'Deutsch LK', farbe: 'lila', skala: 'punkte15', symbol: '📖', ...basis })
  const kl = add<Kategorie>({ typ: 'kategorie', lerngruppeId: d.id, name: 'Klausuren', gewicht: 50, sortierung: 0 })
  const mu = add<Kategorie>({ typ: 'kategorie', lerngruppeId: d.id, name: 'Sonstige Leistungen', gewicht: 50, sortierung: 1 })
  const q = [['Lea', 'Albrecht'], ['Mats', 'Brandt'], ['Nora', 'Conrad'], ['Ole', 'Dietrich']]
    .map(([v, n]) => add<Schueler>({ typ: 'schueler', lerngruppeId: d.id, vorname: v, nachname: n, notiz: '' }))
  const kla = add<Leistung>({ typ: 'leistung', lerngruppeId: d.id, kategorieId: kl.id, titel: 'Klausur 1', datum: tage(-30), halbjahr: 1, art: 'note', maxPunkte: 0, gewicht: 1, geplant: false, quelle: '', notiz: '' })
  const son = add<Leistung>({ typ: 'leistung', lerngruppeId: d.id, kategorieId: mu.id, titel: 'Mitarbeit', datum: tage(-5), halbjahr: 1, art: 'note', maxPunkte: 0, gewicht: 1, geplant: false, quelle: '', notiz: '' })
  q.forEach((s, i) => {
    add<Eintrag>({ typ: 'eintrag', leistungId: kla.id, schuelerId: s.id, status: 'gewertet', kommentar: '', wert: [12, 8, 14, 5][i] })
    add<Eintrag>({ typ: 'eintrag', leistungId: son.id, schuelerId: s.id, status: 'gewertet', kommentar: '', wert: [11, 9, 13, 7][i] })
  })
  store.alleSchreiben(alle)
  return m.id
}
