// Porcentajes entre hermanos (evaluaciones de un componente, componentes de un grupo, o el
// primer nivel de la nota final).
//
// Escribir un porcentaje cambia SOLO ese porcentaje: nada se reajusta por su cuenta, para no
// pisar lo que se escribió a mano. Si el total no es 100 %, el botón «Nivelar» lo corrige:
//   - ajusta en proporción los porcentajes que NO se modificaron a mano en esta edición,
//     para completar lo que falta (o quitar lo que sobra);
//   - si no hay ninguno sin modificar, o lo modificado ya suma más de 100 %, escala todos.
// Ejemplo: 33/33/33 → el primero a 60 y el segundo a 30 → «Nivelar» → 60/30/10.

interface ConPeso {
  id: string
  peso: number
}

const acotar = (v: number) => Math.min(100, Math.max(0, v))
const sumar = (items: { peso: number }[]) => items.reduce((a, x) => a + x.peso, 0)

/** Estado del total: 'falta' (< 100 %), 'ok' o 'sobra' (> 100 %). */
export type EstadoSuma = 'falta' | 'ok' | 'sobra'
export function estadoSuma(suma: number): EstadoSuma {
  if (Math.abs(suma - 100) <= 0.01) return 'ok'
  return suma < 100 ? 'falta' : 'sobra'
}

/** Cambia el peso de `id` (acotado a 0–100) sin tocar a los demás. */
export function fijarPeso<T extends ConPeso>(items: T[], id: string, valor: number): T[] {
  return items.map((x) => (x.id === id ? { ...x, peso: acotar(valor) } : x))
}

/** Escala todos para que sumen 100. */
export function normalizarPesos<T extends ConPeso>(items: T[]): T[] {
  if (items.length === 0) return items
  const suma = sumar(items)
  return items.map((x) => ({ ...x, peso: suma > 0 ? (x.peso / suma) * 100 : 100 / items.length }))
}

/**
 * Deja el total en 100 %, respetando lo escrito a mano (`editado(id)`): ajusta en proporción
 * los demás para completar lo que falta. Si no hay ninguno sin editar, o lo editado ya pasa
 * de 100 %, escala todos en proporción.
 */
export function nivelarPesos<T extends ConPeso>(items: T[], editado: (id: string) => boolean): T[] {
  const libres = items.filter((x) => !editado(x.id))
  const resto = 100 - sumar(items.filter((x) => editado(x.id)))
  if (libres.length === 0 || resto < -0.005) return normalizarPesos(items)
  const r = Math.max(0, resto)
  const sumaLibres = sumar(libres)
  return items.map((x) => {
    if (editado(x.id)) return x
    return { ...x, peso: sumaLibres > 0 ? (x.peso / sumaLibres) * r : r / libres.length }
  })
}

/** Agrega un elemento con una parte igual (100 / n) sin tocar a los demás. */
export function agregarConPeso<T extends ConPeso>(items: T[], nuevo: T): T[] {
  return [...items, { ...nuevo, peso: 100 / (items.length + 1) }]
}
