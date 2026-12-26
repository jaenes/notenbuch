// Sprüche für den Start der App. Alle selbst geschrieben, keine Zitate.

export type SpruchArt = 'motivation' | 'sarkasmus' | 'gemischt' | 'aus'

export const MOTIVATION = [
  'Heute versteht jemand etwas zum ersten Mal. Deinetwegen.',
  'Du musst nicht alle erreichen. Heute reicht eine.',
  'Ein guter Satz von dir kann ein ganzes Schuljahr halten.',
  'Fehler sind Fortschritt mit Rotstift.',
  'Geduld ist auch ein Unterrichtsfach. Du gibst es jeden Tag.',
  'Du säst. Geerntet wird oft erst nach dem Abschluss.',
  'Kleine Schritte zählen. Auch deine.',
  'Irgendwo erzählt gerade jemand von einem guten Lehrer. Vielleicht von dir.',
  'Hinter jeder Note steht ein Mensch. Schön, dass du das weißt.',
  'Der beste Moment ist das „Ach soooo!“ in Reihe drei.',
  'Du machst aus „Kann ich nicht“ ein „Kann ich noch nicht“.',
  'Auch eine halbe gute Stunde ist eine gute Stunde.',
  'Wer ruhig bleibt, hat schon halb gewonnen.',
  'Niemand erinnert sich an das Arbeitsblatt. Aber an dich.',
  'Neuer Tag, leere Tafel.',
  'Pausen gehören zum Stundenplan. Auch für dich.',
  'Was selbstverständlich aussieht, hast du gut vorbereitet.',
  'Du bist für manche der verlässlichste Termin der Woche.',
  'Heute darf auch mal etwas einfach nur klappen.',
  'Danke, dass du das machst.',
]

export const SARKASMUS = [
  'Vormittags recht, nachmittags frei. Und der Stapel korrigiert sich von selbst.',
  '„Ist das benotet?“ – Der Klang echter Neugier.',
  'Es gibt keine dummen Fragen. Es gibt nur die, die an der Tafel beantwortet steht.',
  'Der Kopierer spürt deine Eile. Und genießt sie.',
  'Diese Konferenz hätte eine Mail sein können. Die Mail auch.',
  'Noch schnell Noten eintragen. Klar. Schnell.',
  'Der Drucker im Lehrerzimmer lebt. Er will nur nicht.',
  '„Haben wir heute was gemacht?“ – Nein, wir haben auf dich gewartet.',
  'Zwölf Wochen Ferien. Neun davon mit Rotstift.',
  'Das WLAN ist heute wieder pädagogisch wertvoll: Es lehrt Geduld.',
  'Digitalisierung heißt: Das Kabel fehlt jetzt auch.',
  'Abgabe war Freitag. Welcher Freitag, das ist Auslegungssache.',
  'Kaffee zuerst. Kompetenzorientierung danach.',
  'Der Hund frisst keine Hausaufgaben mehr. Er löscht sie aus der Cloud.',
  'Gruppenarbeit: Einer arbeitet, die Gruppe präsentiert.',
  'Vertretungsplan lesen: der tägliche Nervenkitzel ohne Eintritt.',
  'Lehrermangel? Du bist doch da. Dreimal gleichzeitig.',
  '„Nur eine kurze Frage“, sagte jemand in der einzigen Pause.',
  'Schöne Handschrift. Leider unbekannte Sprache.',
  'Mündliche Note? Er hat immerhin hörbar geatmet.',
]

export function spruchListe(art: SpruchArt): string[] {
  return art === 'motivation' ? MOTIVATION : art === 'sarkasmus' ? SARKASMUS : art === 'gemischt' ? [...MOTIVATION, ...SARKASMUS] : []
}

/** Zufälliger Spruch, aber nie zweimal hintereinander derselbe. */
export function waehleSpruch(art: SpruchArt, zuletzt?: string | null, zufall = Math.random): string | undefined {
  const liste = spruchListe(art).filter((s) => s !== zuletzt)
  return liste[Math.min(liste.length - 1, Math.floor(zufall() * liste.length))]
}
