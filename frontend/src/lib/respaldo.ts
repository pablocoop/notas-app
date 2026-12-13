import { ErrorSeed } from './cifrado'
import type { ResultadoImportacion } from '../store/cursos'

export function descargarJson(nombre: string, contenido: unknown) {
  const blob = new Blob([JSON.stringify(contenido, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = nombre
  a.click()
  URL.revokeObjectURL(url)
}

export const textoImportacion = (r: ResultadoImportacion) => {
  const partes = [
    r.nuevos && `${r.nuevos} nuevo(s)`,
    r.actualizados && `${r.actualizados} actualizado(s)`,
    r.conservados && `${r.conservados} conservado(s) por ser más reciente(s) aquí`,
  ].filter(Boolean)
  return partes.length ? `Cursos cargados: ${partes.join(', ')}.` : 'No había cursos para cargar.'
}

export const mensajeGuardado = (r: { combinado: ResultadoImportacion | null }) =>
  r.combinado
    ? `Guardado en el servidor. Antes se combinó una versión más nueva de otro dispositivo (${textoImportacion(r.combinado).replace(/^Cursos cargados: /, '').replace(/\.$/, '')}).`
    : 'Guardado en el servidor.'

export const mensajeErrorServidor = (e: unknown) => (e instanceof ErrorSeed ? e.message : 'No se pudo guardar en el servidor.')
