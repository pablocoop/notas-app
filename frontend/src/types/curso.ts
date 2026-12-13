import { z } from 'zod'
import { acotar, redondear, type Escala, type Nodo } from '@notas/shared'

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
  /**
   * Sin grupo: porcentaje de la nota final. Con grupo: porcentaje dentro del grupo.
   * Los hermanos deberían sumar 100 (el motor normaliza si no).
   */
  peso: z.number().min(0),
  /** Grupo de ponderación opcional (p. ej. «Nota Controles» = Controles + Examen). */
  grupoId: z.string().nullable().default(null),
  evaluaciones: z.array(evaluacionSchema),
})

/** Grupo de ponderación: nota parcial que reúne componentes y pesa un % de la nota final. */
export const grupoSchema = z.object({
  id: z.string().min(1),
  nombre: z.string(),
  peso: z.number().min(0),
})

export const cursoSchema = z.object({
  id: z.string().min(1),
  nombre: z.string().min(1),
  codigo: z.string().default(''),
  escala: escalaSchema,
  notaObjetivo: z.number(),
  componentes: z.array(componenteSchema),
  grupos: z.array(grupoSchema).default([]),
  creadoEn: z.string(),
  actualizadoEn: z.string(),
})

export const VERSION_DATOS = 3

/** Estado del simulador de un curso: notas fijadas y si se aproxima la nota final. */
export const simulacionSchema = z.object({
  bloqueos: z.record(z.string(), z.number()),
  considerarRedondeo: z.boolean(),
  /** Última edición del simulador (independiente de la del curso). Vacío en datos antiguos. */
  actualizadoEn: z.string().default(''),
})

export const respaldoSchema = z.object({
  app: z.literal('notasdenotas'),
  /** v1: pesos de evaluación relativos (1, 1, 1). v2: porcentajes del componente. v3: grupos de ponderación. */
  version: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  exportadoEn: z.string(),
  cursos: z.array(cursoSchema),
  /** Simulador por curso (opcional: los respaldos anteriores no lo traían). */
  simulaciones: z.record(z.string(), simulacionSchema).default({}),
})

export type Evaluacion = z.infer<typeof evaluacionSchema>
export type Componente = z.infer<typeof componenteSchema>
export type Grupo = z.infer<typeof grupoSchema>
export type Curso = z.infer<typeof cursoSchema>
export type Respaldo = z.input<typeof respaldoSchema>
export type Simulacion = z.infer<typeof simulacionSchema>

/**
 * La meta va en la escala (1 decimal en 1,0–7,0). La aproximación de la nota final
 * (3,95 → 4,0) la aplica solo la casilla «Aproximar» del simulador; una meta 3,95
 * la aplicaría dos veces. Una meta con más decimales se aproxima: 3,95 → 4,0.
 */
export function metaEnEscala(meta: number, escala: Escala): number {
  return acotar(redondear(meta, escala), escala.min, escala.max)
}

export function esMetaEnEscala(meta: number, escala: Escala): boolean {
  return Math.abs(meta * 10 ** escala.decimales - Math.round(meta * 10 ** escala.decimales)) < 1e-6
}

export function normalizarMeta<T extends Pick<Curso, 'notaObjetivo' | 'escala'>>(curso: T): T {
  const meta = metaEnEscala(curso.notaObjetivo, curso.escala)
  return meta === curso.notaObjetivo ? curso : { ...curso, notaObjetivo: meta }
}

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

/** Convierte un curso al árbol que entiende el motor de cálculo (raíz → [grupos →] componentes → evaluaciones). */
export function cursoANodo(curso: Pick<Curso, 'id' | 'componentes'> & { grupos?: Grupo[] }): Nodo {
  const grupos = curso.grupos ?? []
  const ids = new Set(grupos.map((g) => g.id))
  const nodoComp = (c: Componente): Nodo => ({
    tipo: 'grupo',
    id: c.id,
    nombre: c.nombre,
    peso: c.peso,
    agregacion: { tipo: 'ponderado' },
    hijos: c.evaluaciones.map((e) => ({ tipo: 'evaluacion', id: e.id, nombre: e.nombre, peso: e.peso, nota: e.nota })),
  })
  return {
    tipo: 'grupo',
    id: curso.id,
    peso: 1,
    agregacion: { tipo: 'ponderado' },
    hijos: [
      ...grupos.map(
        (g): Nodo => ({
          tipo: 'grupo',
          id: g.id,
          nombre: g.nombre,
          peso: g.peso,
          agregacion: { tipo: 'ponderado' },
          hijos: curso.componentes.filter((c) => c.grupoId === g.id).map(nodoComp),
        }),
      ),
      // Componentes sin grupo (o con un grupo que ya no existe) cuelgan de la raíz.
      ...curso.componentes.filter((c) => !c.grupoId || !ids.has(c.grupoId)).map(nodoComp),
    ],
  }
}

export function escalaDe(curso: Pick<Curso, 'escala'>): Escala {
  return curso.escala
}
