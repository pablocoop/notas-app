// Motor de cálculo de notas — tipos públicos (ver docs/development/arch.md §7).
// Sin dependencias: este módulo se comparte entre frontend y (más adelante) backend.

export type Redondeo = 'half-up' | 'truncar'

export interface Escala {
  min: number
  max: number
  aprobacion: number
  /** Número de decimales con que se informa una nota (1 → 4,5). */
  decimales: number
  redondeo: Redondeo
}

export type Agregacion =
  | { tipo: 'ponderado' }
  | { tipo: 'simple' }

export type Nodo =
  | { tipo: 'grupo'; id: string; nombre?: string; peso: number; agregacion: Agregacion; hijos: Nodo[] }
  | { tipo: 'evaluacion'; id: string; nombre?: string; peso: number; nota: number | null }

export type Advertencia =
  | { tipo: 'pesos-no-suman-100'; grupoId: string; suma: number }
  | { tipo: 'grupo-sin-peso'; grupoId: string }
  | { tipo: 'grupo-vacio'; grupoId: string }
  | { tipo: 'sin-evaluaciones' }

export interface Resumen {
  /** Promedio ponderado de lo ya evaluado; null si no hay nada evaluado. */
  parcial: number | null
  /** Nota final garantizada si todo lo pendiente sale con la nota mínima. */
  piso: number
  /** Nota final máxima alcanzable. */
  techo: number
  /** Fracción (0..1) del curso ya calificada. */
  avance: number
  pesosEfectivos: Record<string, number>
  advertencias: Advertencia[]
}

export interface SolicitudEstimacion {
  objetivo: number
  /** Notas hipotéticas fijadas por el usuario en evaluaciones pendientes. */
  bloqueos?: Record<string, number>
  estrategia?: 'uniforme'
  /** Considerar el redondeo institucional (p. ej. 3,95 → 4,0). Por defecto true. */
  considerarRedondeo?: boolean
}

export type ResultadoEstimacion =
  | { estado: 'asegurado'; notaFinalMinima: number; libres: string[] }
  | { estado: 'alcanzable'; requerida: number; requeridas: Record<string, number>; notaFinalProyectada: number }
  | { estado: 'inalcanzable'; maximoAlcanzable: number; libres: string[] }
  | { estado: 'sin-pendientes'; notaFinal: number }
