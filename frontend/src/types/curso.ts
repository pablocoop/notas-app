import { z } from 'zod'
import type { Escala, Nodo } from '@notas/shared'

// Modelo de datos del MVP (subconjunto de arch.md §6, sin usuario ni periodo).
// Se guarda en localStorage; estos schemas validan los respaldos importados.

export const escalaSchema = z
  .object({
    min: z.number(),
    max: z.number(),
    aprobacion: z.number(),
    decimales: z.number().int().min(0).max(2),
    redondeo: z.enum(['half-up', 'truncar']),
  })
  .refine((e) => e.min < e.aprobacion && e.aprobacion <= e.max, {
    message: 'Debe cumplirse mínima < aprobación ≤ máxima',
  })

export const evaluacionSchema = z.object({
  id: z.string().min(1),
  nombre: z.string(),
  /** Porcentaje dentro de su componente (desde v2). Las evaluaciones de un componente deberían sumar 100. */
  peso: z.number().min(0),
  nota: z.number().nullable(),
})

export const componenteSchema = z.object({
  id: z.string().min(1),
  nombre: z.string(),
  /** Porcentaje de la nota final. Los componentes de un curso deberían sumar 100. */
  peso: z.number().min(0),
  evaluaciones: z.array(evaluacionSchema),
})

export const cursoSchema = z.object({
  id: z.string().min(1),
  nombre: z.string().min(1),
  codigo: z.string().default(''),
  escala: escalaSchema,
  notaObjetivo: z.number(),
  componentes: z.array(componenteSchema),
  creadoEn: z.string(),
  actualizadoEn: z.string(),
})

export const VERSION_DATOS = 2

export const respaldoSchema = z.object({
  app: z.literal('notasdenotas'),
  /** v1: pesos de evaluación relativos (1, 1, 1). v2: porcentajes del componente. */
  version: z.union([z.literal(1), z.literal(2)]),
  exportadoEn: z.string(),
  cursos: z.array(cursoSchema),
})

export type Evaluacion = z.infer<typeof evaluacionSchema>
export type Componente = z.infer<typeof componenteSchema>
export type Curso = z.infer<typeof cursoSchema>
export type Respaldo = z.infer<typeof respaldoSchema>

/** Reparte el 100 % del componente en partes iguales. */
export function repartirIgual<T extends { peso: number }>(evaluaciones: T[]): T[] {
  return evaluaciones.map((e) => ({ ...e, peso: 100 / evaluaciones.length }))
}

/** ¿Los pesos están repartidos en partes iguales? (para reajustar al agregar o quitar). */
export function esRepartoIgual(evaluaciones: { peso: number }[]): boolean {
  return evaluaciones.every((e) => Math.abs(e.peso - evaluaciones[0].peso) < 1e-9)
}

/**
 * Convierte pesos relativos (v1) a porcentajes del componente (v2).
 * No cambia ningún cálculo: el motor normaliza los pesos de cada componente.
 */
export function pesosAPorcentaje<T extends Pick<Curso, 'componentes'>>(curso: T): T {
  return {
    ...curso,
    componentes: curso.componentes.map((c) => {
      const total = c.evaluaciones.reduce((a, e) => a + e.peso, 0)
      if (c.evaluaciones.length === 0) return c
      return {
        ...c,
        evaluaciones: total > 0 ? c.evaluaciones.map((e) => ({ ...e, peso: (e.peso / total) * 100 })) : repartirIgual(c.evaluaciones),
      }
    }),
  }
}

/** Convierte un curso al árbol que entiende el motor de cálculo. */
export function cursoANodo(curso: Pick<Curso, 'id' | 'componentes'>): Nodo {
  return {
    tipo: 'grupo',
    id: curso.id,
    peso: 1,
    agregacion: { tipo: 'ponderado' },
    hijos: curso.componentes.map((c) => ({
      tipo: 'grupo',
      id: c.id,
      nombre: c.nombre,
      peso: c.peso,
      agregacion: { tipo: 'ponderado' },
      hijos: c.evaluaciones.map((e) => ({
        tipo: 'evaluacion',
        id: e.id,
        nombre: e.nombre,
        peso: e.peso,
        nota: e.nota,
      })),
    })),
  }
}

export function escalaDe(curso: Pick<Curso, 'escala'>): Escala {
  return curso.escala
}
