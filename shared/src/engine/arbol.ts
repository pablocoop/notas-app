import type { Advertencia, Nodo } from './types'

export interface HojaEfectiva {
  id: string
  alfa: number
  nota: number | null
}

const TOLERANCIA_SUMA = 0.01

/**
 * Recorre el árbol y calcula el peso efectivo α de cada evaluación:
 * el producto de los pesos normalizados desde la raíz (Σα = 1 si hay pesos > 0).
 *
 * Convención v1: los pesos de los hijos directos de la raíz (componentes) se
 * expresan en porcentaje y deberían sumar 100; los pesos dentro de un
 * componente son relativos entre sí (1, 1, 1 = partes iguales).
 */
export function pesosEfectivos(raiz: Nodo): { hojas: HojaEfectiva[]; advertencias: Advertencia[] } {
  const hojas: HojaEfectiva[] = []
  const advertencias: Advertencia[] = []

  const visitar = (nodo: Nodo, alfa: number, profundidad: number) => {
    if (nodo.tipo === 'evaluacion') {
      hojas.push({ id: nodo.id, alfa, nota: nodo.nota })
      return
    }
    if (nodo.hijos.length === 0) {
      if (profundidad > 0) advertencias.push({ tipo: 'grupo-vacio', grupoId: nodo.id })
      return
    }
    const simple = nodo.agregacion.tipo === 'simple'
    const pesos = nodo.hijos.map((h) => (simple ? 1 : Math.max(0, h.peso)))
    const suma = pesos.reduce((a, b) => a + b, 0)

    if (profundidad === 0 && !simple && Math.abs(suma - 100) > TOLERANCIA_SUMA) {
      advertencias.push({ tipo: 'pesos-no-suman-100', grupoId: nodo.id, suma })
    }
    if (suma <= 0) {
      advertencias.push({ tipo: 'grupo-sin-peso', grupoId: nodo.id })
      nodo.hijos.forEach((h) => visitar(h, 0, profundidad + 1))
      return
    }
    nodo.hijos.forEach((h, i) => visitar(h, (alfa * pesos[i]) / suma, profundidad + 1))
  }

  visitar(raiz, 1, 0)
  if (hojas.length === 0) advertencias.push({ tipo: 'sin-evaluaciones' })
  return { hojas, advertencias }
}
