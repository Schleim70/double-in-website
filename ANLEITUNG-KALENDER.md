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

## Teil 2: Einrichtung auf dem Server (nur einmal, vom Webseiten-Betreuer)

Server: Linux-VPS mit nginx, Webseite in `/var/www/double-in`, Update wie bei den anderen Seiten per `git pull`.

1. **Programme installieren:** `sudo apt update && sudo apt install -y php-fpm rsync`
2. **Webseite veröffentlichen:** `cd ~/apps/double-in-website && git pull && bash deploy/publish.sh`
3. **nginx für PHP einrichten** (nur der Kalender nutzt PHP, alles andere wird gesperrt):
   `sudo cp deploy/nginx-php.conf /etc/nginx/snippets/double-in-php.conf`
   Dann in `/etc/nginx/sites-available/double-in.de` im Block mit `listen 443` unter `index index.html;` die Zeile `include snippets/double-in-php.conf;` einfügen.
   Prüfen und laden: `sudo nginx -t && sudo systemctl reload nginx`
4. **Speicherordner für die Termine** (außerhalb der Webseite, überlebt jedes Update):
   `sudo mkdir -p /var/www/double-in-data && sudo chown www-data:www-data /var/www/double-in-data && sudo chmod 750 /var/www/double-in-data`
5. **Passwort festlegen:** Datei `/var/www/double-in/api/config.php` anlegen (Vorlage: `api/config.example.php`) mit
   `ADMIN_PASSWORD` (mind. 10 Zeichen, ohne `'` und `\`) und `DATA_DIR = '/var/www/double-in-data'`.
   Danach: `sudo chgrp www-data /var/www/double-in/api/config.php && sudo chmod 640 /var/www/double-in/api/config.php`
6. **Testen:** `https://double-in.de/admin/` öffnen und anmelden. Außerdem müssen diese beiden Adressen **404** liefern: `/api/config.example.php` und `/api/data/events.seed.json`.

**Spätere Updates:** `cd ~/apps/double-in-website && git pull && bash deploy/publish.sh` – Passwort (`api/config.php`) und Termine (`/var/www/double-in-data`) werden nie angefasst.

**Sicherung der Termine:** `sudo cp /var/www/double-in-data/events.json ~/events-backup.json`

Sicherheit: Nach 5 falschen Passwörtern ist die Anmeldung 15 Minuten gesperrt. Die Seite läuft über `https://`, die Verbindung ist also verschlüsselt.

## Wenn etwas nicht klappt

| Problem | Lösung |
| --- | --- |
| „Die Verwaltung ist noch nicht eingerichtet“ | `api/config.php` fehlt oder das Passwort ist noch der Platzhalter / zu kurz. |
| „Die Verbindung zum Server hat nicht geklappt“ | Läuft PHP (Teil 2, Schritte 1 und 3)? Die Seite lässt sich nicht von der lokalen Festplatte öffnen, nur vom Server. |
| „Speichern fehlgeschlagen … Schreibrechte“ | Speicherordner prüfen (Teil 2, Schritt 4): muss `www-data` gehören. |
| „Der Kalender wurde inzwischen von jemand anderem geändert“ | Zwei Personen haben gleichzeitig bearbeitet. Seite neu laden und die Änderung nochmal eintragen. |
| Passwort vergessen | In `/var/www/double-in/api/config.php` ein neues setzen. |
| Alle Termine sind weg | Backup zurückkopieren: `/var/www/double-in-data/events.json`. |
