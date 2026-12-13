// Análisis de escenarios: distintas formas de repartir las notas pendientes para
// alcanzar la meta, cada una con su viabilidad respecto de tu rendimiento.
//
// Referencia de cada evaluación pendiente = tu promedio en ese componente (sus
// hermanas ya rendidas); si no hay, tu promedio general; si tampoco, la nota de
// aprobación. La viabilidad mide cuánto te exige cada escenario por encima de ella.

import { pesosEfectivos } from './arbol'
import { objetivoEfectivo } from './calculo'
import { EPS, acotar, techo } from './redondeo'
import type { Escala, Nodo } from './types'

export type Viabilidad = 'muy-viable' | 'viable' | 'exigente' | 'muy-exigente'

export type IdEscenario = 'parejo' | 'tendencia' | 'mayor-peso' | 'menor-peso'

export interface PendienteAnalizada {
  id: string
  nombre?: string
  /** Peso efectivo en la nota final (0..1). */
  alfa: number
  /** Tu referencia para esta evaluación (exacta, sin redondear). */
  referencia: number
  /** Nota mínima que basta aquí si todas las demás pendientes salen con la máxima. */
  minimoCritico: number
  /** Cuánto sube la nota final por cada paso de la escala (0,1 en 1–7) en esta evaluación. */
  aportePorPaso: number
}

export interface Escenario {
  id: IdEscenario
  valores: Record<string, number>
  /** Nota final (sin redondear) con estos valores. */
  final: number
  /** Nota más alta exigida. */
  maxima: number
  /** Mayor exceso sobre tu referencia (negativo = todo bajo tu referencia). */
  maxExceso: number
  /** Exceso medio ponderado por peso (solo lo que supera tu referencia). */
  esfuerzo: number
  viabilidad: Viabilidad
  /** Solo «tendencia»: cuánto se sube (o baja) sobre tu referencia en cada evaluación. */
  delta?: number
}

export type Analisis =
  | { estado: 'sin-pendientes'; final: number }
  | { estado: 'asegurado' | 'inalcanzable' | 'abierto'; objetivoEfectivo: number; actual: number; pendiente: number; piso: number; techo: number; pendientes: PendienteAnalizada[]; escenarios: Escenario[]; recomendado: IdEscenario | null }

interface Hoja {
  id: string
  nombre?: string
  padre: string
  peso: number
  nota: number | null
}

function hojas(raiz: Nodo): Hoja[] {
  const res: Hoja[] = []
  const visitar = (n: Nodo, padre: string) => {
    if (n.tipo === 'evaluacion') res.push({ id: n.id, nombre: n.nombre, padre, peso: n.peso, nota: n.nota })
    else n.hijos.forEach((h) => visitar(h, n.id))
  }
  visitar(raiz, raiz.id)
  return res
}

const NIVELES: Viabilidad[] = ['muy-viable', 'viable', 'exigente', 'muy-exigente']

export function analizar(raiz: Nodo, escala: Escala, req: { objetivo: number; considerarRedondeo?: boolean }): Analisis {
  const { hojas: efectivas } = pesosEfectivos(raiz)
  const total = efectivas.reduce((a, h) => a + h.alfa, 0)
  const alfa = new Map(efectivas.map((h) => [h.id, total > EPS ? h.alfa / total : 0]))
  const todas = hojas(raiz).map((h) => ({ ...h, alfa: alfa.get(h.id) ?? 0 }))

  const rendidas = todas.filter((h) => h.nota !== null)
  const K = rendidas.reduce((a, h) => a + h.alfa * (h.nota as number), 0)
  const aRendido = rendidas.reduce((a, h) => a + h.alfa, 0)
  const general = aRendido > EPS ? K / aRendido : escala.aprobacion
  const pend = todas.filter((h) => h.nota === null && h.alfa > EPS)
  const A = pend.reduce((a, h) => a + h.alfa, 0)
  if (A <= EPS) return { estado: 'sin-pendientes', final: K }

  const f = 10 ** escala.decimales
  const paso = 1 / f
  // Mayor nota de la escala que no supera v (para no exigir más que tu referencia).
  const bajoGrilla = (v: number) => Math.floor(v * f + EPS) / f
  const T = objetivoEfectivo(req.objetivo, escala, req.considerarRedondeo ?? true)
  const piso = K + A * escala.min
  const techoFinal = K + A * escala.max

  const referencia = (h: Hoja) => {
    const hermanas = rendidas.filter((x) => x.padre === h.padre)
    const peso = hermanas.reduce((a, x) => a + x.alfa, 0)
    const r = peso > EPS ? hermanas.reduce((a, x) => a + x.alfa * (x.nota as number), 0) / peso : general
    // Exacta: los cálculos intermedios no se redondean.
    return acotar(r, escala.min, escala.max)
  }

  const pendientes: PendienteAnalizada[] = pend
    .map((h) => {
      const resto = A - h.alfa
      const m = (T - K - resto * escala.max) / h.alfa
      return {
        id: h.id,
        nombre: h.nombre,
        alfa: h.alfa,
        referencia: referencia(h),
        minimoCritico: acotar(techo(m, escala.decimales), escala.min, Number.POSITIVE_INFINITY),
        aportePorPaso: h.alfa * paso,
      }
    })
    .sort((a, b) => b.alfa - a.alfa)

  const base = { objetivoEfectivo: T, actual: K, pendiente: A, piso, techo: techoFinal, pendientes }
  if (piso >= T - EPS) return { estado: 'asegurado', ...base, escenarios: [], recomendado: null }
  if (techoFinal < T - EPS) return { estado: 'inalcanzable', ...base, escenarios: [], recomendado: null }

  const rango = escala.max - escala.min
  const finalDe = (valores: Record<string, number>) => K + pendientes.reduce((a, p) => a + p.alfa * valores[p.id], 0)

  const evaluar = (id: IdEscenario, valores: Record<string, number>, delta?: number): Escenario => {
    const excesos = pendientes.map((p) => valores[p.id] - p.referencia)
    const maxExceso = Math.max(...excesos)
    const esfuerzo = pendientes.reduce((a, p, i) => a + p.alfa * Math.max(0, excesos[i]), 0) / A
    const viabilidad: Viabilidad =
      maxExceso <= EPS ? 'muy-viable' : maxExceso <= 0.1 * rango + EPS ? 'viable' : maxExceso <= 0.25 * rango + EPS ? 'exigente' : 'muy-exigente'
    return { id, valores, final: finalDe(valores), maxima: Math.max(...pendientes.map((p) => valores[p.id])), maxExceso, esfuerzo, viabilidad, ...(delta !== undefined ? { delta } : {}) }
  }

  // Parejo: la misma nota en todo lo pendiente (minimiza la nota más alta exigida).
  const x = acotar(techo((T - K) / A, escala.decimales), escala.min, escala.max)
  const parejo = Object.fromEntries(pendientes.map((p) => [p.id, x]))

  // Tu tendencia: referencia + δ (mismo ajuste en todas), con δ mínimo que alcanza la meta.
  const conDelta = (d: number) => pendientes.reduce((a, p) => a + p.alfa * acotar(p.referencia + d, escala.min, escala.max), 0)
  let lo = -rango
  let hi = rango
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2
    if (K + conDelta(mid) >= T) hi = mid
    else lo = mid
  }
  const tendencia = Object.fromEntries(pendientes.map((p) => [p.id, acotar(techo(p.referencia + hi, escala.decimales), escala.min, escala.max)]))

  // Priorizar por peso: todas parten en la mínima; se suben en orden primero hasta tu
  // referencia y luego hasta la máxima, hasta alcanzar la meta.
  const priorizar = (orden: PendienteAnalizada[]) => {
    const v: Record<string, number> = Object.fromEntries(orden.map((p) => [p.id, escala.min]))
    let acumulado = K + A * escala.min
    for (const tope of [(p: PendienteAnalizada) => Math.max(bajoGrilla(p.referencia), escala.min), () => escala.max]) {
      for (const p of orden) {
        const falta = T - acumulado
        if (falta <= EPS) return v
        const nivel = tope(p)
        if (nivel <= v[p.id]) continue
        const aporte = p.alfa * (nivel - v[p.id])
        if (aporte >= falta - EPS) {
          const nuevo = acotar(techo(v[p.id] + falta / p.alfa, escala.decimales), escala.min, escala.max)
          acumulado += p.alfa * (nuevo - v[p.id])
          v[p.id] = nuevo
          return v
        }
        acumulado += aporte
        v[p.id] = nivel
      }
    }
    return v
  }
  const mayor = priorizar(pendientes)
  const menor = priorizar([...pendientes].reverse())

  const escenarios = [evaluar('parejo', parejo), evaluar('tendencia', tendencia, techo(hi, escala.decimales)), evaluar('mayor-peso', mayor), evaluar('menor-peso', menor)]
  const mejor = [...escenarios].sort(
    (a, b) => NIVELES.indexOf(a.viabilidad) - NIVELES.indexOf(b.viabilidad) || a.esfuerzo - b.esfuerzo || a.maxExceso - b.maxExceso,
  )[0]
  return { estado: 'abierto', ...base, escenarios, recomendado: mejor.id }
}
