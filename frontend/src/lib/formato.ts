import { redondear, truncar, type Escala } from '@notas/shared'

const LOCALE = 'es-CL'

/**
 * Valor intermedio (promedios, piso, techo, referencias): con un decimal más que la
 * escala (2 en 1,0–7,0), truncado, nunca redondeado. 3,946 → «3,94» · 4,2 → «4,2».
 */
export function fmtCalculo(valor: number, escala: Escala): string {
  const d = escala.decimales + 1
  return truncar(valor, d).toLocaleString(LOCALE, { minimumFractionDigits: Math.min(1, d), maximumFractionDigits: d })
}

/** Nota de la escala (notas de evaluaciones, meta) o nota final ya redondeada una sola vez. */
export function fmtNota(valor: number, escala: Escala): string {
  return redondear(valor, escala).toLocaleString(LOCALE, {
    minimumFractionDigits: escala.decimales,
    maximumFractionDigits: escala.decimales,
  })
}

/** Formatea sin redondeo institucional, con decimales extra (para valores exactos). */
export function fmtExacto(valor: number, decimales = 2): string {
  return valor.toLocaleString(LOCALE, { minimumFractionDigits: decimales, maximumFractionDigits: decimales })
}

export function fmtPct(fraccion: number, decimales = 0): string {
  return `${(fraccion * 100).toLocaleString(LOCALE, { maximumFractionDigits: decimales, minimumFractionDigits: 0 })} %`
}

/** Acepta coma o punto decimal. Devuelve null si está vacío y NaN si no es número. */
export function parseNumero(texto: string): number | null {
  const t = texto.trim().replace(',', '.')
  if (t === '') return null
  if (!/^-?\d*\.?\d*$/.test(t) || t === '.' || t === '-') return Number.NaN
  return Number(t)
}

export function nuevoId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    try {
      return crypto.randomUUID()
    } catch {
      /* contexto no seguro: usa el respaldo */
    }
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}
