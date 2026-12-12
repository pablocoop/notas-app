// Carga de datos publicados en la ruta fija (./data/seed.enc.json) y
// «recordar en este dispositivo» para autocargarlos al abrir la página.
//
// Lo que se recuerda es una llave PBKDF2 NO exportable guardada en IndexedDB:
// permite descifrar versiones futuras de los datos, pero ni esta página ni otra
// del mismo dominio pueden leer la contraseña ni la llave en sí.

import { ErrorSeed, descargarSeedPublicada, descifrarSeed, esSeedCifrada, llaveBase } from './cifrado'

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

async function recordar(llave: CryptoKey) {
  await operar('readwrite', (s) => s.put(llave, ID_LLAVE))
}

const versionAplicada = () => {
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

type Importar<R> = (datos: unknown) => R

/** Carga los datos publicados con la contraseña; opcionalmente recuerda este dispositivo. */
export async function cargarConContrasena<R>(clave: string, recordarDispositivo: boolean, importar: Importar<R>): Promise<R> {
  const seed = await descargarSeedPublicada()
  const base = await llaveBase(clave)
  const resultado = importar(await descifrarSeed(seed, base))
  if (esSeedCifrada(seed)) marcarVersion(seed.creadoEn)
  if (recordarDispositivo) {
    try {
      await recordar(base)
    } catch {
      /* el navegador no permite guardar la llave (p. ej. modo privado): solo no se recuerda */
    }
  }
  return resultado
}

export type ResultadoAutocarga<R> =
  | { estado: 'sin-llave' | 'sin-cambios' | 'sin-datos' }
  | { estado: 'actualizado'; resultado: R }
  | { estado: 'clave-cambiada' }

/**
 * Al abrir la página: si este dispositivo está recordado y hay una versión nueva
 * publicada, la descifra e importa sin pedir la contraseña.
 */
export async function autocargar<R>(importar: Importar<R>): Promise<ResultadoAutocarga<R>> {
  const llave = await llaveRecordada()
  if (!llave) return { estado: 'sin-llave' }
  let seed: unknown
  try {
    seed = await descargarSeedPublicada()
  } catch {
    return { estado: 'sin-datos' }
  }
  if (!esSeedCifrada(seed)) return { estado: 'sin-datos' }
  if (versionAplicada() === seed.creadoEn) return { estado: 'sin-cambios' }
  try {
    const resultado = importar(await descifrarSeed(seed, llave))
    marcarVersion(seed.creadoEn)
    return { estado: 'actualizado', resultado }
  } catch (e) {
    if (e instanceof ErrorSeed && e.motivo === 'clave-incorrecta') {
      // Los datos se publicaron con otra contraseña: hay que volver a ingresarla.
      await olvidarDispositivo()
      return { estado: 'clave-cambiada' }
    }
    return { estado: 'sin-datos' }
  }
}

export async function dispositivoRecordado(): Promise<boolean> {
  return (await llaveRecordada()) !== null
}
