import { estimar, resumir, simular, type Escala, type ResultadoEstimacion, type Resumen } from '@notas/shared'
import { cursoANodo, type Curso } from '../types/curso'
import { fmtNota } from './formato'

export interface EstadoCurso {
  resumen: Resumen
  estimacion: ResultadoEstimacion
}

export function estadoCurso(curso: Curso, bloqueos: Record<string, number> = {}, considerarRedondeo = true): EstadoCurso {
  const nodo = cursoANodo(curso)
  return {
    resumen: resumir(nodo, curso.escala),
    estimacion: estimar(nodo, curso.escala, { objetivo: curso.notaObjetivo, bloqueos, considerarRedondeo }),
  }
}

/** Valor que toman las evaluaciones pendientes no fijadas según el resultado de la estimación. */
export function valorParaLibres(res: ResultadoEstimacion, e: Escala): number {
  switch (res.estado) {
    case 'alcanzable':
      return res.requerida
    case 'asegurado':
    case 'sin-pendientes':
      return e.min
    case 'inalcanzable':
      return e.max
  }
}

export interface Proyeccion extends EstadoCurso {
  /** Nota de cada evaluación pendiente: la fijada en el simulador o la necesaria. */
  valores: Record<string, number>
  /** Nota final (sin redondear) con esos valores. */
  final: number
}

/** Lo que muestra el simulador: estimación con las notas fijadas y nota final simulada. */
export function proyeccion(curso: Curso, bloqueos: Record<string, number> = {}, considerarRedondeo = true): Proyeccion {
  const nodo = cursoANodo(curso)
  const base = estadoCurso(curso, bloqueos, considerarRedondeo)
  const libre = valorParaLibres(base.estimacion, curso.escala)
  const valores: Record<string, number> = {}
  for (const c of curso.componentes) for (const ev of c.evaluaciones) if (ev.nota === null) valores[ev.id] = bloqueos[ev.id] ?? libre
  return { ...base, valores, final: simular(nodo, curso.escala, valores) }
}

/** Bloqueos vigentes: solo los de evaluaciones que siguen pendientes. */
export function bloqueosVigentes(curso: Curso, bloqueos: Record<string, number>): Record<string, number> {
  const pendientes = new Set(curso.componentes.flatMap((c) => c.evaluaciones.filter((e) => e.nota === null).map((e) => e.id)))
  return Object.fromEntries(Object.entries(bloqueos).filter(([id]) => pendientes.has(id)))
}

export type Tono = 'ok' | 'meta' | 'mal' | 'neutro'

export function tonoDe(res: ResultadoEstimacion, curso: Curso): Tono {
  switch (res.estado) {
    case 'asegurado':
      return 'ok'
    case 'alcanzable':
      return 'meta'
    case 'inalcanzable':
      return 'mal'
    case 'sin-pendientes':
      return res.notaFinal >= curso.notaObjetivo - 0.5 * 10 ** -curso.escala.decimales - 1e-9 ? 'ok' : 'mal'
  }
}

export function textoCorto(res: ResultadoEstimacion, curso: Curso): string {
  const e = curso.escala
  switch (res.estado) {
    case 'asegurado':
      return 'Objetivo asegurado'
    case 'alcanzable':
      return `Necesitas ${fmtNota(res.requerida, e)}`
    case 'inalcanzable':
      return `Máximo ${fmtNota(res.maximoAlcanzable, e)}`
    case 'sin-pendientes':
      return `Final ${fmtNota(res.notaFinal, e)}`
  }
}

export const CLASES_TONO: Record<Tono, string> = {
  ok: 'bg-ok-suave text-ok border-ok/30',
  meta: 'bg-meta-suave text-meta border-meta/30',
  mal: 'bg-mal-suave text-mal border-mal/30',
  neutro: 'bg-white text-tenue border-linea',
}

/** Fondo sólido para destacar la nota necesaria (texto blanco). */
export const PILDORA_TONO: Record<Tono, string> = {
  ok: 'bg-ok text-white',
  meta: 'bg-meta text-white',
  mal: 'bg-mal text-white',
  neutro: 'bg-tinta text-white',
}

export const COLOR_TONO: Record<Tono, string> = {
  ok: 'var(--color-ok)',
  meta: 'var(--color-meta)',
  mal: 'var(--color-mal)',
  neutro: 'var(--color-acento)',
}

export const ETIQUETA_TONO: Record<Tono, string> = {
  ok: 'Meta asegurada',
  meta: 'Meta alcanzable',
  mal: 'Meta no alcanza',
  neutro: '',
}

export interface NotaBloque {
  /** Promedio ponderado (por % de cada evaluación) de lo que tiene valor; null si nada. */
  nota: number | null
  /** true si todas sus evaluaciones tienen valor (rendida, fijada o necesaria). */
  completa: boolean
}

/**
 * Nota de cada componente y de cada grupo. Con `valores` (notas fijadas/necesarias
 * del simulador) es la nota proyectada; sin ellos, el promedio parcial de lo rendido.
 */
export function notasPorBloque(curso: Curso, valores: Record<string, number> = {}): Record<string, NotaBloque> {
  const res: Record<string, NotaBloque> = {}
  for (const c of curso.componentes) {
    const con = c.evaluaciones.map((e) => ({ p: e.peso, v: e.nota ?? valores[e.id] })).filter((x): x is { p: number; v: number } => x.v !== undefined)
    const suma = con.reduce((a, x) => a + x.p, 0)
    const nota = con.length === 0 ? null : suma > 0 ? con.reduce((a, x) => a + x.p * x.v, 0) / suma : con.reduce((a, x) => a + x.v, 0) / con.length
    res[c.id] = { nota, completa: con.length === c.evaluaciones.length && c.evaluaciones.length > 0 }
  }
  for (const g of curso.grupos) {
    const miembros = curso.componentes.filter((c) => c.grupoId === g.id)
    const con = miembros.filter((c) => res[c.id].nota !== null)
    const suma = con.reduce((a, c) => a + c.peso, 0)
    res[g.id] = {
      nota: con.length === 0 ? null : suma > 0 ? con.reduce((a, c) => a + c.peso * (res[c.id].nota as number), 0) / suma : null,
      completa: miembros.length > 0 && miembros.every((c) => res[c.id].completa),
    }
  }
  return res
}
