import type { Escala } from './types'

/** Tolerancia para absorber artefactos de punto flotante (3.95 → 3.9499999…). */
export const EPS = 1e-9

const factor = (decimales: number) => 10 ** decimales

/** Redondeo institucional de una nota presentada. Nunca se aplica a valores intermedios. */
export function redondear(valor: number, escala: Pick<Escala, 'decimales' | 'redondeo'>): number {
  const f = factor(escala.decimales)
  const r = escala.redondeo === 'truncar'
    ? Math.floor(valor * f + EPS)
    : Math.floor(valor * f + 0.5 + EPS)
  return r / f
}

/** Redondea hacia arriba al número de decimales de la escala (para notas requeridas). */
export function techo(valor: number, decimales: number): number {
  const f = factor(decimales)
  return Math.ceil(valor * f - EPS) / f
}

export function acotar(valor: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, valor))
}
