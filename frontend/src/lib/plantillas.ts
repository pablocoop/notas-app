import type { Componente, Curso, Grupo } from '../types/curso'
import { ESCALA_POR_DEFECTO } from './escalas'
import { nuevoId } from './formato'

const evs = (prefijo: string, n: number, notas: (number | null)[] = []) =>
  Array.from({ length: n }, (_, i) => ({
    id: nuevoId(),
    nombre: n === 1 ? prefijo : `${prefijo} ${i + 1}`,
    peso: 100 / n,
    nota: notas[i] ?? null,
  }))

const comp = (nombre: string, peso: number, prefijo: string, n: number, notas?: (number | null)[], grupoId: string | null = null): Componente => ({
  id: nuevoId(),
  nombre,
  peso,
  grupoId,
  evaluaciones: evs(prefijo, n, notas),
})

export interface Estructura {
  componentes: Componente[]
  grupos: Grupo[]
}

export interface Plantilla {
  id: string
  nombre: string
  crear: () => Estructura
}

const grupo = (nombre: string, peso: number): Grupo => ({ id: nuevoId(), nombre, peso })

export const PLANTILLAS: Plantilla[] = [
  {
    id: 'teo-pra',
    nombre: 'Teórico 60 % + Práctico 40 %',
    crear: () => ({ grupos: [], componentes: [comp('Teórico', 60, 'P', 3), comp('Práctico', 40, 'Lab', 4)] }),
  },
  {
    id: 'ce-t',
    nombre: '(Controles + Examen) 60 % + Tareas 40 %',
    crear: () => {
      const nc = grupo('Nota Controles', 60)
      return {
        grupos: [nc],
        componentes: [comp('Controles', 60, 'C', 3, [], nc.id), comp('Examen', 40, 'Examen', 1, [], nc.id), comp('Tareas', 40, 'T', 4)],
      }
    },
  },
  {
    id: 'ce-tej',
    nombre: '(Controles + Examen) 60 % + (Tareas + Ejercicios) 40 %',
    crear: () => {
      const nc = grupo('Nota Controles', 60)
      const nt = grupo('Nota Tareas', 40)
      return {
        grupos: [nc, nt],
        componentes: [
          comp('Controles', 60, 'C', 3, [], nc.id),
          comp('Examen', 40, 'Examen', 1, [], nc.id),
          comp('Tareas', 70, 'T', 4, [], nt.id),
          comp('Ejercicios', 30, 'Ej', 5, [], nt.id),
        ],
      }
    },
  },
]

/** Plantilla con la que parte un curso nuevo. */
export const PLANTILLA_POR_DEFECTO = PLANTILLAS.find((p) => p.id === 'ce-t')!

export function cursoVacio(): Curso {
  const t = new Date().toISOString()
  return {
    id: nuevoId(),
    nombre: '',
    codigo: '',
    escala: { ...ESCALA_POR_DEFECTO },
    notaObjetivo: ESCALA_POR_DEFECTO.aprobacion,
    ...PLANTILLA_POR_DEFECTO.crear(),
    creadoEn: t,
    actualizadoEn: t,
  }
}

/** Curso de ejemplo de arch.md §7, para probar el simulador sin escribir nada. */
export function cursoEjemplo(): Curso {
  const t = new Date().toISOString()
  return {
    id: nuevoId(),
    nombre: 'Cálculo II (ejemplo)',
    codigo: 'MAT1620',
    escala: { ...ESCALA_POR_DEFECTO },
    notaObjetivo: 4,
    grupos: [],
    componentes: [
      comp('Controles', 30, 'C', 3, [5.0, 4.2, null]),
      comp('Solemnes', 40, 'S', 2, [3.8, null]),
      comp('Examen', 30, 'Examen', 1),
    ],
    creadoEn: t,
    actualizadoEn: t,
  }
}
