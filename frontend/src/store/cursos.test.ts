import { beforeEach, describe, expect, it } from 'vitest'
import { useCursos } from './cursos'
import { cursoEjemplo } from '../lib/plantillas'

// Las notas fijadas en el simulador deben viajar en las copias (exportar, servidor)
// y combinarse por fecha de edición, igual que los cursos.

const curso = cursoEjemplo()
const pendiente = curso.componentes.flatMap((c) => c.evaluaciones).find((e) => e.nota === null)!

const esperar = () => new Promise((r) => setTimeout(r, 5))

describe('simulador en las copias', () => {
  beforeEach(() => {
    useCursos.getState().borrarTodo()
    useCursos.getState().guardarCurso(curso)
  })

  it('exporta las notas fijadas y las restaura al importar', () => {
    useCursos.getState().setBloqueo(curso.id, pendiente.id, 5.5)
    useCursos.getState().setConsiderarRedondeo(curso.id, false)
    const copia = JSON.parse(JSON.stringify(useCursos.getState().exportar()))
    expect(copia.simulaciones[curso.id].bloqueos[pendiente.id]).toBe(5.5)

    useCursos.getState().borrarTodo()
    useCursos.getState().importar(copia, 'mas-reciente')
    const sim = useCursos.getState().simulaciones[curso.id]
    expect(sim.bloqueos[pendiente.id]).toBe(5.5)
    expect(sim.considerarRedondeo).toBe(false)
  })

  it('una nota fijada en otro dispositivo cuenta como actualización aunque el curso no cambie', async () => {
    const base = JSON.parse(JSON.stringify(useCursos.getState().exportar()))
    await esperar()
    useCursos.getState().setBloqueo(curso.id, pendiente.id, 6)
    const otro = JSON.parse(JSON.stringify(useCursos.getState().exportar()))

    useCursos.getState().borrarTodo()
    useCursos.getState().importar(base, 'reemplazar')
    const r = useCursos.getState().importar(otro, 'mas-reciente')
    expect(r).toEqual({ nuevos: 0, actualizados: 1, conservados: 0 })
    expect(useCursos.getState().simulaciones[curso.id].bloqueos[pendiente.id]).toBe(6)
  })

  it('con «más reciente» no pisa un simulador editado después aquí', async () => {
    useCursos.getState().setBloqueo(curso.id, pendiente.id, 4)
    const vieja = JSON.parse(JSON.stringify(useCursos.getState().exportar()))
    await esperar()
    useCursos.getState().setBloqueo(curso.id, pendiente.id, 6.5)
    useCursos.getState().importar(vieja, 'mas-reciente')
    expect(useCursos.getState().simulaciones[curso.id].bloqueos[pendiente.id]).toBe(6.5)
  })

  it('acepta copias anteriores sin simulador', () => {
    const { simulaciones: _omitida, ...antigua } = JSON.parse(JSON.stringify(useCursos.getState().exportar()))
    void _omitida
    useCursos.getState().setBloqueo(curso.id, pendiente.id, 5)
    useCursos.getState().importar(antigua, 'mas-reciente')
    expect(useCursos.getState().simulaciones[curso.id].bloqueos[pendiente.id]).toBe(5)
  })
})
