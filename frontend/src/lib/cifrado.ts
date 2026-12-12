// Seed cifrada: respaldo de cursos protegido con contraseña, para publicarlo
// como archivo estático junto a la página (el servidor del DCC no ejecuta código).
//
// - Clave: PBKDF2-SHA-256 con sal aleatoria de 16 bytes y 600.000 iteraciones
//   (recomendación OWASP 2023 para PBKDF2-SHA256).
// - Cifrado: AES-256-GCM con IV aleatorio de 12 bytes (autenticado: una contraseña
//   incorrecta o un archivo alterado se detectan al descifrar).
// - Todo ocurre en el navegador con Web Crypto; la contraseña nunca sale del equipo.
//   Web Crypto exige contexto seguro: https (users.dcc.uchile.cl) o localhost.

export const ITERACIONES_POR_DEFECTO = 600_000
export const LARGO_MINIMO_CLAVE = 12

export interface SeedCifrada {
  app: 'notasdenotas'
  tipo: 'seed-cifrada'
  version: 1
  creadoEn: string
  kdf: { nombre: 'PBKDF2'; hash: 'SHA-256'; iteraciones: number; sal: string }
  cifrado: { nombre: 'AES-GCM'; iv: string }
  datos: string
}

export class ErrorSeed extends Error {
  readonly motivo: 'clave-incorrecta' | 'formato' | 'sin-soporte'
  constructor(motivo: ErrorSeed['motivo'], mensaje: string) {
    super(mensaje)
    this.motivo = motivo
  }
}

const aBase64 = (bytes: Uint8Array): string => {
  let s = ''
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(s)
}

const deBase64 = (b64: string): Uint8Array<ArrayBuffer> => {
  const s = atob(b64)
  const bytes = new Uint8Array(s.length)
  for (let i = 0; i < s.length; i++) bytes[i] = s.charCodeAt(i)
  return bytes
}

function subtle(): SubtleCrypto {
  const s = globalThis.crypto?.subtle
  if (!s) throw new ErrorSeed('sin-soporte', 'Este navegador no permite cifrar aquí (se necesita https).')
  return s
}

/**
 * Llave base PBKDF2 a partir de la contraseña. Es NO exportable: se puede guardar en
 * IndexedDB («recordar en este dispositivo») sin que la página ni nadie pueda leer
 * la contraseña ni la llave; solo sirve para derivar claves de descifrado.
 */
export async function llaveBase(clave: string): Promise<CryptoKey> {
  return subtle().importKey('raw', new TextEncoder().encode(clave), 'PBKDF2', false, ['deriveKey'])
}

async function derivarClave(base: CryptoKey, sal: Uint8Array<ArrayBuffer>, iteraciones: number): Promise<CryptoKey> {
  return subtle().deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt: sal, iterations: iteraciones },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  )
}

export async function cifrarSeed(contenido: unknown, clave: string, iteraciones = ITERACIONES_POR_DEFECTO): Promise<SeedCifrada> {
  const sal = crypto.getRandomValues(new Uint8Array(16))
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const llave = await derivarClave(await llaveBase(clave), sal, iteraciones)
  const plano = new TextEncoder().encode(JSON.stringify(contenido))
  const cifrado = new Uint8Array(await subtle().encrypt({ name: 'AES-GCM', iv }, llave, plano))
  return {
    app: 'notasdenotas',
    tipo: 'seed-cifrada',
    version: 1,
    creadoEn: new Date().toISOString(),
    kdf: { nombre: 'PBKDF2', hash: 'SHA-256', iteraciones, sal: aBase64(sal) },
    cifrado: { nombre: 'AES-GCM', iv: aBase64(iv) },
    datos: aBase64(cifrado),
  }
}

export function esSeedCifrada(x: unknown): x is SeedCifrada {
  const s = x as Partial<SeedCifrada> | null
  return (
    !!s &&
    s.app === 'notasdenotas' &&
    s.tipo === 'seed-cifrada' &&
    s.version === 1 &&
    typeof s.datos === 'string' &&
    typeof s.kdf?.sal === 'string' &&
    typeof s.kdf?.iteraciones === 'number' &&
    s.kdf.iteraciones >= 100_000 &&
    typeof s.cifrado?.iv === 'string'
  )
}

export async function descifrarSeed(seed: unknown, clave: string | CryptoKey): Promise<unknown> {
  if (!esSeedCifrada(seed)) throw new ErrorSeed('formato', 'El archivo no es una copia cifrada de NotasDeNotas.')
  const base = typeof clave === 'string' ? await llaveBase(clave) : clave
  const llave = await derivarClave(base, deBase64(seed.kdf.sal), seed.kdf.iteraciones)
  let plano: ArrayBuffer
  try {
    plano = await subtle().decrypt({ name: 'AES-GCM', iv: deBase64(seed.cifrado.iv) }, llave, deBase64(seed.datos))
  } catch {
    throw new ErrorSeed('clave-incorrecta', 'Contraseña incorrecta.')
  }
  try {
    return JSON.parse(new TextDecoder().decode(plano))
  } catch {
    throw new ErrorSeed('formato', 'Los datos están dañados.')
  }
}

/** URL de la seed publicada, relativa a la página (…/notas/data/seed.enc.json). */
export const URL_SEED = './data/seed.enc.json'

/** ¿Hay datos publicados en la ruta fija? (no descarga el contenido). */
export async function hayDatosPublicados(): Promise<boolean> {
  try {
    const res = await fetch(URL_SEED, { method: 'HEAD', cache: 'no-store' })
    return res.ok
  } catch {
    return false
  }
}

export async function descargarSeedPublicada(): Promise<unknown> {
  let res: Response
  try {
    res = await fetch(URL_SEED, { cache: 'no-store' })
  } catch {
    throw new ErrorSeed('formato', 'No se pudo conectar con el servidor.')
  }
  if (res.status === 404) throw new ErrorSeed('formato', 'No hay datos guardados en el servidor.')
  if (!res.ok) throw new ErrorSeed('formato', `El servidor respondió ${res.status}.`)
  try {
    return await res.json()
  } catch {
    throw new ErrorSeed('formato', 'Los datos del servidor no tienen un formato válido.')
  }
}
