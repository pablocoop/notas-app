import { pesosEfectivos, type HojaEfectiva } from './arbol'
import { EPS, acotar, redondear, techo } from './redondeo'
import type { Escala, Nodo, Resumen, ResultadoEstimacion, SolicitudEstimacion } from './types'

/**
 * Normaliza α para que sume 1 aun si la estructura está incompleta
 * (p. ej. componentes que suman 90 %). Así piso/techo/estimación siguen
 * siendo coherentes con la escala; la advertencia queda en el resumen.
 */
function hojasNormalizadas(raiz: Nodo): ReturnType<typeof pesosEfectivos> {
  const r = pesosEfectivos(raiz)
  const total = r.hojas.reduce((a, h) => a + h.alfa, 0)
  if (total > EPS && Math.abs(total - 1) > EPS) {
    r.hojas = r.hojas.map((h) => ({ ...h, alfa: h.alfa / total }))
  }
  return r
}

function separar(hojas: HojaEfectiva[], bloqueos: Record<string, number> = {}) {
  let K = 0
  let aEvaluado = 0
  let aBloqueado = 0
  const libres: HojaEfectiva[] = []
  for (const h of hojas) {
    if (h.nota !== null) {
      K += h.alfa * h.nota
      aEvaluado += h.alfa
    } else if (bloqueos[h.id] !== undefined) {
      K += h.alfa * bloqueos[h.id]
      aBloqueado += h.alfa
    } else {
      libres.push(h)
    }
  }
  const A = libres.reduce((a, h) => a + h.alfa, 0)
  return { K, aEvaluado, aBloqueado, libres, A }
}

export function resumir(raiz: Nodo, escala: Escala): Resumen {
  const { hojas, advertencias } = hojasNormalizadas(raiz)
  const { K, aEvaluado, A } = separar(hojas)
  return {
    parcial: aEvaluado > EPS ? K / aEvaluado : null,
    piso: K + A * escala.min,
    techo: K + A * escala.max,
    avance: aEvaluado,
    pesosEfectivos: Object.fromEntries(hojas.map((h) => [h.id, h.alfa])),
    advertencias,
  }
}

/**
 * Nota final (sin redondear) usando las notas registradas y, para las
 * pendientes, los valores hipotéticos dados. Las pendientes sin valor
 * hipotético se cuentan con la nota mínima.
 */
export function simular(raiz: Nodo, escala: Escala, hipoteticas: Record<string, number>): number {
  const { hojas } = hojasNormalizadas(raiz)
  const { K, libres } = separar(hojas, hipoteticas)
  return K + libres.reduce((a, h) => a + h.alfa * escala.min, 0)
}

/** Objetivo efectivo T' considerando el redondeo institucional. */
export function objetivoEfectivo(objetivo: number, escala: Escala, considerarRedondeo = true): number {
  if (!considerarRedondeo || escala.redondeo === 'truncar') return objetivo
  return objetivo - 0.5 * 10 ** -escala.decimales
}

/**
 * Estrategia uniforme: la misma nota en todas las pendientes libres.
 * Entre las combinaciones que cumplen el objetivo, minimiza la nota más alta exigida.
 */
export function estimar(raiz: Nodo, escala: Escala, req: SolicitudEstimacion): ResultadoEstimacion {
  const { hojas } = hojasNormalizadas(raiz)
  const bloqueos = Object.fromEntries(
    Object.entries(req.bloqueos ?? {}).map(([id, v]) => [id, acotar(v, escala.min, escala.max)]),
  )
  const { K, libres, A } = separar(hojas, bloqueos)
  const libresIds = libres.map((h) => h.id)

  if (A <= EPS) {
    return { estado: 'sin-pendientes', notaFinal: K + A * escala.min }
  }

  const T = objetivoEfectivo(req.objetivo, escala, req.considerarRedondeo ?? true)
  const x = (T - K) / A
  const xReq = techo(x, escala.decimales)

  if (xReq <= escala.min + EPS) {
    return { estado: 'asegurado', notaFinalMinima: K + A * escala.min, libres: libresIds }
  }
  if (xReq > escala.max + EPS) {
    return { estado: 'inalcanzable', maximoAlcanzable: K + A * escala.max, libres: libresIds }
  }
  return {
    estado: 'alcanzable',
    requerida: xReq,
    requeridas: Object.fromEntries(libresIds.map((id) => [id, xReq])),
    notaFinalProyectada: K + A * xReq,
  }
}

/** Nota final redondeada según la escala (para presentar). */
export function notaPresentada(valor: number, escala: Escala): number {
  return redondear(valor, escala)
}
