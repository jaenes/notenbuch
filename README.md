# Notenbuch

Zwei Varianten im selben Projekt:

- **`web/` – Web-App (empfohlen, kostenlos):** läuft auf iPhone, iPad und Mac im Browser bzw. vom Home-Bildschirm, offline-fähig, Ende-zu-Ende-verschlüsselter Sync über Supabase (Frankfurt), veröffentlicht über GitHub Pages. Einrichtung: [`web/ANLEITUNG.md`](web/ANLEITUNG.md)
- **Native App (`App/`, `NotenbuchKern/`):** SwiftUI + SwiftData, Sync über iCloud – braucht einen kostenpflichtigen Apple-Developer-Account.

Beide nutzen dieselben Rechenregeln (in Swift und TypeScript, jeweils mit Tests).

---

## Native App

## Was sie kann

- **Schuljahre → Lerngruppen → Schüler**, Schüler mit Foto (Mediathek oder Kamera auf iPhone/iPad), sonst Initialen
- **Notenbuch-Tabelle** je Halbjahr: Leistungen nach Kategorie gruppiert, Kategorienschnitte, ungerundeter Schnitt, Zeugnisnote, Klassenschnitt
- **Note oder Punkte** je Leistung: bei Punkten Gesamtpunkte angeben, erreichte Punkte eintragen → Note über einen editierbaren **Notenschlüssel** (mit Mindestpunkten je Stufe)
- **Gewichtung**: Kategorien mit relativen Gewichten (z. B. KA 50 / Sonstige 50) und je Leistung ein eigenes Gewicht
- **Überschreiben** auf drei Ebenen: Einzelnote, Kategorienschnitt, Zeugnisnote – jeweils markiert (☝︎) und mit Begründung
- **Rechenweg** je Schüler: jede Rechnung im Klartext, z. B. `Klassenarbeiten: (3 + 3,75) ÷ 2 = 3,38`
- **Notenschluss** je Halbjahr; „Anstehend“ zeigt Tage bis zum Notenschluss, geplante Arbeiten, fehlende Einträge, Nachschreiber, leere Kategorien
- **Skalen**: Noten 1–6 mit Tendenzen (Abstand 0,25 / 0,3 / ⅓ einstellbar) und 0–15 Punkte
- **Import**: Prozessnoten aus HeLP Desk (JSON, siehe `Docs/HeLP-Desk-Prozessnoten.md`) und Ergebnislisten aus Correcto oder beliebigen CSV-Dateien (Spalten werden erkannt und sind zuordenbar)

## Warum es „richtig“ rechnet

Alle Berechnungen stecken in einem kleinen, getesteten Paket `NotenbuchKern` (21 Tests, `swift test`):

- Notenschlüssel vergleichen **exakt** (`erreicht·100 ≥ Grenze·Gesamt`) – 42,5 von 50 sind genau 85 %.
- Rundung mit Toleranz gegen Gleitkomma-Rauschen: 2,4999999 gilt als 2,5.
- Rundungsgrenze ist sichtbar einstellbar (ab ,50 schlechter / erst ab ,51 / ab ,45).
- Leere Kategorien: Gewicht wird umverteilt (abschaltbar) – und der Rechenweg sagt es.
- „fehlt“ und „nicht gewertet“ zählen nie mit.

## Starten

```bash
brew install xcodegen
xcodegen generate
open Notenbuch.xcodeproj
```

## iCloud-Sync einrichten (einmalig)

Sync braucht einen **kostenpflichtigen Apple-Developer-Account**. Ohne ihn läuft die App lokal (kein Sync).

1. In Xcode: Target *Notenbuch* → *Signing & Capabilities* → dein Team wählen.
2. Bundle-ID ggf. auf eine eigene ändern (z. B. `de.deinname.Notenbuch`) – auch in `project.yml`.
3. Capability **iCloud** → *CloudKit* anhaken → Container `iCloud.<deine Bundle-ID>` anlegen.
4. Capability **Push Notifications** und **Background Modes → Remote notifications** hinzufügen (damit Änderungen sofort auf den anderen Geräten erscheinen).
5. Auf iPhone, iPad und Mac mit derselben Apple-ID anmelden und installieren.

Vor dem App-Store-/TestFlight-Betrieb im CloudKit-Dashboard das Schema nach *Production* deployen.

## Datenschutz

Noten sind personenbezogene Daten. Die App speichert nur in deiner privaten iCloud-Datenbank (Apple, Ende-zu-Ende nur mit „Erweitertem Datenschutz“). Prüfe, ob dein Bundesland/deine Schule die Verarbeitung auf privaten Geräten und in iCloud erlaubt (Genehmigung durch die Schulleitung ist oft nötig).

## Correcto

Eine öffentliche Correcto-Schnittstelle ist nicht bekannt. Aktuell: Ergebnisse in Correcto als CSV exportieren → ＋ → „Ergebnisse aus Correcto / CSV …“. Sobald es eine API gibt, kann sie an `Importeur.uebernehmen` angeschlossen werden (gleicher Weg wie HeLP Desk).
