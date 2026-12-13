// Reequilibrio de porcentajes entre hermanos (evaluaciones de un componente,
// componentes de un grupo, o el primer nivel de la nota final): al fijar uno,
// el resto se ajusta proporcionalmente para que el total siga siendo 100 %.
// Ejemplo: 33/33/33 → el primero a 60 → 60/20/20.

interface ConPeso {
  id: string
  peso: number
}

/** Fija el peso de `id` (0–100) y reparte lo que queda entre los demás, en proporción a sus pesos actuales. */
export function fijarPeso<T extends ConPeso>(items: T[], id: string, valor: number): T[] {
  const v = Math.min(100, Math.max(0, valor))
  const otros = items.filter((x) => x.id !== id)
  if (otros.length === 0) return items.map((x) => (x.id === id ? { ...x, peso: v } : x))
  const resto = 100 - v
  const suma = otros.reduce((a, x) => a + x.peso, 0)
  return items.map((x) => {
    if (x.id === id) return { ...x, peso: v }
    return { ...x, peso: suma > 0 ? (x.peso / suma) * resto : resto / otros.length }
  })
}

/** Escala todos para que sumen 100 (p. ej. después de quitar uno). */
export function normalizarPesos<T extends ConPeso>(items: T[]): T[] {
  if (items.length === 0) return items
  const suma = items.reduce((a, x) => a + x.peso, 0)
  return items.map((x) => ({ ...x, peso: suma > 0 ? (x.peso / suma) * 100 : 100 / items.length }))
}

/** Agrega un elemento con una parte igual (100 / n) y ajusta el resto en proporción. */
export function agregarConPeso<T extends ConPeso>(items: T[], nuevo: T): T[] {
  const lista = [...items, nuevo]
  return fijarPeso(lista, nuevo.id, 100 / lista.length)
}
