# Kalender bearbeiten

Der Kalender auf der Webseite wird über eine eigene Verwaltungsseite gepflegt – ohne Programmierkenntnisse, ohne Google.

**Adresse der Verwaltung:** `https://DEINE-WEBSEITE.de/admin/`
(Am besten als Lesezeichen speichern bzw. auf dem Handy „Zum Startbildschirm hinzufügen“.)

## Teil 1: Termine pflegen (für alle, jeden Tag)

1. `/admin/` öffnen und das **Passwort** eingeben → **Anmelden**.
2. **Neuen Termin eintragen:** großen blauen Knopf **„+ Neuer Termin“** drücken, ausfüllen, **Speichern**.
   - *Was findet statt?* – der Titel, z. B. „Dart-Abend“ (Pflicht)
   - *Datum* (Pflicht) und *Beginn* – oder **„Ganztägig“** ankreuzen, wenn es keine Uhrzeit gibt (z. B. „Ruhetag“)
   - *Ende, Beschreibung* – optional, erscheinen auf der Webseite
   - *Mehrere Tage:* beim Feld „Geht über mehrere Tage?“ das letzte Datum wählen
   - *Jede Woche gleich:* bei **Wiederholung** „Jede Woche …“ wählen, optional ein Enddatum
3. **Ändern:** in der Liste **Bearbeiten** drücken → ändern → Speichern.
4. **Löschen:** in der Liste **Löschen** drücken und bestätigen.
5. Zum Schluss **Abmelden** (am eigenen Handy/Computer nicht nötig).

Jede Änderung ist **sofort** auf der Webseite sichtbar. Alles, was eingetragen wird, ist öffentlich – bitte nichts Privates in Titel oder Beschreibung schreiben.

Vergangene Termine verschwinden automatisch aus der Anzeige; in der Verwaltung sieht man sie mit dem Haken „Vergangene anzeigen“.

## Teil 2: Einmalige Einrichtung (nur einmal, vom Webseiten-Betreuer)

Voraussetzung: Der Webspace unterstützt **PHP 8.1 oder neuer** (bei fast allen Anbietern der Fall).

1. Die Ordner `api/`, `admin/`, `css/`, `js/` und `pages/` sowie `index.html` per FTP auf den Webspace hochladen (wie bisher).
2. Im Ordner `api/` die Datei `config.example.php` kopieren, die Kopie **`config.php`** nennen und darin das Passwort ändern (mindestens 10 Zeichen). Dieses Passwort bekommen die Eltern.
3. Den Ordner `api/data/` auf dem Server **beschreibbar** machen (im FTP-Programm: Rechte/Berechtigungen `755`, falls Speichern nicht klappt `775`).
4. `/admin/` aufrufen und anmelden – fertig. Die Start-Termine aus `api/data/events.seed.json` sind dann schon eingetragen; nach dem ersten Speichern gelten nur noch die Termine auf dem Server.

**Wichtig beim Aktualisieren der Webseite:**
- `api/config.php` (Passwort) und `api/data/events.json` (die eingetragenen Termine) liegen nur auf dem Server. Diese Dateien beim Hochladen **nie überschreiben oder löschen**.
- Der Ordner `api/data/` hat eine `.htaccess`-Datei, die den direkten Zugriff sperrt. Sie muss mit hochgeladen werden. (Funktioniert bei Apache-Webspace; bei nginx bitte den Anbieter fragen.)

Sicherheit: Nach 5 falschen Passwörtern ist die Anmeldung 15 Minuten gesperrt. Läuft die Seite über `https://`, ist die Verbindung verschlüsselt – das sollte aktiv sein.

## Wenn etwas nicht klappt

| Problem | Lösung |
| --- | --- |
| „Die Verwaltung ist noch nicht eingerichtet“ | `api/config.php` fehlt oder das Passwort ist noch der Platzhalter / zu kurz. |
| „Die Verbindung zum Server hat nicht geklappt“ | Läuft PHP auf dem Webspace? Die Seite lässt sich nicht von der lokalen Festplatte öffnen, nur vom Server. |
| „Speichern fehlgeschlagen … Dateirechte“ | Ordner `api/data/` beschreibbar machen (Teil 2, Schritt 3). |
| „Der Kalender wurde inzwischen von jemand anderem geändert“ | Zwei Personen haben gleichzeitig bearbeitet. Seite neu laden und die Änderung nochmal eintragen. |
| Passwort vergessen | In `api/config.php` ein neues setzen. |
| Alle Termine sind weg | Wurde `api/data/events.json` beim Hochladen überschrieben? Backup einspielen. Empfehlung: diese Datei gelegentlich herunterladen. |
