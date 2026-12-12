import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { respaldoSchema, type Curso, type Respaldo } from '../types/curso'

// Persistencia local: el servidor del DCC solo sirve archivos estáticos,
// así que en este MVP los datos viven en el navegador (localStorage).
// La API REST de arch.md §8 reemplazará este store en la fase 2.

interface Simulacion {
  bloqueos: Record<string, number>
  considerarRedondeo: boolean
}

interface EstadoCursos {
  cursos: Curso[]
  simulaciones: Record<string, Simulacion>

  guardarCurso: (curso: Curso) => void
  borrarCurso: (id: string) => void
  setNota: (cursoId: string, evaluacionId: string, nota: number | null) => void
  setObjetivo: (cursoId: string, objetivo: number) => void

  setBloqueo: (cursoId: string, evaluacionId: string, valor: number | null) => void
  limpiarBloqueos: (cursoId: string) => void
  setConsiderarRedondeo: (cursoId: string, valor: boolean) => void

  exportar: () => Respaldo
  importar: (datos: unknown) => { importados: number }
}

const SIM_DEFECTO: Simulacion = { bloqueos: {}, considerarRedondeo: true }
const ahora = () => new Date().toISOString()

export const simulacionDe = (s: EstadoCursos, cursoId: string): Simulacion => s.simulaciones[cursoId] ?? SIM_DEFECTO

export const useCursos = create<EstadoCursos>()(
  persist(
    (set, get) => {
      const actualizarCurso = (id: string, fn: (c: Curso) => Curso) =>
        set((s) => ({ cursos: s.cursos.map((c) => (c.id === id ? { ...fn(c), actualizadoEn: ahora() } : c)) }))

      const actualizarSim = (id: string, fn: (s: Simulacion) => Simulacion) =>
        set((s) => ({ simulaciones: { ...s.simulaciones, [id]: fn(s.simulaciones[id] ?? SIM_DEFECTO) } }))

      return {
        cursos: [],
        simulaciones: {},

        guardarCurso: (curso) =>
          set((s) => {
            const existe = s.cursos.some((c) => c.id === curso.id)
            const guardado = { ...curso, actualizadoEn: ahora() }
            // Descarta bloqueos de evaluaciones que ya no existen o que ya tienen nota.
            const pendientes = new Set(
              curso.componentes.flatMap((c) => c.evaluaciones.filter((e) => e.nota === null).map((e) => e.id)),
            )
            const sim = s.simulaciones[curso.id]
            const simulaciones = sim
              ? {
                  ...s.simulaciones,
                  [curso.id]: {
                    ...sim,
                    bloqueos: Object.fromEntries(Object.entries(sim.bloqueos).filter(([k]) => pendientes.has(k))),
                  },
                }
              : s.simulaciones
            return {
              cursos: existe ? s.cursos.map((c) => (c.id === curso.id ? guardado : c)) : [...s.cursos, guardado],
              simulaciones,
            }
          }),

        borrarCurso: (id) =>
          set((s) => {
            const simulaciones = { ...s.simulaciones }
            delete simulaciones[id]
            return { cursos: s.cursos.filter((c) => c.id !== id), simulaciones }
          }),

        setNota: (cursoId, evaluacionId, nota) => {
          actualizarCurso(cursoId, (c) => ({
            ...c,
            componentes: c.componentes.map((comp) => ({
              ...comp,
              evaluaciones: comp.evaluaciones.map((e) => (e.id === evaluacionId ? { ...e, nota } : e)),
            })),
          }))
          if (nota !== null) get().setBloqueo(cursoId, evaluacionId, null)
        },

        setObjetivo: (cursoId, objetivo) => actualizarCurso(cursoId, (c) => ({ ...c, notaObjetivo: objetivo })),

        setBloqueo: (cursoId, evaluacionId, valor) =>
          actualizarSim(cursoId, (sim) => {
            const bloqueos = { ...sim.bloqueos }
            if (valor === null) delete bloqueos[evaluacionId]
            else bloqueos[evaluacionId] = valor
            return { ...sim, bloqueos }
          }),

        limpiarBloqueos: (cursoId) => actualizarSim(cursoId, (sim) => ({ ...sim, bloqueos: {} })),

        setConsiderarRedondeo: (cursoId, valor) => actualizarSim(cursoId, (sim) => ({ ...sim, considerarRedondeo: valor })),

        exportar: () => ({ app: 'notasdenotas', version: 1, exportadoEn: ahora(), cursos: get().cursos }),

        importar: (datos) => {
          const respaldo = respaldoSchema.parse(datos)
          set((s) => {
            const porId = new Map(s.cursos.map((c) => [c.id, c]))
            respaldo.cursos.forEach((c) => porId.set(c.id, c))
            return { cursos: [...porId.values()] }
          })
          return { importados: respaldo.cursos.length }
        },
      }
    },
    {
      name: 'notasdenotas:v1',
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({ cursos: s.cursos, simulaciones: s.simulaciones }),
    },
  ),
)
