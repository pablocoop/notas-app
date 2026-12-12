// Datos en el servidor: leer, guardar y «recordar en este dispositivo».
//
// - Si el servidor ejecuta api.php, se lee y guarda a través de ella (los datos viven
//   fuera de public_www). Si no, se lee el archivo estático ./data/seed.enc.json.
// - Lo que se recuerda es una llave PBKDF2 NO exportable guardada en IndexedDB:
//   permite descifrar versiones nuevas y firmar guardados, pero ni esta página ni otra
//   del mismo dominio pueden leer la contraseña ni la llave en sí.

import { ErrorSeed, cifrarSeed, descifrarSeed, esSeedCifrada, llaveBase, tokenEscritura, type SeedCifrada } from './cifrado'

const URL_API = './api.php'
const URL_ESTATICA = './data/seed.enc.json'

// ---------------------------------------------------------------- servidor

export interface EstadoServidor {
  /** El servidor ejecuta api.php. */
  api: boolean
  hayDatos: boolean
  /** Se puede guardar (configurado, o dentro de la ventana de configuración inicial). */
  escritura: boolean
  /** Aún no hay contraseña de escritura y el dueño abrió la ventana para fijarla. */
  configurable: boolean
}

async function leerJson(res: Response): Promise<unknown> {
  try {
    return await res.json()
  } catch {
    return null
  }
}

export async function estadoServidor(): Promise<EstadoServidor> {
  try {
    const res = await fetch(`${URL_API}?accion=estado`, { cache: 'no-store' })
    const d = (await leerJson(res)) as Partial<EstadoServidor> & { app?: string } | null
    if (res.ok && d?.app === 'notasdenotas') {
      // Si la API aún no tiene datos, puede haber una copia publicada como archivo estático.
      const hayDatos = !!d.hayDatos || (await hayEstatico())
      return { api: true, hayDatos, escritura: !!d.escritura, configurable: !!d.configurable }
    }
  } catch {
    /* sin API: se usa el archivo estático */
  }
  return { api: false, hayDatos: await hayEstatico(), escritura: false, configurable: false }
}

async function hayEstatico(): Promise<boolean> {
  try {
    return (await fetch(URL_ESTATICA, { method: 'HEAD', cache: 'no-store' })).ok
  } catch {
    return false
  }
}

/** Descarga la copia protegida publicada (vía API o archivo estático). */
export async function descargarDatosServidor(): Promise<SeedCifrada> {
  const intentos = [`${URL_API}?accion=leer`, URL_ESTATICA]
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
  throw new ErrorSeed('sin-datos', 'No hay datos guardados en el servidor.')
}

// ---------------------------------------------------------------- este dispositivo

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

export async function llaveRecordada(): Promise<CryptoKey | null> {
  try {
    return (await operar<CryptoKey | undefined>('readonly', (s) => s.get(ID_LLAVE))) ?? null
  } catch {
    return null
  }
}

export async function dispositivoRecordado(): Promise<boolean> {
  return (await llaveRecordada()) !== null
}

export async function olvidarDispositivo(): Promise<void> {
  try {
    await operar('readwrite', (s) => s.delete(ID_LLAVE))
  } catch {
    /* sin IndexedDB: nada que olvidar */
  }
  try {
    localStorage.removeItem(CLAVE_VERSION)
  } catch {
    /* ignorar */
  }
}

// ---------------------------------------------------------------- sesión
// La «sesión» es la llave derivada de la contraseña. Vive en memoria mientras la
// página está abierta y, si se pide, en IndexedDB (no exportable) para recordarla.
let llaveMemoria: CryptoKey | null = null

export async function llaveSesion(): Promise<CryptoKey | null> {
  return llaveMemoria ?? (await llaveRecordada())
}

export async function estadoSesion(): Promise<{ activa: boolean; recordada: boolean }> {
  const recordada = (await llaveRecordada()) !== null
  return { activa: recordada || llaveMemoria !== null, recordada }
}

export async function cerrarSesion(): Promise<void> {
  llaveMemoria = null
  await olvidarDispositivo()
}

/** Copia cifrada con la llave de la sesión (sin volver a escribir la contraseña). */
export async function copiaCifradaDeSesion(contenido: unknown) {
  const llave = await llaveSesion()
  if (!llave) throw new ErrorSeed('clave-incorrecta', 'Inicia sesión primero.')
  return cifrarSeed(contenido, llave)
}

async function recordar(llave: CryptoKey) {
  try {
    await operar('readwrite', (s) => s.put(llave, ID_LLAVE))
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

// ---------------------------------------------------------------- cargar

type Importar<R> = (datos: unknown) => R

/** Carga los datos del servidor con la contraseña; opcionalmente recuerda este dispositivo. */
export async function cargarConContrasena<R>(clave: string, recordarDispositivo: boolean, importar: Importar<R>): Promise<R> {
  const seed = await descargarDatosServidor()
  const base = await llaveBase(clave)
  const resultado = importar(await descifrarSeed(seed, base))
  marcarVersion(seed.creadoEn)
  llaveMemoria = base
  if (recordarDispositivo) await recordar(base)
  return resultado
}

export type ResultadoAutocarga<R> =
  | { estado: 'sin-llave' | 'sin-cambios' | 'sin-datos' }
  | { estado: 'actualizado'; resultado: R }
  | { estado: 'clave-cambiada' }

/** Al abrir la página: si este dispositivo está recordado y hay una versión nueva, la carga sin pedir la contraseña. */
export async function autocargar<R>(importar: Importar<R>): Promise<ResultadoAutocarga<R>> {
  const llave = await llaveRecordada()
  if (!llave) return { estado: 'sin-llave' }
  let seed: SeedCifrada
  try {
    seed = await descargarDatosServidor()
  } catch {
    return { estado: 'sin-datos' }
  }
  if (versionConocida() === seed.creadoEn) return { estado: 'sin-cambios' }
  try {
    const resultado = importar(await descifrarSeed(seed, llave))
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

async function enviar(base: CryptoKey, contenido: unknown) {
  const seed = await cifrarSeed(contenido, base)
  let token: string
  try {
    token = await tokenEscritura(base)
  } catch {
    // Llave recordada con una versión anterior de la app (sin permiso para derivar el token).
    await cerrarSesion()
    throw new ErrorSeed('clave-incorrecta', 'Vuelve a ingresar la contraseña en este dispositivo.')
  }
  let res: Response
  try {
    res = await fetch(`${URL_API}?accion=guardar`, {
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
 * Cifra y guarda en el servidor. Si otro dispositivo guardó una versión más nueva,
 * primero la descarga y combina (se conserva lo editado más recientemente) y reintenta.
 */
export async function guardarEnServidor<R>(base: CryptoKey, obtenerContenido: () => unknown, importar: Importar<R>): Promise<ResultadoGuardado<R>> {
  let combinado: R | null = null
  for (let intento = 0; intento < 2; intento++) {
    const { res, d, seed } = await enviar(base, obtenerContenido())
    if (res.ok) {
      marcarVersion(seed.creadoEn)
      return { combinado }
    }
    if (res.status === 409 && intento === 0) {
      const actual = await descargarDatosServidor()
      combinado = importar(await descifrarSeed(actual, base))
      marcarVersion(actual.creadoEn)
      continue
    }
    if (d?.error === 'clave-incorrecta') throw new ErrorSeed('clave-incorrecta', 'La contraseña no coincide con la del servidor.')
    if (d?.error === 'escritura-deshabilitada') throw new ErrorSeed('servidor', 'El servidor no permite guardar en este momento.')
    throw new ErrorSeed('servidor', `El servidor respondió ${res.status}.`)
  }
  throw new ErrorSeed('servidor', 'Otro dispositivo está guardando al mismo tiempo. Intenta de nuevo.')
}

/** Guarda con contraseña escrita (primera vez o dispositivo no recordado). */
export async function guardarConContrasena<R>(clave: string, recordarDispositivo: boolean, obtenerContenido: () => unknown, importar: Importar<R>) {
  const base = await llaveBase(clave)
  const r = await guardarEnServidor(base, obtenerContenido, importar)
  llaveMemoria = base
  if (recordarDispositivo) await recordar(base)
  return r
}
