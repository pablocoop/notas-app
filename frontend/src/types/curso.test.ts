import { describe, expect, it } from 'vitest'
import { estimar, objetivoEfectivo } from '@notas/shared'
import { cursoANodo, esMetaEnEscala, metaEnEscala, normalizarMeta } from './curso'
import { ESCALA_POR_DEFECTO as CHILE } from '../lib/escalas'

describe('meta en la escala (sin aproximar dos veces)', () => {
  it('una meta con más decimales se aproxima una vez: 3,95 → 4,0; 3,94 → 3,9', () => {
    expect(metaEnEscala(3.95, CHILE)).toBe(4)
    expect(metaEnEscala(3.94, CHILE)).toBe(3.9)
    expect(esMetaEnEscala(4, CHILE)).toBe(true)
    expect(esMetaEnEscala(3.95, CHILE)).toBe(false)
    expect(normalizarMeta({ notaObjetivo: 3.95, escala: CHILE }).notaObjetivo).toBe(4)
  })

  it('meta 4,0 con «Aproximar»: la final debe ser ≥ 3,95 (no 4 cerrado)', () => {
    expect(objetivoEfectivo(4, CHILE, true)).toBeCloseTo(3.95, 12)
    // Con una nota 3,7 rendida (50 %), el resto: aproximando basta 4,2 (final 3,95); sin aproximar, 4,3.
    const curso = {
      id: 'x',
      grupos: [],
      componentes: [
        {
          id: 'k',
          nombre: 'P',
          peso: 100,
          grupoId: null,
          evaluaciones: [
            { id: 'a', nombre: 'P1', peso: 50, nota: 3.7 },
            { id: 'b', nombre: 'P2', peso: 50, nota: null },
          ],
        },
      ],
    }
    const con = estimar(cursoANodo(curso), CHILE, { objetivo: 4, considerarRedondeo: true })
    const sin = estimar(cursoANodo(curso), CHILE, { objetivo: 4, considerarRedondeo: false })
    expect(con.estado === 'alcanzable' && con.requerida).toBe(4.2)
    expect(sin.estado === 'alcanzable' && sin.requerida).toBe(4.3)
  })

  it('sin notas, aun aproximando se necesita 4,0 en todo: con 3,9 la final es 3,90 → 3,9', () => {
    const curso = { id: 'x', grupos: [], componentes: [{ id: 'k', nombre: 'P', peso: 100, grupoId: null, evaluaciones: [{ id: 'a', nombre: 'P1', peso: 100, nota: null }] }] }
    const r = estimar(cursoANodo(curso), CHILE, { objetivo: 4, considerarRedondeo: true })
    expect(r.estado === 'alcanzable' && r.requerida).toBe(4)
  })
})
