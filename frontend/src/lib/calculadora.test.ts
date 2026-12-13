import { describe, expect, it } from 'vitest'
import { simular } from '@notas/shared'
import { evaluarExpresion, expresionCalculadora } from './calculadora'
import { cursoANodo, type Componente, type Curso } from '../types/curso'
import { ESCALA_POR_DEFECTO } from './escalas'
import { PLANTILLAS } from './plantillas'
import { fijarPeso } from './reequilibrio'

const evs = (id: string, notas: (number | null)[]) => notas.map((n, i) => ({ id: `${id}${i}`, nombre: `${id}${i}`, peso: 100 / notas.length, nota: n }))
const comp = (id: string, peso: number, notas: (number | null)[], grupoId: string | null = null): Componente => ({ id, nombre: id, peso, grupoId, evaluaciones: evs(id, notas) })

describe('expresión para calculadora', () => {
  const curso: Pick<Curso, 'id' | 'componentes' | 'grupos'> = {
    id: 'x',
    grupos: [{ id: 'nc', nombre: 'Nota Controles', peso: 60 }],
    componentes: [comp('C', 60, [5.5, 4.2, null], 'nc'), comp('E', 40, [null], 'nc'), comp('T', 40, [6.3, 6.3, null, null])],
  }
  const valores = { C2: 2.8, E0: 2.8, T2: 2.8, T3: 2.8 }

  it('sigue la estructura del curso con coma decimal', () => {
    expect(expresionCalculadora(curso, valores)).toBe('(60*((60*((5,5+4,2+2,8)/3)+40*2,8)/100)+40*((6,3+6,3+2,8+2,8)/4))/100')
  })
  it('con punto decimal', () => {
    expect(expresionCalculadora(curso, valores, '.')).toContain('5.5+4.2+2.8')
  })
  it('evaluada, da la misma nota final que el simulador', () => {
    const final = simular(cursoANodo(curso), ESCALA_POR_DEFECTO, valores)
    expect(evaluarExpresion(expresionCalculadora(curso, valores))).toBeCloseTo(final, 9)
  })
  it('pesos distintos dentro de un componente y en todas las plantillas', () => {
    for (const p of PLANTILLAS) {
      const e = p.crear()
      const c0 = e.componentes[0]
      e.componentes[0] = { ...c0, evaluaciones: fijarPeso(c0.evaluaciones, c0.evaluaciones[0].id, 50) }
      const vals = Object.fromEntries(e.componentes.flatMap((c) => c.evaluaciones.map((ev, i) => [ev.id, 1 + ((i * 1.7) % 6)])))
      const final = simular(cursoANodo({ id: 'p', ...e }), ESCALA_POR_DEFECTO, vals)
      expect(evaluarExpresion(expresionCalculadora(e, vals))).toBeCloseTo(final, 3)
    }
  })
})
