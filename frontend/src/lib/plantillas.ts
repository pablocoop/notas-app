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

export const PLANTILLAS: Plantilla[] = [
  {
    id: 'nc-nt',
    nombre: 'Nota Controles 60 % (Controles + Examen) · Tareas 40 %',
    crear: () => {
      const nc: Grupo = { id: nuevoId(), nombre: 'Nota Controles', peso: 60 }
      return {
        grupos: [nc],
        componentes: [comp('Controles', 60, 'C', 3, [], nc.id), comp('Examen', 40, 'Examen', 1, [], nc.id), comp('Tareas', 40, 'T', 4)],
      }
    },
  },
  {
    id: 'cte',
    nombre: 'Controles 30 % · Tareas 40 % · Examen 30 % (sin grupos)',
    crear: () => ({ grupos: [], componentes: [comp('Controles', 30, 'C', 3), comp('Tareas', 40, 'T', 4), comp('Examen', 30, 'Examen', 1)] }),
  },
  {
    id: 'cse',
    nombre: 'Controles 30 % · Solemnes 40 % · Examen 30 %',
    crear: () => ({ grupos: [], componentes: [comp('Controles', 30, 'C', 3), comp('Solemnes', 40, 'S', 2), comp('Examen', 30, 'Examen', 1)] }),
  },
  {
    id: 'tp',
    nombre: 'Tareas 40 % · Pruebas 60 %',
    crear: () => ({ grupos: [], componentes: [comp('Tareas', 40, 'T', 4), comp('Pruebas', 60, 'P', 3)] }),
  },
  {
    id: 'lab',
    nombre: 'Laboratorios 25 % · Proyecto 25 % · Pruebas 50 %',
    crear: () => ({ grupos: [], componentes: [comp('Laboratorios', 25, 'Lab', 5), comp('Proyecto', 25, 'Proyecto', 1), comp('Pruebas', 50, 'P', 2)] }),
  },
  {
    id: '3p',
    nombre: '3 pruebas iguales',
    crear: () => ({ grupos: [], componentes: [comp('Pruebas', 100, 'P', 3)] }),
  },
]

export function cursoVacio(): Curso {
  const t = new Date().toISOString()
  return {
    id: nuevoId(),
    nombre: '',
    codigo: '',
    escala: { ...ESCALA_POR_DEFECTO },
    notaObjetivo: ESCALA_POR_DEFECTO.aprobacion,
    ...PLANTILLAS[0].crear(),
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
