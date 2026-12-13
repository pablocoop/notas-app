// Datos en el servidor por usuario: leer, guardar y «mantener la sesión».
//
// - Si el servidor ejecuta api.php, se lee y guarda a través de ella (datos fuera de
//   public_www, una carpeta por usuario). Si no, el usuario por defecto lee el archivo
//   estático ./data/seed.enc.json.
// - Usuario vacío = usuario por defecto (lo define el servidor; la página no conoce su nombre).
// - La sesión es la llave derivada de la contraseña (más el usuario). Vive en memoria y,
//   si se pide, en IndexedDB como llave NO exportable: ni esta página ni otra del dominio
//   pueden leer la contraseña ni la llave.

import { ErrorSeed, cifrarSeed, descifrarSeed, esSeedCifrada, llaveBase, tokenEscritura, type SeedCifrada } from './cifrado'

const URL_API = './api.php'
const URL_ESTATICA = './data/seed.enc.json'

/** Usuario normalizado (NFC, minúsculas, sin espacios a los lados); null = por defecto. */
export function normalizarUsuario(texto: string): string | null {
  const u = texto.normalize('NFC').trim().toLowerCase()
  return u === '' ? null : u
}

export function usuarioValido(u: string | null): boolean {
  return u === null || /^[\p{L}\p{N}._-]{1,32}$/u.test(u)
}

const conUsuario = (accion: string, usuario: string | null) =>
  `${URL_API}?accion=${accion}${usuario ? `&usuario=${encodeURIComponent(usuario)}` : ''}`

// ---------------------------------------------------------------- servidor

export interface EstadoServidor {
  /** El servidor ejecuta api.php. */
  api: boolean
  /** El usuario consultado es el usuario por defecto. */
  porDefecto: boolean
  hayDatos: boolean
  /** Se puede guardar (configurado, o dentro de la ventana abierta por el dueño). */
  escritura: boolean
  /** Aún no tiene contraseña y el dueño abrió la ventana para fijarla. */
  configurable: boolean
}

async function leerJson(res: Response): Promise<unknown> {
  try {
    return await res.json()
  } catch {
    return null
  }
}

async function hayEstatico(): Promise<boolean> {
  try {
    return (await fetch(URL_ESTATICA, { method: 'HEAD', cache: 'no-store' })).ok
  } catch {
    return false
  }
}

export async function estadoServidor(usuario: string | null = null): Promise<EstadoServidor> {
  try {
    const res = await fetch(conUsuario('estado', usuario), { cache: 'no-store' })
    const d = (await leerJson(res)) as (Partial<EstadoServidor> & { app?: string }) | null
    if (res.ok && d?.app === 'notasdenotas') {
      const porDefecto = d.porDefecto ?? usuario === null
      // El usuario por defecto puede tener una copia publicada como archivo estático.
      const hayDatos = !!d.hayDatos || (porDefecto && (await hayEstatico()))
      return { api: true, porDefecto, hayDatos, escritura: !!d.escritura, configurable: !!d.configurable }
    }
  } catch {
    /* sin API */
  }
  // Sin API solo existe el usuario por defecto, con el archivo estático.
  return { api: false, porDefecto: usuario === null, hayDatos: usuario === null && (await hayEstatico()), escritura: false, configurable: false }
}

/** Descarga la copia protegida del usuario (vía API o, para el usuario por defecto, archivo estático). */
export async function descargarDatosServidor(usuario: string | null): Promise<SeedCifrada> {
  const intentos = usuario === null ? [conUsuario('leer', null), URL_ESTATICA] : [conUsuario('leer', usuario)]
  let alcanzado = false
  for (const url of intentos) {
    try {
      const res = await fetch(url, { cache: 'no-store' })
      alcanzado = true
      if (!res.ok) continue
      const d = await leerJson(res)
      if (esSeedCifrada(d)) return d
    } catch {
      /* probar el siguiente */
    }
  }
  if (!alcanzado) throw new ErrorSeed('servidor', 'No se pudo conectar con el servidor.')
  throw new ErrorSeed('sin-datos', 'No hay datos guardados para ese usuario.')
}

/** Usuario efectivo: null si es el por defecto (escrito o vacío). */
async function resolverUsuario(texto: string): Promise<{ usuario: string | null; estado: EstadoServidor }> {
  const u = normalizarUsuario(texto)
  if (!usuarioValido(u)) throw new ErrorSeed('formato', 'El usuario solo puede tener letras, números, punto, guion y guion bajo.')
  const estado = await estadoServidor(u)
  return { usuario: estado.porDefecto ? null : u, estado }
}

// ---------------------------------------------------------------- sesión y este dispositivo

export interface Sesion {
  llave: CryptoKey
  usuario: string | null
}

const DB = 'notasdenotas'
const STORE = 'llaves'
const ID_LLAVE = 'servidor'
const CLAVE_VERSION = 'notasdenotas:version-servidor'

function abrirDb(): Promise<IDBDatabase> {
  return new Promise((ok, mal) => {
    const req = indexedDB.open(DB, 1)
    req.onupgradeneeded = () => req.result.createObjectStore(STORE)
    req.onsuccess = () => ok(req.result)
    req.onerror = () => mal(req.error)
  })
}

async function operar<T>(modo: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest): Promise<T> {
  const db = await abrirDb()
  try {
    return await new Promise<T>((ok, mal) => {
      const req = fn(db.transaction(STORE, modo).objectStore(STORE))
      req.onsuccess = () => ok(req.result as T)
      req.onerror = () => mal(req.error)
    })
  } finally {
    db.close()
  }
}

/** Sesión recordada en este dispositivo (compatible con la versión sin usuarios, que guardaba solo la llave). */
export async function sesionRecordada(): Promise<Sesion | null> {
  try {
    const v = await operar<CryptoKey | Sesion | undefined>('readonly', (s) => s.get(ID_LLAVE))
    if (!v) return null
    if (v instanceof CryptoKey) return { llave: v, usuario: null }
    return v
  } catch {
    return null
  }
}

async function recordar(sesion: Sesion) {
  try {
    await operar('readwrite', (s) => s.put(sesion, ID_LLAVE))
  } catch {
    /* el navegador no permite guardarla (p. ej. modo privado): solo no se recuerda */
  }
}

const versionConocida = () => {
  try {
    return localStorage.getItem(CLAVE_VERSION)
  } catch {
    return null
  }
}
const marcarVersion = (v: string) => {
  try {
    localStorage.setItem(CLAVE_VERSION, v)
  } catch {
    /* ignorar */
  }
}

let sesionMemoria: Sesion | null = null

export async function sesionActual(): Promise<Sesion | null> {
  return sesionMemoria ?? (await sesionRecordada())
}

export async function estadoSesion(): Promise<{ activa: boolean; recordada: boolean; usuario: string | null }> {
  const rec = await sesionRecordada()
  const s = sesionMemoria ?? rec
  return { activa: s !== null, recordada: rec !== null, usuario: s?.usuario ?? null }
}

export async function cerrarSesion(): Promise<void> {
  sesionMemoria = null
  try {
    await operar('readwrite', (s) => s.delete(ID_LLAVE))
  } catch {
    /* sin IndexedDB */
  }
  try {
    localStorage.removeItem(CLAVE_VERSION)
  } catch {
    /* ignorar */
  }
}

/** Copia cifrada con la llave de la sesión (sin volver a escribir la contraseña). */
export async function copiaCifradaDeSesion(contenido: unknown) {
  const s = await sesionActual()
  if (!s) throw new ErrorSeed('clave-incorrecta', 'Inicia sesión primero.')
  return cifrarSeed(contenido, s.llave)
}

// ---------------------------------------------------------------- iniciar sesión

type Importar<R> = (datos: unknown) => R

export type ResultadoInicio<R> =
  | { tipo: 'cargado'; resultado: R; usuario: string | null }
  /** El usuario no tiene datos pero el dueño lo habilitó: hay que crear su contraseña. */
  | { tipo: 'crear'; usuario: string | null }

/**
 * Inicia sesión: si el usuario tiene datos, los descifra con la contraseña y los importa.
 * Si no tiene datos pero está habilitado, avisa para crear su contraseña.
 */
export async function iniciarSesion<R>(textoUsuario: string, clave: string, mantener: boolean, importar: Importar<R>): Promise<ResultadoInicio<R>> {
  const { usuario, estado } = await resolverUsuario(textoUsuario)
  if (!estado.hayDatos) {
    if (estado.configurable) return { tipo: 'crear', usuario }
    throw new ErrorSeed('sin-datos', 'No hay datos guardados para ese usuario.')
  }
  const seed = await descargarDatosServidor(usuario)
  const llave = await llaveBase(clave)
  const resultado = importar(await descifrarSeed(seed, llave))
  marcarVersion(seed.creadoEn)
  sesionMemoria = { llave, usuario }
  if (mantener) await recordar(sesionMemoria)
  return { tipo: 'cargado', resultado, usuario }
}

export type ResultadoAutocarga<R> =
  | { estado: 'sin-llave' | 'sin-cambios' | 'sin-datos' }
  | { estado: 'actualizado'; resultado: R }
  | { estado: 'clave-cambiada' }

/** Al abrir la página: si hay una sesión recordada y una versión nueva, la carga sin pedir la contraseña. */
export async function autocargar<R>(importar: Importar<R>): Promise<ResultadoAutocarga<R>> {
  const s = await sesionRecordada()
  if (!s) return { estado: 'sin-llave' }
  let seed: SeedCifrada
  try {
    seed = await descargarDatosServidor(s.usuario)
  } catch {
    return { estado: 'sin-datos' }
  }
  if (versionConocida() === seed.creadoEn) return { estado: 'sin-cambios' }
  try {
    const resultado = importar(await descifrarSeed(seed, s.llave))
    marcarVersion(seed.creadoEn)
    return { estado: 'actualizado', resultado }
  } catch (e) {
    if (e instanceof ErrorSeed && e.motivo === 'clave-incorrecta') {
      await cerrarSesion()
      return { estado: 'clave-cambiada' }
    }
    return { estado: 'sin-datos' }
  }
}

// ---------------------------------------------------------------- guardar

export interface ResultadoGuardado<R> {
  /** Si había una versión más nueva en el servidor, se combinó antes de guardar. */
  combinado: R | null
}

async function enviar(s: Sesion, contenido: unknown) {
  const seed = await cifrarSeed(contenido, s.llave)
  let token: string
  try {
    token = await tokenEscritura(s.llave, s.usuario)
  } catch {
    // Llave recordada con una versión anterior de la app (sin permiso para derivar el token).
    await cerrarSesion()
    throw new ErrorSeed('clave-incorrecta', 'Vuelve a iniciar sesión en este dispositivo.')
  }
  let res: Response
  try {
    res = await fetch(conUsuario('guardar', s.usuario), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, seed, base: versionConocida() }),
    })
  } catch {
    throw new ErrorSeed('servidor', 'No se pudo conectar con el servidor.')
  }
  const d = (await leerJson(res)) as { error?: string; version?: string } | null
  return { res, d, seed }
}

/**
 * Cifra y guarda en la carpeta del usuario. Si otro dispositivo guardó una versión más
 * nueva, primero la descarga y combina (se conserva lo editado más recientemente) y reintenta.
 */
export async function guardarEnServidor<R>(s: Sesion, obtenerContenido: () => unknown, importar: Importar<R>): Promise<ResultadoGuardado<R>> {
  let combinado: R | null = null
  for (let intento = 0; intento < 2; intento++) {
    const { res, d, seed } = await enviar(s, obtenerContenido())
    if (res.ok) {
      marcarVersion(seed.creadoEn)
      return { combinado }
    }
    if (res.status === 409 && intento === 0) {
      const actual = await descargarDatosServidor(s.usuario)
      combinado = importar(await descifrarSeed(actual, s.llave))
      marcarVersion(actual.creadoEn)
      continue
    }
    if (d?.error === 'clave-incorrecta') throw new ErrorSeed('clave-incorrecta', 'La contraseña no coincide con la registrada en el servidor.')
    if (d?.error === 'escritura-deshabilitada') throw new ErrorSeed('servidor', 'El servidor no permite guardar para este usuario en este momento.')
    throw new ErrorSeed('servidor', `El servidor respondió ${res.status}.`)
  }
  throw new ErrorSeed('servidor', 'Otro dispositivo está guardando al mismo tiempo. Intenta de nuevo.')
}

/** Primera vez de un usuario habilitado: fija su contraseña guardando sus cursos actuales. */
export async function crearUsuarioEnServidor<R>(usuario: string | null, clave: string, mantener: boolean, obtenerContenido: () => unknown, importar: Importar<R>) {
  const s: Sesion = { llave: await llaveBase(clave), usuario }
  const r = await guardarEnServidor(s, obtenerContenido, importar)
  sesionMemoria = s
  if (mantener) await recordar(s)
  return r
}
