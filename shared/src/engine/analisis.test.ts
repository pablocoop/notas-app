import { describe, expect, it } from 'vitest'
import { analizar, objetivoEfectivo, redondear, type Escala, type Nodo } from '../index'

const CHILE: Escala = { min: 1, max: 7, aprobacion: 4, decimales: 1, redondeo: 'half-up' }
const ev = (id: string, peso: number, nota: number | null): Nodo => ({ tipo: 'evaluacion', id, peso, nota })
const grupo = (id: string, peso: number, hijos: Nodo[]): Nodo => ({ tipo: 'grupo', id, peso, agregacion: { tipo: 'ponderado' }, hijos })

// Ejemplo de arch.md §7: C1 5,0 · C2 4,2 · S1 3,8 · pendientes C3 (10 %), S2 (20 %), EX (30 %)
const ejemplo = () =>
  grupo('raiz', 1, [
    grupo('controles', 30, [ev('C1', 1, 5.0), ev('C2', 1, 4.2), ev('C3', 1, null)]),
    grupo('solemnes', 40, [ev('S1', 1, 3.8), ev('S2', 1, null)]),
    grupo('examen', 30, [ev('EX', 1, null)]),
  ])

describe('análisis de escenarios (ejemplo §7, meta 4,0)', () => {
  const a = analizar(ejemplo(), CHILE, { objetivo: 4 })
  if (a.estado !== 'abierto') throw new Error('esperaba abierto')
  const esc = Object.fromEntries(a.escenarios.map((e) => [e.id, e]))

  it('pendientes ordenadas por peso, con referencia por componente', () => {
    expect(a.pendientes.map((p) => p.id)).toEqual(['EX', 'S2', 'C3'])
    // EX: promedio general · S2: S1 · C3: prom(C1, C2). Exactas: no se redondean.
    ;[4.2, 3.8, 4.6].forEach((r, i) => expect(a.pendientes[i].referencia).toBeCloseTo(r, 10))
  })
  it('parejo = 3,8 en todo', () => expect(esc.parejo.valores).toEqual({ EX: 3.8, S2: 3.8, C3: 3.8 }))
  it('tendencia = referencia − 0,3/0,4', () => {
    expect(esc.tendencia.valores).toEqual({ EX: 3.9, S2: 3.5, C3: 4.3 })
  })
  it('mayor peso: examen y solemne a tu nivel, control 2,5', () => expect(esc['mayor-peso'].valores).toEqual({ EX: 4.2, S2: 3.8, C3: 2.5 }))
  it('menor peso: el examen queda en 3,5', () => expect(esc['menor-peso'].valores).toEqual({ C3: 4.6, S2: 3.8, EX: 3.5 }))
  it('todos llegan a la meta y son muy viables (bajo tu referencia o igual)', () => {
    for (const e of a.escenarios) {
      expect(e.final).toBeGreaterThanOrEqual(objetivoEfectivo(4, CHILE) - 1e-9)
      expect(redondear(e.final, CHILE)).toBeGreaterThanOrEqual(4)
    }
    expect(esc['mayor-peso'].viabilidad).toBe('muy-viable')
  })
  it('referencia con más decimales: no se redondea antes de usarla', () => {
    // C1 4,5 · C2 4,8 → referencia 4,65 (no 4,7); «priorizar» sube hasta 4,6 (sin pasarla)
    const r = analizar(
      grupo('raiz', 1, [grupo('c', 50, [ev('C1', 1, 4.5), ev('C2', 1, 4.8), ev('C3', 1, null)]), grupo('e', 50, [ev('EX', 1, null)])]),
      CHILE,
      { objetivo: 4.6 },
    )
    if (r.estado !== 'abierto') throw new Error('esperaba abierto')
    expect(r.pendientes.find((p) => p.id === 'C3')!.referencia).toBeCloseTo(4.65, 10)
    for (const e of r.escenarios) expect(e.final).toBeGreaterThanOrEqual(r.objetivoEfectivo - 1e-9)
  })

  it('mínimo crítico: si lo demás sale 7,0', () => {
    // EX: (3,95 − 1,68 − 0,3·7)/0,3 = 0,57 → se acota a la mínima de la escala
    expect(a.pendientes[0].minimoCritico).toBe(1)
  })
})

describe('estados y propiedades', () => {
  it('asegurado e inalcanzable', () => {
    expect(analizar(ejemplo(), CHILE, { objetivo: 2 }).estado).toBe('asegurado')
    expect(analizar(ejemplo(), CHILE, { objetivo: 6.5 }).estado).toBe('inalcanzable')
  })

  it('500 estructuras aleatorias: valores en la grilla y dentro de la escala, y llegan a la meta', () => {
    let seed = 7
    const r = () => {
      seed = (seed * 1103515245 + 12345) % 2147483648
      return seed / 2147483648
    }
    let abiertos = 0
    for (let caso = 0; caso < 500; caso++) {
      const comps: Nodo[] = []
      for (let c = 0; c < 1 + Math.floor(r() * 4); c++) {
        const evs: Nodo[] = []
        for (let e = 0; e < 1 + Math.floor(r() * 5); e++) evs.push(ev(`c${c}e${e}`, 1 + Math.floor(r() * 3), r() < 0.5 ? Math.round((1 + r() * 6) * 10) / 10 : null))
        comps.push(grupo(`c${c}`, 10 + Math.floor(r() * 50), evs))
      }
      const objetivo = Math.round((1 + r() * 6) * 10) / 10
      const a = analizar(grupo('raiz', 1, comps), CHILE, { objetivo })
      if (a.estado !== 'abierto') continue
      abiertos++
      for (const e of a.escenarios) {
        expect(e.final).toBeGreaterThanOrEqual(a.objetivoEfectivo - 1e-9)
        for (const v of Object.values(e.valores)) {
          expect(v).toBeGreaterThanOrEqual(1)
          expect(v).toBeLessThanOrEqual(7)
          expect(Math.abs(v * 10 - Math.round(v * 10))).toBeLessThan(1e-6)
        }
      }
      expect(a.recomendado).not.toBeNull()
    }
    expect(abiertos).toBeGreaterThan(50)
  })
})
