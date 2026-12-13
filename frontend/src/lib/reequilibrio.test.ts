import { describe, expect, it } from 'vitest'
import { agregarConPeso, fijarPeso, normalizarPesos } from './reequilibrio'
import { agregarComponente, fijarPesoEnGrupo, fijarPesoRaiz, quitarComponente, sumaGrupo, sumaNotaFinal } from './grupos'
import { PLANTILLA_POR_DEFECTO } from './plantillas'
import type { Componente } from '../types/curso'

const pesos = (xs: { peso: number }[]) => xs.map((x) => Number(x.peso.toFixed(2)))
const tres = () => [1, 2, 3].map((i) => ({ id: `e${i}`, peso: 100 / 3 }))

describe('reequilibrio de porcentajes', () => {
  it('33/33/33 → el primero a 60 → 60/20/20', () => {
    expect(pesos(fijarPeso(tres(), 'e1', 60))).toEqual([60, 20, 20])
  })
  it('reparte en proporción a los pesos actuales', () => {
    const r = fijarPeso([{ id: 'a', peso: 50 }, { id: 'b', peso: 30 }, { id: 'c', peso: 20 }], 'a', 20)
    expect(pesos(r)).toEqual([20, 48, 32])
  })
  it('escribir 6 y luego 60 da lo mismo que escribir 60 de una vez', () => {
    expect(pesos(fijarPeso(fijarPeso(tres(), 'e1', 6), 'e1', 60))).toEqual([60, 20, 20])
  })
  it('limita a 0–100 y nunca supera el 100 % en total', () => {
    const r = fijarPeso(tres(), 'e1', 150)
    expect(pesos(r)).toEqual([100, 0, 0])
    expect(r.reduce((a, x) => a + x.peso, 0)).toBeCloseTo(100)
  })
  it('agregar da una parte igual; quitar reescala', () => {
    expect(pesos(agregarConPeso([{ id: 'a', peso: 60 }, { id: 'b', peso: 40 }], { id: 'c', peso: 0 }))).toEqual([40, 26.67, 33.33])
    expect(pesos(normalizarPesos([{ id: 'a', peso: 60 }, { id: 'b', peso: 20 }]))).toEqual([75, 25])
  })
})

describe('reequilibrio en la estructura del curso', () => {
  const comp = (id: string, grupoId: string | null = null): Componente => ({ id, nombre: id, peso: 0, grupoId, evaluaciones: [] })

  it('primer nivel: subir Tareas a 50 ajusta el grupo', () => {
    const c = PLANTILLA_POR_DEFECTO.crear()
    const tareas = c.componentes.find((x) => x.nombre === 'Tareas')!
    const r = fijarPesoRaiz(c, { tipo: 'componente', id: tareas.id }, 50)
    expect(r.grupos[0].peso).toBeCloseTo(50)
    expect(sumaNotaFinal(r)).toBeCloseTo(100)
  })
  it('dentro de un grupo: Controles 60 → 75 deja Examen en 25', () => {
    const c = PLANTILLA_POR_DEFECTO.crear()
    const controles = c.componentes.find((x) => x.nombre === 'Controles')!
    const r = fijarPesoEnGrupo(c, controles.id, 75)
    expect(r.componentes.find((x) => x.nombre === 'Examen')!.peso).toBeCloseTo(25)
    expect(sumaNotaFinal(r)).toBeCloseTo(100)
  })
  it('agregar y quitar componentes mantiene 100 % en cada nivel', () => {
    const c = PLANTILLA_POR_DEFECTO.crear()
    const g = c.grupos[0].id
    let r = agregarComponente(c, comp('Quiz', g))
    expect(sumaGrupo(r, g)).toBeCloseTo(100)
    r = agregarComponente(r, comp('Proyecto'))
    expect(sumaNotaFinal(r)).toBeCloseTo(100)
    r = quitarComponente(r, r.componentes.find((x) => x.nombre === 'Tareas')!.id)
    expect(sumaNotaFinal(r)).toBeCloseTo(100)
    for (const x of r.componentes.filter((k) => k.grupoId === g)) r = quitarComponente(r, x.id)
    expect(r.grupos).toEqual([])
    expect(sumaNotaFinal(r)).toBeCloseTo(100)
  })
})
