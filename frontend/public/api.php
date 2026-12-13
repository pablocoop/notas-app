<?php
/**
 * NotasDeNotas — API mínima para guardar y leer copias protegidas con contraseña, por usuario.
 *
 * - Los datos llegan YA CIFRADOS desde el navegador (AES-256-GCM); este servidor
 *   nunca ve los cursos ni las contraseñas.
 * - Cada usuario tiene su carpeta ~/notas-datos/usuarios/<id>/ (fuera de public_www),
 *   con <id> = huella del nombre: la carpeta no revela el nombre.
 * - Sin nombre de usuario se usa el usuario por defecto (USUARIO_POR_DEFECTO), que
 *   además lee los datos de versiones anteriores (~/notas-datos/ y data/ estático).
 * - Escribir exige un token derivado de la contraseña (PBKDF2 en el navegador, con el
 *   usuario en la sal); aquí solo se guarda su hash (password_hash).
 * - Solo el dueño crea usuarios (scripts/configurar-escritura.sh --nuevo-usuario):
 *   crea la carpeta y abre una ventana de 30 minutos para fijar la contraseña.
 *
 * Acciones (?usuario= opcional): GET estado · GET leer · POST guardar · GET id
 */
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: no-referrer');

const USUARIO_POR_DEFECTO = 'feña';
const MAX_BYTES = 1000000;       // 1 MB es de sobra para cientos de cursos
const HISTORIAL = 20;            // versiones anteriores que se conservan por usuario
const VENTANA_CONFIG = 1800;     // segundos para fijar la contraseña tras habilitar

function responder(int $codigo, array $datos): void
{
    http_response_code($codigo);
    echo json_encode($datos, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

/** Mismo criterio que el navegador: NFC, sin espacios a los lados, en minúsculas. */
function normalizarUsuario(string $u): string
{
    $u = trim($u);
    if (class_exists('Normalizer')) {
        $n = Normalizer::normalize($u, Normalizer::FORM_C);
        if (is_string($n)) $u = $n;
    }
    return function_exists('mb_strtolower') ? mb_strtolower($u, 'UTF-8') : strtolower($u);
}

function esSeedValida(mixed $s): bool
{
    if (!is_array($s)) return false;
    if (($s['app'] ?? null) !== 'notasdenotas' || ($s['tipo'] ?? null) !== 'seed-cifrada' || ($s['version'] ?? null) !== 1) return false;
    if (!is_string($s['creadoEn'] ?? null) || strlen($s['creadoEn']) > 40) return false;
    if (!is_string($s['datos'] ?? null) || !preg_match('/^[A-Za-z0-9+\/=]+$/', $s['datos'])) return false;
    if (!is_array($s['kdf'] ?? null) || !is_string($s['kdf']['sal'] ?? null) || !is_int($s['kdf']['iteraciones'] ?? null)) return false;
    if (!is_array($s['cifrado'] ?? null) || !is_string($s['cifrado']['iv'] ?? null)) return false;
    return !array_key_exists('cursos', $s); // nunca datos en claro
}

function primero(array $rutas): ?string
{
    foreach ($rutas as $r) if (@is_file($r) && @is_readable($r)) return $r;
    return null;
}

$base = getenv('NOTAS_DATOS') ?: dirname(__DIR__, 2) . '/notas-datos';
$usuario = normalizarUsuario((string) ($_GET['usuario'] ?? ''));
$defecto = normalizarUsuario(USUARIO_POR_DEFECTO);
if ($usuario === '') $usuario = $defecto;
if (!preg_match('/^[\p{L}\p{N}._-]{1,32}$/u', $usuario)) responder(400, ['error' => 'usuario']);
$porDefecto = $usuario === $defecto;
$id = substr(hash('sha256', 'notasdenotas:' . $usuario), 0, 24);
$dir = $base . '/usuarios/' . $id;

// El usuario por defecto también lee lo guardado antes de existir los usuarios.
// seed.base.enc.json: copia subida por el dueño (scripts), que PHP no reemplaza; la primera
// vez que se guarda desde la página se crea seed.enc.json, que tiene prioridad.
$fuentesSeed = [$dir . '/seed.enc.json', $dir . '/seed.base.enc.json'];
$fuentesHash = [$dir . '/escritura.hash'];
if ($porDefecto) {
    $fuentesSeed[] = $base . '/seed.enc.json';
    $fuentesSeed[] = __DIR__ . '/data/seed.enc.json';
    $fuentesHash[] = $base . '/escritura.hash';
}
$seedActual = primero($fuentesSeed);
$hashActual = primero($fuentesHash);

$accesible = @is_dir($dir) && @is_readable($dir);
$escribible = $accesible && @is_writable($dir);
$configurado = $hashActual !== null;
$configurable = $escribible && !$configurado && @is_file($dir . '/CONFIGURAR')
    && (time() - (int) @filemtime($dir . '/CONFIGURAR')) < VENTANA_CONFIG;
$accion = $_GET['accion'] ?? 'estado';

if ($accion === 'id') responder(200, ['id' => $id]);

if ($accion === 'estado') {
    responder(200, [
        'app' => 'notasdenotas',
        'api' => 2,
        'porDefecto' => $porDefecto,
        'hayDatos' => $seedActual !== null,
        'escritura' => $escribible && ($configurado || $configurable),
        'configurable' => $configurable,
    ]);
}

if ($accion === 'leer') {
    if ($seedActual === null) responder(404, ['error' => 'sin-datos']);
    $contenido = @file_get_contents($seedActual);
    if ($contenido === false) responder(500, ['error' => 'lectura']);
    http_response_code(200);
    echo $contenido;
    exit;
}

if ($accion !== 'guardar') responder(400, ['error' => 'accion']);
if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') responder(405, ['error' => 'metodo']);
if (!$escribible || (!$configurado && !$configurable)) responder(403, ['error' => 'escritura-deshabilitada']);

$cuerpo = file_get_contents('php://input', false, null, 0, MAX_BYTES + 1);
if ($cuerpo === false || strlen($cuerpo) > MAX_BYTES) responder(413, ['error' => 'muy-grande']);
$req = json_decode($cuerpo, true);
$token = $req['token'] ?? null;
$seed = $req['seed'] ?? null;
$baseVersion = $req['base'] ?? null;
if (!is_string($token) || strlen($token) < 40 || strlen($token) > 100) responder(400, ['error' => 'token']);
if (!esSeedValida($seed)) responder(400, ['error' => 'formato']);
if ($baseVersion !== null && !is_string($baseVersion)) responder(400, ['error' => 'base']);

// Un guardado a la vez por usuario.
$candado = @fopen($dir . '/.candado', 'c');
if ($candado === false || !flock($candado, LOCK_EX)) responder(500, ['error' => 'candado']);

$hashPropio = $dir . '/escritura.hash';
if ($configurado) {
    $hash = trim((string) @file_get_contents($hashActual));
    if ($hash === '' || !password_verify($token, $hash)) {
        sleep(1); // frena intentos repetidos
        responder(403, ['error' => 'clave-incorrecta']);
    }
    // Contraseña registrada antes de existir los usuarios: pasa a la carpeta del usuario.
    if ($hashActual !== $hashPropio) @file_put_contents($hashPropio, $hash, LOCK_EX);
} else {
    // Primera configuración (solo dentro de la ventana abierta por el dueño).
    if (@file_put_contents($hashPropio, password_hash($token, PASSWORD_DEFAULT), LOCK_EX) === false) responder(500, ['error' => 'escritura']);
    @unlink($dir . '/CONFIGURAR');
}

if ($seedActual !== null) {
    $actual = json_decode((string) @file_get_contents($seedActual), true);
    $versionActual = is_array($actual) ? ($actual['creadoEn'] ?? null) : null;
    // Si otro dispositivo guardó una versión que este no conoce, no se pisa.
    // (En la configuración inicial se permite reemplazar: la anterior queda en el historial.)
    if ($configurado && $versionActual !== null && $versionActual !== $baseVersion) {
        responder(409, ['error' => 'conflicto', 'version' => $versionActual]);
    }
    $carpetaHist = $dir . '/historial';
    if (!@is_dir($carpetaHist)) @mkdir($carpetaHist, 0770);
    @copy($seedActual, $carpetaHist . '/' . gmdate('Ymd\THis\Z') . '-' . bin2hex(random_bytes(3)) . '.enc.json');
    $anteriores = glob($carpetaHist . '/*.enc.json') ?: [];
    sort($anteriores);
    foreach (array_slice($anteriores, 0, max(0, count($anteriores) - HISTORIAL)) as $viejo) @unlink($viejo);
}

$destino = $dir . '/seed.enc.json';
$temporal = $destino . '.tmp-' . bin2hex(random_bytes(4));
if (@file_put_contents($temporal, json_encode($seed, JSON_UNESCAPED_SLASHES)) === false || !@rename($temporal, $destino)) {
    @unlink($temporal);
    responder(500, ['error' => 'escritura']);
}
responder(200, ['ok' => true, 'version' => $seed['creadoEn']]);
