import { describe, expect, it } from 'vitest'
import { estimar, resumir } from '@notas/shared'
import { asignarGrupo, bloques, eliminarGrupo, NUEVO_GRUPO, pesosFinalesComponentes, sumaGrupo, sumaNotaFinal } from './grupos'
import { cursoANodo, type Componente, type Curso } from '../types/curso'
import { ESCALA_POR_DEFECTO } from './escalas'
import { PLANTILLA_POR_DEFECTO, PLANTILLAS } from './plantillas'

const comp = (id: string, peso: number, notas: (number | null)[], grupoId: string | null = null): Componente => ({
  id,
  nombre: id,
  peso,
  grupoId,
  evaluaciones: notas.map((n, i) => ({ id: `${id}${i}`, nombre: `${id}${i}`, peso: 100 / notas.length, nota: n })),
})

const base = (): Pick<Curso, 'id' | 'componentes' | 'grupos'> => ({
  id: 'curso',
  grupos: [],
  componentes: [comp('C', 30, [5, null]), comp('T', 40, [6, 6]), comp('E', 30, [null])],
})

const alfas = (c: Pick<Curso, 'id' | 'componentes' | 'grupos'>) => resumir(cursoANodo(c), ESCALA_POR_DEFECTO).pesosEfectivos
const cerca = (a: Record<string, number>, b: Record<string, number>) => Object.keys(a).forEach((k) => expect(a[k]).toBeCloseTo(b[k], 10))

describe('grupos de ponderación', () => {
  it('agrupar en un grupo nuevo conserva los pesos finales (30 + 30 → 60 con 50/50)', () => {
    const antes = alfas(base())
    let c = asignarGrupo(base(), 'C', NUEVO_GRUPO)
    const g = c.grupos[0]
    expect(g).toMatchObject({ nombre: 'Nota C', peso: 30 })
    c = asignarGrupo(c, 'E', g.id)
    expect(c.grupos[0].peso).toBeCloseTo(60)
    expect(c.componentes.find((x) => x.id === 'C')!.peso).toBeCloseTo(50)
    expect(c.componentes.find((x) => x.id === 'E')!.peso).toBeCloseTo(50)
    expect(sumaNotaFinal(c)).toBeCloseTo(100)
    cerca(alfas(c), antes)
  })

  it('sacar de un grupo y eliminar grupo también los conservan', () => {
    const antes = alfas(base())
    let c = asignarGrupo(base(), 'C', NUEVO_GRUPO)
    c = asignarGrupo(c, 'E', c.grupos[0].id)
    c = asignarGrupo(c, 'T', c.grupos[0].id)
    cerca(alfas(c), antes)
    const sacado = asignarGrupo(c, 'T', null)
    cerca(alfas(sacado), antes)
    expect(sacado.componentes.find((x) => x.id === 'T')!.peso).toBeCloseTo(40)
    const sinGrupo = eliminarGrupo(c, c.grupos[0].id)
    expect(sinGrupo.grupos).toEqual([])
    expect(pesosFinalesComponentes(sinGrupo)).toMatchObject({ C: expect.closeTo(30), T: expect.closeTo(40), E: expect.closeTo(30) })
    cerca(alfas(sinGrupo), antes)
  })

  it('vaciar un grupo lo elimina', () => {
    const c = asignarGrupo(base(), 'C', NUEVO_GRUPO)
    expect(asignarGrupo(c, 'C', null).grupos).toEqual([])
  })

  it('el árbol con grupos calcula igual que el ejemplo manual', () => {
    // NC 60 % = Controles 60 % + Examen 40 %; Tareas 40 %
    const curso = { id: 'x', grupos: [{ id: 'nc', nombre: 'NC', peso: 60 }], componentes: [comp('C', 60, [5, null], 'nc'), comp('E', 40, [null], 'nc'), comp('T', 40, [6, 6])] }
    const a = alfas(curso)
    expect(a.C0).toBeCloseTo(0.18) // 0,6 · 0,6 · 0,5
    expect(a.E0).toBeCloseTo(0.24) // 0,6 · 0,4
    expect(a.T0).toBeCloseTo(0.2)
    // K = 0,18·5 + 0,4·6 = 3,3 ; pendientes A = 0,18 + 0,24 = 0,42 ; (3,95 − 3,3)/0,42 = 1,55 → 1,6
    const r = estimar(cursoANodo(curso), ESCALA_POR_DEFECTO, { objetivo: 4 })
    expect(r.estado === 'alcanzable' && r.requerida).toBe(1.6)
  })

  it('bloques: el grupo aparece donde está su primer componente', () => {
    const { componentes, grupos } = PLANTILLA_POR_DEFECTO.crear()
    const b = bloques({ componentes, grupos })
    expect(b.map((x) => (x.tipo === 'grupo' ? `G:${x.grupo.nombre}(${x.componentes.length})` : x.componente.nombre))).toEqual(['G:Nota Controles(2)', 'Tareas'])
    expect(sumaNotaFinal({ componentes, grupos })).toBe(100)
  })

  it('hay exactamente 3 plantillas y todas suman 100 % en cada nivel', () => {
    expect(PLANTILLAS.map((p) => p.id)).toEqual(['teo-pra', 'ce-t', 'ce-tej'])
    for (const p of PLANTILLAS) {
      const e = p.crear()
      expect(sumaNotaFinal(e)).toBeCloseTo(100)
      for (const g of e.grupos) expect(sumaGrupo(e, g.id)).toBeCloseTo(100)
      for (const c of e.componentes) expect(c.evaluaciones.reduce((a, x) => a + x.peso, 0)).toBeCloseTo(100)
    }
  })
})
