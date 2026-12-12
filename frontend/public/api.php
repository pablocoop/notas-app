<?php
/**
 * NotasDeNotas — API mínima para guardar y leer la copia protegida con contraseña.
 *
 * - Los datos llegan YA CIFRADOS desde el navegador (AES-256-GCM); este servidor
 *   nunca ve los cursos ni la contraseña.
 * - Se guardan fuera de public_www, en ~/notas-datos (no se sirven directamente).
 * - Escribir exige un token derivado de la contraseña en el navegador (PBKDF2);
 *   aquí solo se guarda su hash (password_hash).
 * - La escritura está apagada hasta que el dueño la habilita con
 *   scripts/configurar-escritura.sh (crea ~/notas-datos con permisos para www-data
 *   y abre una ventana de 30 minutos para fijar la contraseña).
 *
 * Acciones: GET ?accion=estado · GET ?accion=leer · POST ?accion=guardar
 */
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: no-referrer');

const MAX_BYTES = 1000000;       // 1 MB es de sobra para cientos de cursos
const HISTORIAL = 20;            // versiones anteriores que se conservan
const VENTANA_CONFIG = 1800;     // segundos para fijar la contraseña tras configurar

$dir = getenv('NOTAS_DATOS') ?: dirname(__DIR__, 2) . '/notas-datos';
$archivoSeed = $dir . '/seed.enc.json';
$archivoHash = $dir . '/escritura.hash';
$marcaConfig = $dir . '/CONFIGURAR';

function responder(int $codigo, array $datos): void
{
    http_response_code($codigo);
    echo json_encode($datos, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function esSeedValida(mixed $s): bool
{
    if (!is_array($s)) return false;
    if (($s['app'] ?? null) !== 'notasdenotas' || ($s['tipo'] ?? null) !== 'seed-cifrada' || ($s['version'] ?? null) !== 1) return false;
    if (!is_string($s['creadoEn'] ?? null) || strlen($s['creadoEn']) > 40) return false;
    if (!is_string($s['datos'] ?? null) || !preg_match('/^[A-Za-z0-9+\/=]+$/', $s['datos'])) return false;
    if (!is_array($s['kdf'] ?? null) || !is_string($s['kdf']['sal'] ?? null) || !is_int($s['kdf']['iteraciones'] ?? null)) return false;
    if (!is_array($s['cifrado'] ?? null) || !is_string($s['cifrado']['iv'] ?? null)) return false;
    // Nunca aceptar datos en claro.
    return !array_key_exists('cursos', $s);
}

$accesible = @is_dir($dir) && @is_readable($dir);
$escribible = $accesible && @is_writable($dir);
$configurado = $accesible && @is_file($archivoHash);
$configurable = $escribible && !$configurado && @is_file($marcaConfig)
    && (time() - (int) @filemtime($marcaConfig)) < VENTANA_CONFIG;
$accion = $_GET['accion'] ?? 'estado';

if ($accion === 'estado') {
    responder(200, [
        'app' => 'notasdenotas',
        'api' => 1,
        'hayDatos' => $accesible && @is_file($archivoSeed),
        'escritura' => $escribible && ($configurado || $configurable),
        'configurable' => $configurable,
    ]);
}

if ($accion === 'leer') {
    if (!$accesible || !@is_file($archivoSeed)) responder(404, ['error' => 'sin-datos']);
    $contenido = @file_get_contents($archivoSeed);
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
$base = $req['base'] ?? null;
if (!is_string($token) || strlen($token) < 40 || strlen($token) > 100) responder(400, ['error' => 'token']);
if (!esSeedValida($seed)) responder(400, ['error' => 'formato']);
if ($base !== null && !is_string($base)) responder(400, ['error' => 'base']);

// Un guardado a la vez.
$candado = @fopen($dir . '/.candado', 'c');
if ($candado === false || !flock($candado, LOCK_EX)) responder(500, ['error' => 'candado']);

if ($configurado) {
    $hash = trim((string) @file_get_contents($archivoHash));
    if ($hash === '' || !password_verify($token, $hash)) {
        sleep(1); // frena intentos repetidos
        responder(403, ['error' => 'clave-incorrecta']);
    }
} else {
    // Primera configuración (solo dentro de la ventana abierta por el dueño).
    if (@file_put_contents($archivoHash, password_hash($token, PASSWORD_DEFAULT), LOCK_EX) === false) responder(500, ['error' => 'escritura']);
    @unlink($marcaConfig);
}

if (@is_file($archivoSeed)) {
    $actual = json_decode((string) @file_get_contents($archivoSeed), true);
    $versionActual = is_array($actual) ? ($actual['creadoEn'] ?? null) : null;
    // Si alguien guardó otra versión después de la que este dispositivo conoce, no se pisa.
    // (En la configuración inicial se permite reemplazar: la anterior queda en el historial.)
    if ($configurado && $versionActual !== null && $versionActual !== $base) {
        responder(409, ['error' => 'conflicto', 'version' => $versionActual]);
    }
    $carpetaHist = $dir . '/historial';
    if (!@is_dir($carpetaHist)) @mkdir($carpetaHist, 0770);
    @copy($archivoSeed, $carpetaHist . '/' . gmdate('Ymd\THis\Z') . '-' . bin2hex(random_bytes(3)) . '.enc.json');
    $anteriores = glob($carpetaHist . '/*.enc.json') ?: [];
    sort($anteriores);
    foreach (array_slice($anteriores, 0, max(0, count($anteriores) - HISTORIAL)) as $viejo) @unlink($viejo);
}

$temporal = $archivoSeed . '.tmp-' . bin2hex(random_bytes(4));
if (@file_put_contents($temporal, json_encode($seed, JSON_UNESCAPED_SLASHES)) === false || !@rename($temporal, $archivoSeed)) {
    @unlink($temporal);
    responder(500, ['error' => 'escritura']);
}
responder(200, ['ok' => true, 'version' => $seed['creadoEn']]);
