import { describe, expect, it } from 'vitest'
import { agregarConPeso, estadoSuma, fijarPeso, nivelarPesos, normalizarPesos } from './reequilibrio'
import {
  agregarComponente,
  claveRaiz,
  fijarPesoEnGrupo,
  fijarPesoRaiz,
  nivelarGrupo,
  nivelarRaiz,
  quitarComponente,
  repartirGrupo,
  sumaGrupo,
  sumaNotaFinal,
} from './grupos'
import { PLANTILLA_POR_DEFECTO } from './plantillas'
import type { Componente } from '../types/curso'

const pesos = (xs: { peso: number }[]) => xs.map((x) => Number(x.peso.toFixed(2)))
const tres = () => [1, 2, 3].map((i) => ({ id: `e${i}`, peso: 100 / 3 }))
const editados = (...ids: string[]) => (id: string) => ids.includes(id)

describe('porcentajes: cambiar uno no toca a los demás', () => {
  it('33/33/33 → el primero a 60 deja 60/33,33/33,33', () => {
    expect(pesos(fijarPeso(tres(), 'e1', 60))).toEqual([60, 33.33, 33.33])
  })
  it('limita a 0–100', () => {
    expect(pesos(fijarPeso(tres(), 'e1', 150))).toEqual([100, 33.33, 33.33])
  })
  it('estado de la suma: falta (azul), ok, sobra (rojo)', () => {
    expect(estadoSuma(90)).toBe('falta')
    expect(estadoSuma(99.999)).toBe('ok')
    expect(estadoSuma(126.67)).toBe('sobra')
  })
  it('agregar da una parte igual sin tocar a los demás', () => {
    expect(pesos(agregarConPeso([{ id: 'a', peso: 60 }, { id: 'b', peso: 40 }], { id: 'c', peso: 0 }))).toEqual([60, 40, 33.33])
  })
})

describe('«Nivelar»', () => {
  it('caso reportado: 33/33/33 → 60 y luego 30 → Nivelar → 60/30/10', () => {
    let r = fijarPeso(tres(), 'e1', 60)
    r = fijarPeso(r, 'e2', 30)
    expect(pesos(r)).toEqual([60, 30, 33.33])
    expect(pesos(nivelarPesos(r, editados('e1', 'e2')))).toEqual([60, 30, 10])
  })
  it('reparte lo que falta entre los no editados, en proporción', () => {
    const r = nivelarPesos([{ id: 'a', peso: 50 }, { id: 'b', peso: 30 }, { id: 'c', peso: 10 }], editados('a'))
    expect(pesos(r)).toEqual([50, 37.5, 12.5])
  })
  it('no editados en 0: reparte en partes iguales', () => {
    expect(pesos(nivelarPesos([{ id: 'a', peso: 40 }, { id: 'b', peso: 0 }, { id: 'c', peso: 0 }], editados('a')))).toEqual([40, 30, 30])
  })
  it('si se editaron todos, o lo editado pasa de 100 %, escala todos', () => {
    expect(pesos(nivelarPesos([{ id: 'a', peso: 60 }, { id: 'b', peso: 20 }], editados('a', 'b')))).toEqual([75, 25])
    expect(pesos(nivelarPesos([{ id: 'a', peso: 80 }, { id: 'b', peso: 40 }, { id: 'c', peso: 30 }], editados('a', 'b')))).toEqual([53.33, 26.67, 20])
  })
  it('sin ediciones: escala en proporción', () => {
    expect(pesos(nivelarPesos([{ id: 'a', peso: 60 }, { id: 'b', peso: 20 }], () => false))).toEqual([75, 25])
  })
  it('nueva evaluación (cuenta como editada) + Nivelar → partes iguales', () => {
    const r = agregarConPeso(tres(), { id: 'e4', peso: 0 })
    expect(pesos(nivelarPesos(r, editados('e4')))).toEqual([25, 25, 25, 25])
  })
  it('normalizar escala todos', () => {
    expect(pesos(normalizarPesos([{ id: 'a', peso: 60 }, { id: 'b', peso: 20 }]))).toEqual([75, 25])
  })
})

describe('porcentajes en la estructura del curso', () => {
  const comp = (id: string, grupoId: string | null = null): Componente => ({ id, nombre: id, peso: 0, grupoId, evaluaciones: [] })

  it('primer nivel: subir Tareas a 50 no cambia el grupo; Nivelar ajusta el grupo', () => {
    const c = PLANTILLA_POR_DEFECTO.crear()
    const tareas = c.componentes.find((x) => x.nombre === 'Tareas')!
    const r = fijarPesoRaiz(c, { tipo: 'componente', id: tareas.id }, 50)
    expect(r.grupos[0].peso).toBeCloseTo(60)
    expect(sumaNotaFinal(r)).toBeCloseTo(110)
    const n = nivelarRaiz(r, (k) => k === claveRaiz('componente', tareas.id))
    expect(n.grupos[0].peso).toBeCloseTo(50)
    expect(sumaNotaFinal(n)).toBeCloseTo(100)
  })
  it('dentro de un grupo: Controles 60 → 75 y Nivelar deja Examen en 25', () => {
    const c = PLANTILLA_POR_DEFECTO.crear()
    const controles = c.componentes.find((x) => x.nombre === 'Controles')!
    const r = fijarPesoEnGrupo(c, controles.id, 75)
    expect(r.componentes.find((x) => x.nombre === 'Examen')!.peso).toBeCloseTo(40)
    const n = nivelarGrupo(r, c.grupos[0].id, (id) => id === controles.id)
    expect(n.componentes.find((x) => x.nombre === 'Examen')!.peso).toBeCloseTo(25)
    expect(sumaGrupo(n, c.grupos[0].id)).toBeCloseTo(100)
  })
  it('agregar y quitar componentes no reajusta; Nivelar / Repartir lo corrigen', () => {
    const c = PLANTILLA_POR_DEFECTO.crear()
    const g = c.grupos[0].id
    let r = agregarComponente(c, comp('Quiz', g))
    expect(sumaGrupo(r, g)).toBeCloseTo(100 + 100 / 3)
    r = repartirGrupo(r, g)
    expect(sumaGrupo(r, g)).toBeCloseTo(100)
    r = agregarComponente(r, comp('Proyecto'))
    expect(sumaNotaFinal(r)).toBeCloseTo(100 + 100 / 3)
    r = nivelarRaiz(r, (k) => k === claveRaiz('componente', 'Proyecto'))
    expect(sumaNotaFinal(r)).toBeCloseTo(100)
    r = quitarComponente(r, r.componentes.find((x) => x.nombre === 'Tareas')!.id)
    expect(sumaNotaFinal(r)).toBeLessThan(100)
    for (const x of r.componentes.filter((k) => k.grupoId === g)) r = quitarComponente(r, x.id)
    expect(r.grupos).toEqual([])
  })
})
