<?php
/**
 * Restaurant Nouran — shared booking server (PHP 7.4+ / 8, no database needed).
 * Every booking made on the website, from any phone or computer, is saved here,
 * in data/store.php, and appears in the staff area.
 */
declare(strict_types=1);
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

const DEFAULT_PASSWORD = 'Nour2026!';
const CAPACITY_PER_SLOT = 40;
const MAX_GUESTS = 30;
const MAX_DAYS_AHEAD = 60;
const SLOTS = ['12:00','12:30','13:00','13:30','14:00','14:30','15:00','15:30','18:30','19:00','19:30','20:00','20:30','21:00','21:30','22:00','22:30'];
const STATUSES = ['Pending','Confirmed','Completed','Cancelled'];
const TOKEN_TTL = 43200; // 12 hours

$DIR  = __DIR__ . '/data';
$FILE = $DIR . '/store.php'; // .php + exit guard: the file can never be downloaded
const GUARD = "<?php http_response_code(403); exit; ?>\n";

function out($data, int $code = 200): void { http_response_code($code); echo json_encode($data, JSON_UNESCAPED_UNICODE); exit; }
function fail(string $msg, int $code = 400): void { out(['ok' => false, 'error' => $msg], $code); }
function body(): array { $j = json_decode((string)file_get_contents('php://input'), true); return is_array($j) ? $j : []; }
function str($v, int $max): string { $s = trim(preg_replace('/\s+/u', ' ', (string)$v)); return mb_substr($s, 0, $max); }

/** Open the store with an exclusive lock, run $fn, save if it returns true. */
function store(callable $fn) {
  global $DIR, $FILE;
  if (!is_dir($DIR) && !@mkdir($DIR, 0775, true)) fail('The data folder cannot be created. Make the "data" folder writable.', 500);
  $fh = @fopen($FILE, 'c+');
  if (!$fh) fail('data/store.php cannot be written. Make the "data" folder writable (permissions 775).', 500);
  flock($fh, LOCK_EX);
  $raw = stream_get_contents($fh);
  $db = $raw ? json_decode(substr($raw, strlen(GUARD)), true) : null;
  if (!is_array($db)) $db = ['menu' => null, 'reservations' => [], 'pass' => password_hash(DEFAULT_PASSWORD, PASSWORD_DEFAULT), 'tokens' => []];
  $now = time();
  $db['tokens'] = array_filter($db['tokens'] ?? [], fn($exp) => $exp > $now);
  $res = null; $save = $fn($db, $res);
  if ($save || $raw === '' || $raw === false) { ftruncate($fh, 0); rewind($fh); fwrite($fh, GUARD . json_encode($db, JSON_UNESCAPED_UNICODE)); fflush($fh); }
  flock($fh, LOCK_UN); fclose($fh);
  return $res;
}
function token(): string { return (string)($_SERVER['HTTP_X_NOURAN_TOKEN'] ?? ''); }
function authed(array $db): bool { $t = token(); return $t !== '' && isset($db['tokens'][hash('sha256', $t)]); }
function needAuth(array $db): void { if (!authed($db)) fail('Session expired. Please sign in again.', 401); }

function cleanMenu($m): array {
  $out = [];
  foreach ((array)$m as $d) {
    if (!is_array($d) || empty($d['name'])) continue;
    $out[] = ['id' => str($d['id'] ?? uniqid('m'), 40), 'cat' => str($d['cat'] ?? 'Menu', 60), 'name' => str($d['name'], 120),
              'desc' => str($d['desc'] ?? '', 300), 'price' => round(max(0, (float)($d['price'] ?? 0)), 3), 'on' => ($d['on'] ?? true) !== false];
  }
  return $out;
}
function cleanRes(array $r): array {
  $order = [];
  foreach ((array)($r['order'] ?? []) as $o) if (is_array($o) && !empty($o['name']))
    $order[] = ['id' => str($o['id'] ?? '', 40), 'name' => str($o['name'], 120), 'price' => round((float)($o['price'] ?? 0), 3), 'qty' => max(1, min(99, (int)($o['qty'] ?? 1)))];
  $billed = $r['billed'] ?? null;
  return [
    'id' => str($r['id'] ?? '', 20), 'name' => str($r['name'] ?? '', 100), 'phone' => str($r['phone'] ?? '', 30),
    'date' => preg_match('/^\d{4}-\d{2}-\d{2}$/', (string)($r['date'] ?? '')) ? $r['date'] : date('Y-m-d'),
    'time' => preg_match('/^\d{2}:\d{2}$/', (string)($r['time'] ?? '')) ? $r['time'] : '12:00',
    'guests' => max(1, min(200, (int)($r['guests'] ?? 1))), 'notes' => str($r['notes'] ?? '', 500), 'order' => $order,
    'total' => round((float)($r['total'] ?? 0), 3), 'billed' => ($billed === null || $billed === '') ? null : round(max(0, (float)$billed), 3),
    'status' => in_array($r['status'] ?? '', STATUSES, true) ? $r['status'] : 'Pending',
    'created' => str($r['created'] ?? gmdate('c'), 40), 'demo' => !empty($r['demo'])
  ];
}
function newId(array $db): string {
  $ids = array_column($db['reservations'], 'id');
  do { $id = 'NR-'; for ($i = 0; $i < 5; $i++) $id .= 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[random_int(0, 31)]; } while (in_array($id, $ids, true));
  return $id;
}
function covers(array $db, string $date): array {
  $o = [];
  foreach ($db['reservations'] as $r) if ($r['date'] === $date && $r['status'] !== 'Cancelled') $o[$r['time']] = ($o[$r['time']] ?? 0) + (int)$r['guests'];
  return $o;
}

$a = $_GET['a'] ?? '';
$post = $_SERVER['REQUEST_METHOD'] === 'POST';

switch ($a) {
  case 'ping':
    store(function (&$db) { return false; });
    out(['ok' => true, 'app' => 'nouran']);

  case 'public': // menu + booked covers for the coming days (no personal data)
    out(store(function (&$db, &$res) {
      $from = date('Y-m-d'); $to = date('Y-m-d', strtotime('+' . MAX_DAYS_AHEAD . ' days')); $booked = [];
      foreach ($db['reservations'] as $r) if ($r['date'] >= $from && $r['date'] <= $to && $r['status'] !== 'Cancelled')
        $booked[$r['date']][$r['time']] = ($booked[$r['date']][$r['time']] ?? 0) + (int)$r['guests'];
      $res = ['ok' => true, 'menu' => $db['menu'], 'booked' => $booked]; return false;
    }));

  case 'book':
    if (!$post) fail('POST required', 405);
    $b = body();
    if (!empty($b['website'])) out(['ok' => true, 'id' => 'NR-OK']); // honeypot
    $name = str($b['name'] ?? '', 100); $phone = str($b['phone'] ?? '', 30);
    $date = (string)($b['date'] ?? ''); $time = (string)($b['time'] ?? ''); $guests = (int)($b['guests'] ?? 0);
    if (mb_strlen($name) < 2) fail('Please enter your name.');
    if (strlen(preg_replace('/\D/', '', $phone)) < 8) fail('Please enter a valid phone number.');
    if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $date) || $date < date('Y-m-d') || $date > date('Y-m-d', strtotime('+' . MAX_DAYS_AHEAD . ' days'))) fail('Please choose a valid date.');
    if (!in_array($time, SLOTS, true)) fail('Please choose a time.');
    if ($guests < 1 || $guests > MAX_GUESTS) fail('For groups over ' . MAX_GUESTS . ' guests, please call us.');
    out(store(function (&$db, &$res) use ($b, $name, $phone, $date, $time, $guests) {
      $left = CAPACITY_PER_SLOT - (covers($db, $date)[$time] ?? 0);
      if ($guests > $left) { $res = ['ok' => false, 'error' => $left > 0 ? "Only $left places left at $time. Please choose another time." : "$time is full. Please choose another time."]; return false; }
      $menu = []; foreach (($db['menu'] ?? $b['menuFallback'] ?? []) ?: [] as $d) $menu[$d['id']] = $d;
      $order = []; $total = 0;
      foreach ((array)($b['order'] ?? []) as $o) {
        $d = $menu[$o['id'] ?? ''] ?? null; $q = max(0, min(99, (int)($o['qty'] ?? 0)));
        if (!$d || !$q || (isset($d['on']) && $d['on'] === false)) continue;
        $p = round((float)$d['price'], 3); $order[] = ['id' => $d['id'], 'name' => str($d['name'], 120), 'price' => $p, 'qty' => $q]; $total += $p * $q;
      }
      $r = cleanRes(['id' => newId($db), 'name' => $name, 'phone' => $phone, 'date' => $date, 'time' => $time, 'guests' => $guests,
        'notes' => $b['notes'] ?? '', 'order' => $order, 'total' => $total, 'status' => 'Pending', 'created' => gmdate('c')]);
      array_unshift($db['reservations'], $r);
      $res = ['ok' => true, 'id' => $r['id'], 'total' => $r['total']]; return true;
    }));

  case 'login':
    if (!$post) fail('POST required', 405);
    usleep(300000);
    $pw = (string)(body()['password'] ?? '');
    out(store(function (&$db, &$res) use ($pw) {
      if (!password_verify($pw, $db['pass'])) { $res = ['ok' => false, 'error' => 'Incorrect password.']; return false; }
      $t = bin2hex(random_bytes(24)); $db['tokens'][hash('sha256', $t)] = time() + TOKEN_TTL;
      $res = ['ok' => true, 'token' => $t]; return true;
    }));

  case 'logout':
    store(function (&$db) { unset($db['tokens'][hash('sha256', token())]); return true; });
    out(['ok' => true]);

  case 'all':
    out(store(function (&$db, &$res) { needAuth($db); $res = ['ok' => true, 'menu' => $db['menu'], 'reservations' => $db['reservations']]; return false; }));

  case 'op': // staff changes, one at a time so no booking is ever overwritten
    if (!$post) fail('POST required', 405);
    $b = body();
    out(store(function (&$db, &$res) use ($b) {
      needAuth($db);
      switch ($b['op'] ?? '') {
        case 'update':
          foreach ($db['reservations'] as &$r) if ($r['id'] === ($b['id'] ?? '')) $r = cleanRes(array_merge($r, array_intersect_key((array)$b['patch'], array_flip(['status','billed','notes']))));
          unset($r); break;
        case 'delete': $db['reservations'] = array_values(array_filter($db['reservations'], fn($r) => $r['id'] !== ($b['id'] ?? ''))); break;
        case 'add': $r = cleanRes((array)$b['res']); $r['id'] = newId($db); array_unshift($db['reservations'], $r); break;
        case 'replace': $db['reservations'] = array_map('cleanRes', array_filter((array)$b['reservations'], 'is_array')); break;
        case 'append': foreach ((array)$b['reservations'] as $r) if (is_array($r)) { $r = cleanRes($r); $r['id'] = newId($db); $db['reservations'][] = $r; } break;
        case 'menu': $db['menu'] = cleanMenu($b['menu'] ?? []); break;
        case 'password':
          if (!password_verify((string)($b['cur'] ?? ''), $db['pass'])) { $res = ['ok' => false, 'error' => 'Current password is incorrect.']; return false; }
          if (strlen((string)($b['new'] ?? '')) < 8) { $res = ['ok' => false, 'error' => 'The new password must have at least 8 characters.']; return false; }
          $db['pass'] = password_hash((string)$b['new'], PASSWORD_DEFAULT); break;
        default: $res = ['ok' => false, 'error' => 'Unknown operation']; return false;
      }
      $res = ['ok' => true, 'menu' => $db['menu'], 'reservations' => $db['reservations']]; return true;
    }));

  default: fail('Unknown action', 404);
}
