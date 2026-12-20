# HeLP Desk → Notenbuch: Format für Prozessnoten (Version 1)

HeLP Desk exportiert eine JSON-Datei, die das Notenbuch über
**＋ → „Prozessnoten aus HeLP Desk (JSON) …“** einliest.

## Aufbau

```json
{
  "format": "help-desk/prozessnoten",
  "version": 1,
  "exportiertAm": "2026-12-20T09:30:00Z",
  "lerngruppe": { "name": "7b", "fach": "Mathematik", "schuljahr": "2026/27" },
  "skala": "note1bis6",
  "schueler": [
    { "id": "s-001", "vorname": "Anna", "nachname": "Bauer" }
  ],
  "bewertungen": [
    {
      "id": "b-001",
      "titel": "Lernlandschaft Brüche – Phase 1",
      "datum": "2026-11-10",
      "kategorie": "Prozessnoten",
      "gewicht": 1,
      "halbjahr": 1,
      "noten": [
        { "schuelerId": "s-001", "note": "2+", "kommentar": "arbeitet sehr selbstständig" }
      ]
    }
  ]
}
```

## Felder

| Feld | Pflicht | Bedeutung |
|---|---|---|
| `format` | ja | immer `"help-desk/prozessnoten"` |
| `version` | ja | `1` |
| `skala` | nein | `"note1bis6"`, `"punkte15"` oder `"prozent"` – nur zur Warnung, falls sie nicht zur Lerngruppe passt |
| `lerngruppe`, `exportiertAm` | nein | Information, wird nicht ausgewertet |
| `schueler[]` | nein* | `id`, `vorname`, `nachname`. *Nötig, wenn Noten nur `schuelerId` enthalten |
| `bewertungen[].titel` | ja | wird zum Spaltentitel im Notenbuch |
| `bewertungen[].datum` | nein | `YYYY-MM-DD` oder ISO-8601 |
| `bewertungen[].kategorie` | nein | Vorschlag für die Kategorie; existiert sie nicht, wird sie beim Import angeboten |
| `bewertungen[].gewicht` | nein | Gewicht innerhalb der Kategorie, Standard `1` |
| `bewertungen[].halbjahr` | nein | `1` oder `2`, sonst das beim Import gewählte |
| `bewertungen[].maxPunkte` | nur bei `punkte` | Gesamtpunkte |
| `noten[]` | ja | je Schüler **genau einer** der Werte unten |

Pro Note:

- `schuelerId` **oder** `vorname` + `nachname` (Zuordnung: erst ID, dann Name – Groß/Klein, Umlaute und Reihenfolge egal)
- `note`: Text oder Zahl in der Skala, z. B. `"2+"`, `"2-"`, `"1-2"`, `2.3`, `11`
- `punkte`: erreichte Punkte (dann `maxPunkte` an der Bewertung angeben)
- `prozent`: 0–100, wird über den Notenschlüssel der Lerngruppe umgerechnet
- `fehlt`: `true` → wird als „fehlt“ eingetragen (zählt nicht)
- `kommentar`: optional

## Verhalten beim Import

- Vor dem Import gibt es eine Vorschau: welche Bewertungen, wie viele Schüler zugeordnet, wer unbekannt ist.
- Unbekannte Namen werden übersprungen oder – wenn gewählt – als neue Schüler angelegt.
- **Erneuter Import** derselben Bewertung (gleicher Titel, gleiches Halbjahr) **aktualisiert** die Werte statt sie doppelt anzulegen.
- Die Schüler-ID aus HeLP Desk wird beim Schüler gespeichert; ab dann wird über die ID zugeordnet.

Ein vollständiges Beispiel liegt in `beispiel-helpdesk.json`.
