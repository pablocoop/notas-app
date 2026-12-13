import { describe, expect, it } from 'vitest'
import { estimar, objetivoEfectivo, redondear, resumir, simular, techo, truncar, type Escala, type Nodo } from '../index'

const CHILE: Escala = { min: 1, max: 7, aprobacion: 4, decimales: 1, redondeo: 'half-up' }

const ev = (id: string, peso: number, nota: number | null): Nodo => ({ tipo: 'evaluacion', id, peso, nota })
const grupo = (id: string, peso: number, hijos: Nodo[]): Nodo => ({
  tipo: 'grupo', id, peso, agregacion: { tipo: 'ponderado' }, hijos,
})

// Ejemplo resuelto de arch.md §7
const ejemplo = (): Nodo =>
  grupo('raiz', 1, [
    grupo('controles', 30, [ev('C1', 1, 5.0), ev('C2', 1, 4.2), ev('C3', 1, null)]),
    grupo('solemnes', 40, [ev('S1', 1, 3.8), ev('S2', 1, null)]),
    grupo('examen', 30, [ev('EX', 1, null)]),
  ])

describe('redondeo', () => {
  it('se aplica una sola vez, desde 2 decimales: 3,95 → 4,0 · 3,90 → 3,9', () => {
    expect(redondear(3.95, CHILE)).toBe(4.0)
    expect(redondear(3.9, CHILE)).toBe(3.9)
    expect(redondear(3.94, CHILE)).toBe(3.9)
    expect(redondear(3.9499999999, CHILE)).toBe(4.0) // 3,95 con error de punto flotante
  })
  it('no es acumulable: 3,946 no pasa por 3,95', () => {
    expect(redondear(3.946, CHILE)).toBe(3.9)
    expect(redondear(3.9449, CHILE)).toBe(3.9)
    expect(redondear(4.0499, CHILE)).toBe(4.0)
  })
  it('truncar intermedios a 2 decimales', () => {
    expect(truncar(3.946, 2)).toBe(3.94)
    expect(truncar(3.95, 2)).toBe(3.95)
    expect(truncar(2.28, 2)).toBe(2.28)
    expect(truncar(-0.356, 2)).toBe(-0.35)
  })
  it('modo truncar', () => {
    expect(redondear(3.99, { ...CHILE, redondeo: 'truncar' })).toBe(3.9)
  })
  it('techo', () => {
    expect(techo(3.7833, 1)).toBe(3.8)
    expect(techo(3.8, 1)).toBe(3.8)
    expect(techo(3.80000000001, 1)).toBe(3.8)
  })
})

describe('resumir (ejemplo §7)', () => {
  const r = resumir(ejemplo(), CHILE)
  it('pesos efectivos suman 1', () => {
    const suma = Object.values(r.pesosEfectivos).reduce((a, b) => a + b, 0)
    expect(suma).toBeCloseTo(1, 12)
    expect(r.pesosEfectivos.C1).toBeCloseTo(0.1, 12)
    expect(r.pesosEfectivos.EX).toBeCloseTo(0.3, 12)
  })
  it('parcial, piso, techo y avance', () => {
    expect(r.parcial).toBeCloseTo(4.2, 9)
    expect(r.piso).toBeCloseTo(2.28, 9)
    expect(r.techo).toBeCloseTo(5.88, 9)
    expect(r.avance).toBeCloseTo(0.4, 9)
    expect(r.advertencias).toEqual([])
  })
})

describe('estimar (ejemplo §7)', () => {
  it('objetivo 4,0 considerando redondeo → 3,8', () => {
    const res = estimar(ejemplo(), CHILE, { objetivo: 4 })
    expect(res.estado).toBe('alcanzable')
    if (res.estado !== 'alcanzable') return
    expect(res.requerida).toBe(3.8)
    expect(res.notaFinalProyectada).toBeCloseTo(3.96, 9)
    expect(redondear(res.notaFinalProyectada, CHILE)).toBe(4.0)
  })
  it('sin considerar redondeo → 3,9', () => {
    const res = estimar(ejemplo(), CHILE, { objetivo: 4, considerarRedondeo: false })
    expect(res.estado === 'alcanzable' && res.requerida).toBe(3.9)
  })
  it('examen bloqueado en 3,0 → 4,6 en C3 y S2', () => {
    const res = estimar(ejemplo(), CHILE, { objetivo: 4, bloqueos: { EX: 3 } })
    expect(res.estado).toBe('alcanzable')
    if (res.estado !== 'alcanzable') return
    expect(res.requeridas).toEqual({ C3: 4.6, S2: 4.6 })
  })
  it('inalcanzable devuelve el máximo', () => {
    const res = estimar(ejemplo(), CHILE, { objetivo: 6.5 })
    expect(res.estado).toBe('inalcanzable')
    if (res.estado === 'inalcanzable') expect(res.maximoAlcanzable).toBeCloseTo(5.88, 9)
  })
  it('asegurado si el piso ya cumple', () => {
    const res = estimar(ejemplo(), CHILE, { objetivo: 2 })
    expect(res.estado).toBe('asegurado')
  })
  it('sin pendientes si todo está bloqueado', () => {
    const res = estimar(ejemplo(), CHILE, { objetivo: 4, bloqueos: { C3: 7, S2: 7, EX: 7 } })
    expect(res.estado).toBe('sin-pendientes')
    if (res.estado === 'sin-pendientes') expect(res.notaFinal).toBeCloseTo(5.88, 9)
  })
})

describe('estructura incompleta', () => {
  it('advierte y normaliza si los componentes no suman 100', () => {
    const raiz = grupo('raiz', 1, [grupo('a', 30, [ev('a1', 1, 6)]), grupo('b', 30, [ev('b1', 1, null)])])
    const r = resumir(raiz, CHILE)
    expect(r.advertencias).toContainEqual({ tipo: 'pesos-no-suman-100', grupoId: 'raiz', suma: 60 })
    expect(r.pesosEfectivos.a1).toBeCloseTo(0.5, 12)
  })
})

describe('invariante: aplicar las notas requeridas cumple el objetivo', () => {
  // Generador pseudoaleatorio determinista (mulberry32) para no depender de fast-check.
  const rng = (seed: number) => () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }

  it('500 estructuras aleatorias', () => {
    const r = rng(42)
    for (let caso = 0; caso < 500; caso++) {
      const nComp = 1 + Math.floor(r() * 4)
      const comps: Nodo[] = []
      const ids: string[] = []
      for (let c = 0; c < nComp; c++) {
        const nEv = 1 + Math.floor(r() * 5)
        const evs: Nodo[] = []
        for (let e = 0; e < nEv; e++) {
          const id = `c${c}e${e}`
          ids.push(id)
          const nota = r() < 0.5 ? Math.round((1 + r() * 6) * 10) / 10 : null
          evs.push(ev(id, 1 + Math.floor(r() * 3), nota))
        }
        comps.push(grupo(`c${c}`, 10 + Math.floor(r() * 50), evs))
      }
      const raiz = grupo('raiz', 1, comps)
      const objetivo = Math.round((1 + r() * 6) * 10) / 10
      const res = estimar(raiz, CHILE, { objetivo })
      if (res.estado !== 'alcanzable') continue
      const final = simular(raiz, CHILE, res.requeridas)
      expect(final).toBeGreaterThanOrEqual(objetivoEfectivo(objetivo, CHILE) - 1e-9)
      expect(redondear(final, CHILE)).toBeGreaterThanOrEqual(objetivo)
      // Minimalidad: una décima menos ya no alcanza
      const menos = Object.fromEntries(Object.keys(res.requeridas).map((k) => [k, res.requerida - 0.1]))
      if (res.requerida - 0.1 >= CHILE.min) {
        expect(redondear(simular(raiz, CHILE, menos), CHILE)).toBeLessThan(objetivo)
      }
    }
  })
})
