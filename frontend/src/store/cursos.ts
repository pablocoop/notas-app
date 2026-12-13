import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { VERSION_DATOS, metaEnEscala, normalizarMeta, pesosAPorcentaje, respaldoSchema, type Curso, type Respaldo, type Simulacion } from '../types/curso'

// Persistencia local: el servidor del DCC solo sirve archivos estáticos,
// así que en este MVP los datos viven en el navegador (localStorage).
// La API REST de arch.md §8 reemplazará este store en la fase 2.

interface EstadoCursos {
  cursos: Curso[]
  simulaciones: Record<string, Simulacion>

  guardarCurso: (curso: Curso) => void
  borrarCurso: (id: string) => void
  setNota: (cursoId: string, evaluacionId: string, nota: number | null) => void
  setObjetivo: (cursoId: string, objetivo: number) => void

  setBloqueo: (cursoId: string, evaluacionId: string, valor: number | null) => void
  limpiarBloqueos: (cursoId: string) => void
  /** Reemplaza todas las notas fijadas (p. ej. al usar un escenario del análisis). */
  setBloqueos: (cursoId: string, bloqueos: Record<string, number>) => void
  setConsiderarRedondeo: (cursoId: string, valor: boolean) => void

  borrarTodo: () => void

  exportar: () => Respaldo
  /**
   * Importa un respaldo. 'reemplazar': los cursos del respaldo pisan a los locales con el mismo id.
   * 'mas-reciente': se conserva la versión editada más recientemente (usado por la seed).
   */
  importar: (datos: unknown, estrategia?: EstrategiaImportacion) => ResultadoImportacion
}

export type EstrategiaImportacion = 'reemplazar' | 'mas-reciente'
export interface ResultadoImportacion {
  nuevos: number
  actualizados: number
  conservados: number
}

const SIM_DEFECTO: Simulacion = { bloqueos: {}, considerarRedondeo: true, actualizadoEn: '' }
const ahora = () => new Date().toISOString()

export const simulacionDe = (s: EstadoCursos, cursoId: string): Simulacion => s.simulaciones[cursoId] ?? SIM_DEFECTO

export const useCursos = create<EstadoCursos>()(
  persist(
    (set, get) => {
      const actualizarCurso = (id: string, fn: (c: Curso) => Curso) =>
        set((s) => ({ cursos: s.cursos.map((c) => (c.id === id ? { ...fn(c), actualizadoEn: ahora() } : c)) }))

      const actualizarSim = (id: string, fn: (s: Simulacion) => Simulacion) =>
        set((s) => ({ simulaciones: { ...s.simulaciones, [id]: { ...fn(s.simulaciones[id] ?? SIM_DEFECTO), actualizadoEn: ahora() } } }))

      return {
        cursos: [],
        simulaciones: {},

        guardarCurso: (curso) =>
          set((s) => {
            const existe = s.cursos.some((c) => c.id === curso.id)
            const guardado = { ...normalizarMeta(curso), actualizadoEn: ahora() }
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

        setObjetivo: (cursoId, objetivo) => actualizarCurso(cursoId, (c) => ({ ...c, notaObjetivo: metaEnEscala(objetivo, c.escala) })),

        setBloqueo: (cursoId, evaluacionId, valor) =>
          actualizarSim(cursoId, (sim) => {
            const bloqueos = { ...sim.bloqueos }
            if (valor === null) delete bloqueos[evaluacionId]
            else bloqueos[evaluacionId] = valor
            return { ...sim, bloqueos }
          }),

        limpiarBloqueos: (cursoId) => actualizarSim(cursoId, (sim) => ({ ...sim, bloqueos: {} })),

        setBloqueos: (cursoId, bloqueos) => actualizarSim(cursoId, (sim) => ({ ...sim, bloqueos: { ...bloqueos } })),

        setConsiderarRedondeo: (cursoId, valor) => actualizarSim(cursoId, (sim) => ({ ...sim, considerarRedondeo: valor })),

        borrarTodo: () => set({ cursos: [], simulaciones: {} }),

        exportar: () => {
          const { cursos, simulaciones } = get()
          // El simulador (notas fijadas, aproximación) viaja con los cursos: si no, al guardar
          // en el servidor o exportar se perdían las notas fijadas.
          const ids = new Set(cursos.map((c) => c.id))
          return {
            app: 'notasdenotas',
            version: VERSION_DATOS,
            exportadoEn: ahora(),
            cursos,
            simulaciones: Object.fromEntries(Object.entries(simulaciones).filter(([id]) => ids.has(id))),
          }
        },

        importar: (datos, estrategia = 'reemplazar') => {
          const respaldo = respaldoSchema.parse(datos)
          const entrantes = (respaldo.version === 1 ? respaldo.cursos.map(pesosAPorcentaje) : respaldo.cursos).map(normalizarMeta)
          const resultado: ResultadoImportacion = { nuevos: 0, actualizados: 0, conservados: 0 }
          set((s) => {
            const porId = new Map(s.cursos.map((c) => [c.id, c]))
            const simulaciones = { ...s.simulaciones }
            for (const c of entrantes) {
              const local = porId.get(c.id)
              // El simulador se combina aparte del curso, con su propia fecha de edición.
              const simEntrante = respaldo.simulaciones[c.id]
              const simLocal = s.simulaciones[c.id]
              let simCambio = false
              if (simEntrante && JSON.stringify(simEntrante) !== JSON.stringify(simLocal)) {
                if (estrategia !== 'mas-reciente' || !simLocal || simEntrante.actualizadoEn > (simLocal.actualizadoEn ?? '')) {
                  simulaciones[c.id] = simEntrante
                  simCambio = true
                }
              }
              if (!local) resultado.nuevos++
              else if (local.actualizadoEn === c.actualizadoEn && JSON.stringify(local) === JSON.stringify(c)) {
                if (simCambio) resultado.actualizados++
                continue
              } else if (estrategia === 'mas-reciente' && local.actualizadoEn > c.actualizadoEn) {
                if (simCambio) resultado.actualizados++
                else resultado.conservados++
                continue
              } else resultado.actualizados++
              porId.set(c.id, c)
            }
            return { cursos: [...porId.values()], simulaciones }
          })
          return resultado
        },
      }
    },
    {
      name: 'notasdenotas:v1',
      // Versión del almacenamiento local (distinta de la del formato de copias).
      version: 4,
      storage: createJSONStorage(() => localStorage),
      // v1 → v2: pesos de evaluación relativos (1, 1, 1) pasan a % del componente. v2 → v3: grupos.
      migrate: (persistido, version) => {
        const estado = persistido as Pick<EstadoCursos, 'cursos' | 'simulaciones'>
        let cursos = estado.cursos ?? []
        if (version < 2) cursos = cursos.map(pesosAPorcentaje)
        // v3: grupos de ponderación (opcionales).
        if (version < 3)
          cursos = cursos.map((c) => ({ ...c, grupos: c.grupos ?? [], componentes: c.componentes.map((k) => ({ ...k, grupoId: k.grupoId ?? null })) }))
        // v4: la meta va en la escala (una meta 3,95 aplicaba la aproximación dos veces).
        if (version < 4) cursos = cursos.map(normalizarMeta)
        return { ...estado, cursos }
      },
      partialize: (s) => ({ cursos: s.cursos, simulaciones: s.simulaciones }),
    },
  ),
)
