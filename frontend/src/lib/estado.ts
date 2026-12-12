import { estimar, resumir, type ResultadoEstimacion, type Resumen } from '@notas/shared'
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

export const COLOR_TONO: Record<Tono, string> = {
  ok: 'var(--color-ok)',
  meta: 'var(--color-meta)',
  mal: 'var(--color-mal)',
  neutro: 'var(--color-acento)',
}
