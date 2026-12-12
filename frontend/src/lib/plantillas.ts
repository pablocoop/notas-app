import type { Componente, Curso } from '../types/curso'
import { ESCALA_POR_DEFECTO } from './escalas'
import { nuevoId } from './formato'

const evs = (prefijo: string, n: number, notas: (number | null)[] = []) =>
  Array.from({ length: n }, (_, i) => ({
    id: nuevoId(),
    nombre: n === 1 ? prefijo : `${prefijo} ${i + 1}`,
    peso: 100 / n,
    nota: notas[i] ?? null,
  }))

const comp = (nombre: string, peso: number, prefijo: string, n: number, notas?: (number | null)[]): Componente => ({
  id: nuevoId(),
  nombre,
  peso,
  evaluaciones: evs(prefijo, n, notas),
})

export interface Plantilla {
  id: string
  nombre: string
  crear: () => Componente[]
}

export const PLANTILLAS: Plantilla[] = [
  {
    id: 'cse',
    nombre: 'Controles 30 % · Solemnes 40 % · Examen 30 %',
    crear: () => [comp('Controles', 30, 'C', 3), comp('Solemnes', 40, 'S', 2), comp('Examen', 30, 'Examen', 1)],
  },
  {
    id: 'tp',
    nombre: 'Tareas 40 % · Pruebas 60 %',
    crear: () => [comp('Tareas', 40, 'T', 4), comp('Pruebas', 60, 'P', 3)],
  },
  {
    id: '3p',
    nombre: '3 pruebas iguales',
    crear: () => [comp('Pruebas', 100, 'P', 3)],
  },
  {
    id: 'lab',
    nombre: 'Laboratorios 25 % · Proyecto 25 % · Pruebas 50 %',
    crear: () => [comp('Laboratorios', 25, 'Lab', 5), comp('Proyecto', 25, 'Proyecto', 1), comp('Pruebas', 50, 'P', 2)],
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
    componentes: PLANTILLAS[0].crear(),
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
    componentes: [
      comp('Controles', 30, 'C', 3, [5.0, 4.2, null]),
      comp('Solemnes', 40, 'S', 2, [3.8, null]),
      comp('Examen', 30, 'Examen', 1),
    ],
    creadoEn: t,
    actualizadoEn: t,
  }
}
