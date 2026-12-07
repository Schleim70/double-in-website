# Double In Website

## Struktur

- `index.html` ist die Startseite.
- `pages/` enthält die Unterseiten. Desktop- und Mobil-Layout befinden sich jeweils in derselben HTML-Datei.
- `css/` enthält Desktop- und Mobil-CSS; Media Queries wählen anhand der Fensterbreite das Layout.
- `js/site.js` enthält gemeinsame Interaktionen und den Component-Loader.
- `components/` enthält wiederverwendbare Sidebar-, Zurück-Button-, Mobile-Navigations- und Footer-Fragmente.
- `assets/images/` und `assets/vectors/` enthalten Medien.

## Kalender

Die Seite `pages/Infos.html` zeigt einen eigenen Kalender (`js/calendar.js`, `css/calendar.css`). Die Termine kommen von `api/events.php` (PHP, Speicherung in `api/data/events.json`). Bearbeitet werden sie auf `/admin/` (`admin/index.html`, `js/admin.js`, `css/admin.css`) mit einem gemeinsamen Passwort aus `api/config.php`. Einrichtung und Bedienung: [ANLEITUNG-KALENDER.md](ANLEITUNG-KALENDER.md). Vorschau mit Beispieltermine ohne Server: `pages/Infos.html?demo=1`.

Die Seiten behalten beim Wechsel zwischen Desktop- und Mobilbreite ihre URL. Die Fragmente werden per `fetch` geladen; für lokale Vorschau die Projektwurzel mit einem statischen Webserver öffnen.

## Lizenz

Alle Rechte vorbehalten. Die Nutzung ist ohne schriftliche Erlaubnis nicht gestattet, siehe [LICENSE](LICENSE).
