import type { Escala } from './types'

/** Tolerancia para absorber artefactos de punto flotante (3.95 → 3.9499999…). */
export const EPS = 1e-9

const factor = (decimales: number) => 10 ** decimales

/**
 * Trunca a `decimales` (sin redondear): 3,946 → 3,94. Los cálculos intermedios
 * se informan así; nunca se redondean antes del final.
 */
export function truncar(valor: number, decimales: number): number {
  const f = factor(decimales)
  // 1e-6 en unidades del último decimal absorbe errores de punto flotante (3,95 = 3,9499999…).
  return (Math.sign(valor) * Math.floor(Math.abs(valor) * f + 1e-6)) / f
}

/**
 * Redondeo institucional de la nota final, aplicado UNA sola vez:
 * el valor calculado se toma con un decimal más que la escala (2 en 1,0–7,0),
 * sin redondear, y se aproxima a la escala.
 *   3,95 → 4,0 · 3,90 → 3,9 · 3,946 (→ 3,94) → 3,9   (no es acumulable: 3,946 no pasa por 3,95)
 * Con redondeo «truncar»: 3,99 → 3,9.
 */
export function redondear(valor: number, escala: Pick<Escala, 'decimales' | 'redondeo'>): number {
  const n = Math.round(truncar(valor, escala.decimales + 1) * factor(escala.decimales + 1)) // entero con d+1 decimales
  const r = escala.redondeo === 'truncar' ? Math.floor(n / 10) : Math.floor((n + 5) / 10)
  return r / factor(escala.decimales)
}

/** Redondea hacia arriba al número de decimales de la escala (para notas requeridas). */
export function techo(valor: number, decimales: number): number {
  const f = factor(decimales)
  return Math.ceil(valor * f - EPS) / f
}

export function acotar(valor: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, valor))
}
