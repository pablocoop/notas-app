// Expresión para verificar la nota final en una calculadora de celular.
// Sigue la estructura del curso (grupos → componentes → evaluaciones) con los
// valores de la simulación: nota rendida, fijada o necesaria.
//   (60*((60*((5,5+4,2+2,8)/3)+40*2,8)/100)+40*((6,3+6,3+2,8+2,8)/4))/100

import type { Curso } from '../types/curso'
import { bloques } from './grupos'

export type Separador = ',' | '.'

const num = (v: number, sep: Separador) => {
  // Hasta 4 decimales, sin ceros sobrantes (las notas suelen tener 1 o 2).
  const s = String(Number(v.toFixed(4)))
  return sep === ',' ? s.replace('.', ',') : s
}

/** Combina términos con sus pesos: promedio simple si son iguales, ponderado si no. */
function combinar(items: { peso: number; expr: string }[], sep: Separador): string {
  if (items.length === 0) return '0'
  if (items.length === 1) return items[0].expr
  const iguales = items.every((x) => Math.abs(x.peso - items[0].peso) < 1e-9)
  if (iguales) return `(${items.map((x) => x.expr).join('+')})/${items.length}`
  const suma = items.reduce((a, x) => a + x.peso, 0)
  return `(${items.map((x) => `${num(x.peso, sep)}*${envolver(x.expr)}`).join('+')})/${num(suma, sep)}`
}

/** Pone paréntesis a una subexpresión compuesta para multiplicarla sin ambigüedad. */
const envolver = (expr: string) => (/^[\d.,]+$/.test(expr) || (expr.startsWith('(') && cierraAlFinal(expr) && !expr.includes(')/')) ? expr : `(${expr})`)

function cierraAlFinal(expr: string): boolean {
  let nivel = 0
  for (let i = 0; i < expr.length; i++) {
    if (expr[i] === '(') nivel++
    else if (expr[i] === ')') {
      nivel--
      if (nivel === 0 && i < expr.length - 1) return false
    }
  }
  return true
}

/**
 * @param valores nota de cada evaluación pendiente (fijada o necesaria)
 */
export function expresionCalculadora(curso: Pick<Curso, 'componentes' | 'grupos'>, valores: Record<string, number>, sep: Separador = ','): string {
  const exprComp = (id: string) => {
    const c = curso.componentes.find((x) => x.id === id)!
    return combinar(
      c.evaluaciones.map((e) => ({ peso: e.peso, expr: num(e.nota ?? valores[e.id] ?? 0, sep) })),
      sep,
    )
  }
  const raiz = bloques(curso).map((b) =>
    b.tipo === 'componente'
      ? { peso: b.componente.peso, expr: exprComp(b.componente.id) }
      : { peso: b.grupo.peso, expr: combinar(b.componentes.map((c) => ({ peso: c.peso, expr: exprComp(c.id) })), sep) },
  )
  return combinar(raiz, sep)
}

/** Evalúa la expresión (solo números, + * / y paréntesis) para comprobarla. */
export function evaluarExpresion(expr: string): number {
  const limpia = expr.replace(/,/g, '.')
  if (!/^[\d.+*/()]+$/.test(limpia)) throw new Error('expresión inválida')
  let i = 0
  const numero = (): number => {
    if (limpia[i] === '(') {
      i++
      const v = suma()
      i++ // ')'
      return v
    }
    const m = /^\d+(\.\d+)?/.exec(limpia.slice(i))!
    i += m[0].length
    return Number(m[0])
  }
  const producto = (): number => {
    let v = numero()
    while (limpia[i] === '*' || limpia[i] === '/') v = limpia[i++] === '*' ? v * numero() : v / numero()
    return v
  }
  const suma = (): number => {
    let v = producto()
    while (limpia[i] === '+') {
      i++
      v += producto()
    }
    return v
  }
  return suma()
}
