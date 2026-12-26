# Notenbuch-Web-App einrichten

Die Einrichtung dauert insgesamt etwa 20 Minuten und kostet nichts. Danach öffnest du das Notenbuch auf iPhone, iPad und Mac über eine Adresse und legst es auf den Home-Bildschirm.

**Datenschutz:** Noten und Namen werden auf deinem Gerät mit deinem *Notenbuch-Passwort* verschlüsselt (AES-256), bevor sie den Server erreichen. Supabase speichert nur unlesbaren Datensalat. GitHub enthält nur den Programmcode, keine Daten.

---

## 1. Supabase (Datenbank für den Sync), etwa 10 Minuten

1. Gehe auf **supabase.com** → *Start your project* → Konto anlegen (kostenloser Tarif).
2. **New project**:
   - Name: `notenbuch`
   - Database Password: beliebig, wird für die App nicht gebraucht
   - **Region: Central EU (Frankfurt)** ← wichtig für den Datenschutz
3. Links **SQL Editor** → *New query* → Inhalt der Datei [`supabase/schema.sql`](supabase/schema.sql) hineinkopieren → **Run**.
   Danach sollte „Success. No rows returned“ erscheinen.
4. Links **Authentication → Sign In / Providers → Email**:
   - *Confirm email* kannst du ausschalten, dann ist kein Bestätigungsklick per Mail nötig. Lässt du es an, kommt beim ersten Konto eine Bestätigungs-Mail.
5. Links **Authentication → URL Configuration**:
   - *Site URL*: die Adresse deiner Web-App aus Schritt 2 (z. B. `https://DEINNAME.github.io/notenbuch/`)
6. Links **Project Settings → API** (bzw. *Data API*): Notiere dir
   - **Project URL** (`https://xxxx.supabase.co`)
   - **anon public** Key (langer Text). Dieser Schlüssel ist öffentlich und darf in die App. Geschützt wird über Anmeldung und Zugriffsregeln.

> Hinweis zum kostenlosen Tarif: Wird ein Projekt eine Woche lang gar nicht benutzt, pausiert Supabase es. Mit einem Klick im Dashboard läuft es wieder; deine Daten bleiben erhalten.

## 2. GitHub Pages (Adresse der App), etwa 5 Minuten

1. Auf **github.com** ein neues Repository anlegen, z. B. `notenbuch`. Das Repository muss **Public** sein, denn Pages ist nur dann kostenlos. Es enthält nur Code, keine Daten.
2. Den Projektordner hochladen (Claude kann das mit deiner Zustimmung übernehmen).
3. Im Repository: **Settings → Pages → Source: GitHub Actions**.
4. Optional, damit du die Supabase-Daten nicht auf jedem Gerät eintippen musst: **Settings → Secrets and variables → Actions → Variables**
   - `VITE_SUPABASE_URL` = Project URL
   - `VITE_SUPABASE_ANON_KEY` = anon public Key
5. Unter **Actions** läuft „Web-App veröffentlichen“. Wenn sie fertig ist (grüner Haken), ist die App erreichbar unter
   `https://DEINNAME.github.io/notenbuch/`

Jede Änderung, die nach `main` hochgeladen wird, veröffentlicht die App automatisch neu.

## 3. Auf den Geräten

**iPhone/iPad:** Adresse in **Safari** öffnen → Teilen-Knopf → **Zum Home-Bildschirm**. Ab jetzt startet das Notenbuch wie eine App, auch offline.
**Mac:** Safari → Ablage → **Zum Dock hinzufügen**, oder in Chrome/Edge „App installieren“.

**Mehrere Fächer in einer Klasse:** In der Klasse ＋ → „Weiteres Fach in dieser Klasse“. Die Schüler werden übernommen, Name und Foto gelten für alle Fächer, Noten bleiben getrennt.

**Gemischte Kurse:** Beim Anlegen die Klasse in Klammern hinter den Namen schreiben, z. B. „Bauer, Anna (HBF W 25a)“. Wer schon in einer anderen Lerngruppe sitzt, wird verknüpft.

**Klassenlehrer:** Einstellungen → „Ich leite diese Klasse“. Dann gibt es den Reiter „Orga“ mit Spalten zum Abhaken (z. B. Kopiergeld).

**Noten mit KI eintragen:** Werkzeuge → „Noten mit KI eintragen“. Prompt kopieren, Angaben ergänzen, Antwort der KI einfügen, Vorschau prüfen, übernehmen. Eine KI, die im Browser arbeitet, nutzt stattdessen `window.notenbuchKI` (`hilfe()`, `uebersicht()`, `vorschlagen(auftrag)`). Sie kann nur vorschlagen; gespeichert wird erst nach dem Klick auf „Übernehmen“.

Dann in der App links auf **„Nur auf diesem Gerät“** tippen (Sync-Seite):

1. Falls du Schritt 2.4 übersprungen hast: Project URL und anon Key eintragen.
2. **Konto anlegen** (erstes Gerät) bzw. **Anmelden** (weitere Geräte), immer mit derselben E-Mail.
3. **Notenbuch-Passwort** festlegen (erstes Gerät) bzw. eingeben (weitere Geräte).
   ⚠️ Dieses Passwort lässt sich **nicht zurücksetzen**. Ohne es sind die Daten auf dem Server nicht lesbar. Bewahre es z. B. im Passwort-Manager auf.

Danach steht dort „Synchronisiert“. Änderungen gehen nach etwa 2 Sekunden raus. Die anderen Geräte holen sie beim Öffnen der App und jede Minute.

## Gut zu wissen

- **Offline:** Alles funktioniert ohne Internet. Der Sync holt alles nach, sobald wieder Netz da ist.
- **Konflikte:** Änderst du dieselbe Note auf zwei Geräten, gewinnt die zuletzt gemachte Änderung.
- **Sicherung:** Auf der Sync-Seite kannst du jederzeit eine verschlüsselte Sicherungsdatei herunterladen, z. B. zum Schuljahresende.
- **iPhone/iPad löscht Web-Daten** von Seiten, die wochenlang nicht geöffnet wurden. Als Home-Bildschirm-App passiert das nicht. Und mit Sync liegt ohnehin alles verschlüsselt auf dem Server.

## Entwicklung (lokal)

```bash
cd web
npm install
npm run dev      # http://localhost:5173
npm test         # 24 Tests: Rechenkern, Importe, Verschlüsselung, Sync
npm run build
```
