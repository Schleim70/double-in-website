<?php
declare(strict_types=1);

// Schnittstelle des Kalenders.
//   GET  api/events.php                 -> alle Termine (öffentlich, für die Webseite)
//   GET  api/events.php?action=me       -> Login-Status (für die Admin-Seite)
//   POST api/events.php  {action:login|logout|save}  -> nur für die Admin-Seite

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

const MAX_EVENTS = 1000;
const MAX_FAILED_LOGINS = 5;
const LOCK_SECONDS = 900;

// Einstellungen (Passwort, optional Speicherort) – Datei liegt nur auf dem Server
$configFile = __DIR__ . '/config.php';
if (is_file($configFile)) require $configFile;

// Speicherort der Termine: standardmäßig api/data. Besser außerhalb der Webseite
// (DATA_DIR in config.php), dann überlebt er jedes Update und ist nie direkt abrufbar.
$dataDir = defined('DATA_DIR') && DATA_DIR !== '' ? rtrim((string) DATA_DIR, '/') : __DIR__ . '/data';
$eventsFile = $dataDir . '/events.json';
$attemptsFile = $dataDir . '/attempts.json';

function respond(int $status, array $payload): never
{
    http_response_code($status);
    echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function read_json_file(string $path, array $default): array
{
    if (!is_file($path)) return $default;
    $data = json_decode((string) file_get_contents($path), true);
    return is_array($data) ? $data : $default;
}

function client_key(): string
{
    return hash('sha256', ($_SERVER['REMOTE_ADDR'] ?? 'unknown'));
}

function start_session(): void
{
    $secure = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off');
    session_name('doublein_admin');
    session_set_cookie_params([
        'lifetime' => 0,
        'path' => '/',
        'secure' => $secure,
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
    session_start();
    // Anmeldung läuft nach 8 Stunden ohne Aktivität ab.
    if (!empty($_SESSION['auth']) && time() - ($_SESSION['seen'] ?? 0) > 8 * 3600) {
        $_SESSION = [];
    }
    if (!empty($_SESSION['auth'])) $_SESSION['seen'] = time();
    if (empty($_SESSION['csrf'])) $_SESSION['csrf'] = bin2hex(random_bytes(16));
}

function is_date(mixed $v): bool
{
    if (!is_string($v) || !preg_match('/^(\d{4})-(\d{2})-(\d{2})$/', $v, $m)) return false;
    return checkdate((int) $m[2], (int) $m[3], (int) $m[1]) && (int) $m[1] >= 2000 && (int) $m[1] <= 2100;
}

function is_time(mixed $v): bool
{
    return is_string($v) && (bool) preg_match('/^([01]\d|2[0-3]):[0-5]\d$/', $v);
}

function clean_text(mixed $v, int $max): string
{
    $s = is_string($v) ? trim(str_replace("\r\n", "\n", $v)) : '';
    // Steuerzeichen entfernen (Zeilenumbruch bleibt erlaubt)
    $s = preg_replace('/[^\P{C}\n]/u', '', $s) ?? '';
    return mb_substr($s, 0, $max);
}

/** Prüft einen Termin; gibt den bereinigten Termin zurück oder wirft eine Meldung für die Eltern. */
function sanitize_event(mixed $e, int $index): array
{
    $label = 'Termin ' . ($index + 1);
    if (!is_array($e)) throw new InvalidArgumentException("$label ist ungültig.");
    $title = clean_text($e['title'] ?? '', 120);
    if ($title === '') throw new InvalidArgumentException("$label: Bitte einen Titel eingeben.");
    if (!is_date($e['date'] ?? null)) throw new InvalidArgumentException("„{$title}“: Bitte ein gültiges Datum wählen.");
    $date = $e['date'];
    $endDate = $e['endDate'] ?? '';
    if ($endDate === '' || $endDate === null) {
        $endDate = '';
    } elseif (!is_date($endDate) || $endDate < $date) {
        throw new InvalidArgumentException("„{$title}“: Das Enddatum darf nicht vor dem Datum liegen.");
    }
    $allDay = !empty($e['allDay']);
    $start = '';
    $end = '';
    if (!$allDay) {
        if (!is_time($e['start'] ?? null)) throw new InvalidArgumentException("„{$title}“: Bitte eine Uhrzeit eingeben (oder „Ganztägig“ ankreuzen).");
        $start = $e['start'];
        $end = ($e['end'] ?? '') === '' ? '' : $e['end'];
        if ($end !== '' && !is_time($end)) throw new InvalidArgumentException("„{$title}“: Die Endzeit ist ungültig.");
    }
    $repeat = ($e['repeat'] ?? 'none') === 'weekly' ? 'weekly' : 'none';
    $until = '';
    if ($repeat === 'weekly') {
        $until = $e['until'] ?? '';
        if ($until === '' || $until === null) {
            $until = '';
        } elseif (!is_date($until) || $until < $date) {
            throw new InvalidArgumentException("„{$title}“: „Wiederholen bis“ darf nicht vor dem Datum liegen.");
        }
    }
    $id = is_string($e['id'] ?? null) && preg_match('/^[a-z0-9]{6,32}$/', $e['id']) ? $e['id'] : bin2hex(random_bytes(6));
    return [
        'id' => $id,
        'title' => $title,
        'date' => $date,
        'endDate' => $endDate,
        'allDay' => $allDay,
        'start' => $start,
        'end' => $end,
        'description' => clean_text($e['description'] ?? '', 2000),
        'repeat' => $repeat,
        'until' => $until,
    ];
}

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
// Solange noch nie gespeichert wurde, werden die mitgelieferten Start-Termine gezeigt.
$seedFile = __DIR__ . '/data/events.seed.json';
$store = is_file($eventsFile) ? read_json_file($eventsFile, ['rev' => 0, 'events' => []]) : read_json_file($seedFile, ['rev' => 0, 'events' => []]);
$events = is_array($store['events'] ?? null) ? $store['events'] : [];
$rev = (int) ($store['rev'] ?? 0);

if ($method === 'GET' && ($_GET['action'] ?? '') === '') {
    respond(200, ['rev' => $rev, 'events' => $events]);
}

// ---- ab hier: Admin-Funktionen ----
$password = defined('ADMIN_PASSWORD') ? (string) ADMIN_PASSWORD : '';
$configured = strlen($password) >= 10 && $password !== 'HIER-EIN-EIGENES-PASSWORT';

start_session();

if ($method === 'GET' && ($_GET['action'] ?? '') === 'me') {
    $loggedIn = !empty($_SESSION['auth']);
    respond(200, ['configured' => $configured, 'loggedIn' => $loggedIn, 'csrf' => $_SESSION['csrf'], 'rev' => $rev, 'events' => $loggedIn ? $events : []]);
}

if ($method !== 'POST') respond(405, ['error' => 'Nicht erlaubt.']);

$body = json_decode((string) file_get_contents('php://input'), true);
if (!is_array($body)) respond(400, ['error' => 'Ungültige Anfrage.']);
$action = $body['action'] ?? '';

if ($action === 'login') {
    if (!$configured) respond(503, ['error' => 'Die Verwaltung ist noch nicht eingerichtet (siehe Anleitung).']);
    $attempts = read_json_file($attemptsFile, []);
    $key = client_key();
    $now = time();
    $recent = array_values(array_filter($attempts[$key] ?? [], fn($t) => is_int($t) && $now - $t < LOCK_SECONDS));
    if (count($recent) >= MAX_FAILED_LOGINS) {
        respond(429, ['error' => 'Zu viele Versuche. Bitte in 15 Minuten noch einmal probieren.']);
    }
    $given = is_string($body['password'] ?? null) ? $body['password'] : '';
    if (hash_equals($password, $given)) {
        unset($attempts[$key]);
        if (is_dir($dataDir)) @file_put_contents($attemptsFile, json_encode($attempts), LOCK_EX);
        session_regenerate_id(true);
        $_SESSION['auth'] = true;
        $_SESSION['seen'] = $now;
        $_SESSION['csrf'] = bin2hex(random_bytes(16));
        respond(200, ['loggedIn' => true, 'csrf' => $_SESSION['csrf'], 'rev' => $rev, 'events' => $events]);
    }
    $recent[] = $now;
    $attempts[$key] = $recent;
    foreach ($attempts as $k => $times) { // alte Einträge aufräumen
        if ($k !== $key && (!is_array($times) || $now - (int) end($times) > LOCK_SECONDS)) unset($attempts[$k]);
    }
    if (is_dir($dataDir)) @file_put_contents($attemptsFile, json_encode($attempts), LOCK_EX);
    sleep(1);
    respond(401, ['error' => 'Das Passwort stimmt nicht.']);
}

if (empty($_SESSION['auth'])) respond(401, ['error' => 'Bitte zuerst anmelden.', 'loggedIn' => false]);

$token = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '';
if (!is_string($token) || !hash_equals($_SESSION['csrf'], $token)) respond(403, ['error' => 'Sicherheitsprüfung fehlgeschlagen. Bitte Seite neu laden.']);

if ($action === 'logout') {
    $_SESSION = [];
    session_destroy();
    respond(200, ['loggedIn' => false]);
}

if ($action === 'save') {
    $incoming = $body['events'] ?? null;
    if (!is_array($incoming) || count($incoming) > MAX_EVENTS) respond(400, ['error' => 'Ungültige Terminliste.']);
    $clean = [];
    $ids = [];
    try {
        foreach (array_values($incoming) as $i => $e) {
            $c = sanitize_event($e, $i);
            if (isset($ids[$c['id']])) $c['id'] = bin2hex(random_bytes(6));
            $ids[$c['id']] = true;
            $clean[] = $c;
        }
    } catch (InvalidArgumentException $ex) {
        respond(422, ['error' => $ex->getMessage()]);
    }

    if (!is_dir($dataDir) && !@mkdir($dataDir, 0755, true)) respond(500, ['error' => 'Der Speicherordner für die Termine fehlt und konnte nicht angelegt werden.']);
    $lock = @fopen($dataDir . '/.lock', 'c');
    if (!$lock || !flock($lock, LOCK_EX)) respond(500, ['error' => 'Speichern gerade nicht möglich. Bitte noch einmal versuchen.']);
    $current = is_file($eventsFile) ? read_json_file($eventsFile, ['rev' => 0, 'events' => []]) : read_json_file($seedFile, ['rev' => 0, 'events' => []]);
    if ((int) ($body['rev'] ?? -1) !== (int) ($current['rev'] ?? 0)) {
        flock($lock, LOCK_UN);
        respond(409, ['error' => 'Der Kalender wurde inzwischen von jemand anderem geändert. Bitte die Seite neu laden.']);
    }
    $newRev = (int) ($current['rev'] ?? 0) + 1;
    $json = json_encode(['rev' => $newRev, 'events' => $clean], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT);
    $tmp = $eventsFile . '.tmp';
    $ok = file_put_contents($tmp, $json, LOCK_EX) !== false && rename($tmp, $eventsFile);
    flock($lock, LOCK_UN);
    if (!$ok) respond(500, ['error' => 'Speichern fehlgeschlagen. Bitte Schreibrechte des Speicherordners prüfen.']);
    respond(200, ['rev' => $newRev, 'events' => $clean]);
}

respond(400, ['error' => 'Unbekannte Aktion.']);
