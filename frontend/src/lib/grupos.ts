// Grupos de ponderación opcionales (p. ej. «Nota Controles» = Controles + Examen).
//
// Las operaciones de agrupar/desagrupar CONSERVAN el peso efectivo de cada
// componente en la nota final: solo cambia cómo se expresa. Ejemplo: Controles 30 %
// y Examen 30 % → grupo «Nota Controles» 60 % con Controles 50 % y Examen 50 %.

import type { Componente, Curso, Grupo } from '../types/curso'
import { nuevoId } from './formato'
import { fijarPeso, nivelarPesos, normalizarPesos } from './reequilibrio'

type ConGrupos = Pick<Curso, 'componentes' | 'grupos'>

const miembros = (curso: ConGrupos, grupoId: string) => curso.componentes.filter((c) => c.grupoId === grupoId)

/** Peso (en % de la nota final) de cada componente, considerando su grupo. */
export function pesosFinalesComponentes(curso: ConGrupos): Record<string, number> {
  const res: Record<string, number> = {}
  for (const c of curso.componentes) {
    const g = c.grupoId ? curso.grupos.find((x) => x.id === c.grupoId) : undefined
    if (!g) {
      res[c.id] = c.peso
      continue
    }
    const suma = miembros(curso, g.id).reduce((a, m) => a + m.peso, 0)
    res[c.id] = suma > 0 ? (g.peso * c.peso) / suma : 0
  }
  return res
}

/** Suma del primer nivel (grupos + componentes sin grupo): debería ser 100. */
export function sumaNotaFinal(curso: ConGrupos): number {
  const ids = new Set(curso.grupos.map((g) => g.id))
  return (
    curso.grupos.reduce((a, g) => a + g.peso, 0) +
    curso.componentes.filter((c) => !c.grupoId || !ids.has(c.grupoId)).reduce((a, c) => a + c.peso, 0)
  )
}

export function sumaGrupo(curso: ConGrupos, grupoId: string): number {
  return miembros(curso, grupoId).reduce((a, c) => a + c.peso, 0)
}

/**
 * Reexpresa un grupo a partir de los pesos finales deseados de sus miembros:
 * peso del grupo = suma de los finales; cada miembro = su parte en % del grupo.
 */
function rearmar<T extends ConGrupos>(curso: T, grupoId: string, finales: Record<string, number>): T {
  const ids = Object.keys(finales)
  if (ids.length === 0) return { ...curso, grupos: curso.grupos.filter((g) => g.id !== grupoId) }
  const total = ids.reduce((a, id) => a + finales[id], 0)
  return {
    ...curso,
    grupos: curso.grupos.map((g) => (g.id === grupoId ? { ...g, peso: total } : g)),
    componentes: curso.componentes.map((c) =>
      c.id in finales ? { ...c, grupoId, peso: total > 0 ? (finales[c.id] / total) * 100 : 100 / ids.length } : c,
    ),
  }
}

/** Saca un componente de su grupo (si tiene) conservando su peso en la nota final. */
function sacarDeGrupo<T extends ConGrupos>(curso: T, compId: string): T {
  const comp = curso.componentes.find((c) => c.id === compId)
  if (!comp?.grupoId) return curso
  const finales = pesosFinalesComponentes(curso)
  const grupoId = comp.grupoId
  const resto = Object.fromEntries(miembros(curso, grupoId).filter((m) => m.id !== compId).map((m) => [m.id, finales[m.id]]))
  const sin = { ...curso, componentes: curso.componentes.map((c) => (c.id === compId ? { ...c, grupoId: null, peso: finales[compId] } : c)) }
  return rearmar(sin, grupoId, resto)
}

export const NUEVO_GRUPO = '__nuevo__'

/**
 * Mueve un componente a un grupo existente, a uno nuevo (NUEVO_GRUPO) o lo deja
 * sin grupo (null), conservando los pesos finales de todos los componentes.
 */
export function asignarGrupo<T extends ConGrupos>(curso: T, compId: string, destino: string | null): T {
  const comp = curso.componentes.find((c) => c.id === compId)
  if (!comp || comp.grupoId === destino) return curso
  let res = sacarDeGrupo(curso, compId)
  if (destino === null) return res

  const finales = pesosFinalesComponentes(res)
  let grupoId = destino
  if (destino === NUEVO_GRUPO) {
    const nuevo: Grupo = { id: nuevoId(), nombre: `Nota ${comp.nombre || 'grupo'}`.trim(), peso: 0 }
    res = { ...res, grupos: [...res.grupos, nuevo] }
    grupoId = nuevo.id
  }
  const deseados = Object.fromEntries([...miembros(res, grupoId).map((m) => [m.id, finales[m.id]]), [compId, finales[compId]]])
  return rearmar(res, grupoId, deseados)
}

/** Elimina un grupo: sus componentes quedan sin grupo con el mismo peso final. */
export function eliminarGrupo<T extends ConGrupos>(curso: T, grupoId: string): T {
  const finales = pesosFinalesComponentes(curso)
  return {
    ...curso,
    grupos: curso.grupos.filter((g) => g.id !== grupoId),
    componentes: curso.componentes.map((c) => (c.grupoId === grupoId ? { ...c, grupoId: null, peso: finales[c.id] } : c)),
  }
}

export type Bloque = { tipo: 'grupo'; grupo: Grupo; componentes: Componente[] } | { tipo: 'componente'; componente: Componente }

/** Orden para mostrar: cada grupo en la posición de su primer componente, con sus miembros dentro. */
export function bloques(curso: ConGrupos): Bloque[] {
  const ids = new Set(curso.grupos.map((g) => g.id))
  const vistos = new Set<string>()
  const res: Bloque[] = []
  for (const c of curso.componentes) {
    if (c.grupoId && ids.has(c.grupoId)) {
      if (vistos.has(c.grupoId)) continue
      vistos.add(c.grupoId)
      res.push({ tipo: 'grupo', grupo: curso.grupos.find((g) => g.id === c.grupoId)!, componentes: miembros(curso, c.grupoId) })
    } else res.push({ tipo: 'componente', componente: c })
  }
  // Grupos sin componentes (recién vaciados) al final, para poder borrarlos.
  for (const g of curso.grupos) if (!vistos.has(g.id)) res.push({ tipo: 'grupo', grupo: g, componentes: [] })
  return res
}

// ---------------------------------------------------------------- reequilibrio por nivel

const raizItems = (curso: ConGrupos) => {
  const ids = new Set(curso.grupos.map((g) => g.id))
  return [
    ...curso.grupos.map((g) => ({ id: `g:${g.id}`, peso: g.peso })),
    ...curso.componentes.filter((c) => !c.grupoId || !ids.has(c.grupoId)).map((c) => ({ id: `c:${c.id}`, peso: c.peso })),
  ]
}

function aplicarRaiz<T extends ConGrupos>(curso: T, items: { id: string; peso: number }[]): T {
  const m = new Map(items.map((x) => [x.id, x.peso]))
  return {
    ...curso,
    grupos: curso.grupos.map((g) => (m.has(`g:${g.id}`) ? { ...g, peso: m.get(`g:${g.id}`)! } : g)),
    componentes: curso.componentes.map((c) => (m.has(`c:${c.id}`) ? { ...c, peso: m.get(`c:${c.id}`)! } : c)),
  }
}

/** Cambia el % de la nota final de un grupo o componente sin grupo (los demás no cambian). */
export function fijarPesoRaiz<T extends ConGrupos>(curso: T, ref: { tipo: 'grupo' | 'componente'; id: string }, valor: number): T {
  return aplicarRaiz(curso, fijarPeso(raizItems(curso), `${ref.tipo === 'grupo' ? 'g' : 'c'}:${ref.id}`, valor))
}

export function normalizarRaiz<T extends ConGrupos>(curso: T): T {
  return aplicarRaiz(curso, normalizarPesos(raizItems(curso)))
}

/** Clave de edición de un elemento del primer nivel (la que usa `nivelarRaiz`). */
export const claveRaiz = (tipo: 'grupo' | 'componente', id: string) => `${tipo === 'grupo' ? 'g' : 'c'}:${id}`

/** «Nivelar» el primer nivel: respeta lo editado a mano (`editado(claveRaiz(...))`). */
export function nivelarRaiz<T extends ConGrupos>(curso: T, editado: (clave: string) => boolean): T {
  return aplicarRaiz(curso, nivelarPesos(raizItems(curso), editado))
}

/** «Repartir igual» en el primer nivel. */
export function repartirRaiz<T extends ConGrupos>(curso: T): T {
  const items = raizItems(curso)
  return aplicarRaiz(curso, items.map((x) => ({ ...x, peso: 100 / items.length })))
}

function aplicarGrupo<T extends ConGrupos>(curso: T, items: { id: string; peso: number }[]): T {
  const m = new Map(items.map((x) => [x.id, x.peso]))
  return { ...curso, componentes: curso.componentes.map((c) => (m.has(c.id) ? { ...c, peso: m.get(c.id)! } : c)) }
}

/** Cambia el % (dentro de su grupo) de un componente (los demás no cambian). */
export function fijarPesoEnGrupo<T extends ConGrupos>(curso: T, compId: string, valor: number): T {
  const comp = curso.componentes.find((c) => c.id === compId)
  if (!comp?.grupoId) return curso
  return aplicarGrupo(curso, fijarPeso(miembros(curso, comp.grupoId), compId, valor))
}

export function normalizarGrupo<T extends ConGrupos>(curso: T, grupoId: string): T {
  return aplicarGrupo(curso, normalizarPesos(miembros(curso, grupoId)))
}

/** «Nivelar» un grupo: respeta los componentes editados a mano (`editado(idComponente)`). */
export function nivelarGrupo<T extends ConGrupos>(curso: T, grupoId: string, editado: (id: string) => boolean): T {
  return aplicarGrupo(curso, nivelarPesos(miembros(curso, grupoId), editado))
}

/** «Repartir igual» dentro de un grupo. */
export function repartirGrupo<T extends ConGrupos>(curso: T, grupoId: string): T {
  const m = miembros(curso, grupoId)
  return aplicarGrupo(curso, m.map((x) => ({ ...x, peso: 100 / m.length })))
}

/** Agrega un componente (al primer nivel o a un grupo) con una parte igual (100 / n), sin tocar a sus hermanos. */
export function agregarComponente<T extends ConGrupos>(curso: T, nuevo: Componente): T {
  const ids = new Set(curso.grupos.map((g) => g.id))
  if (nuevo.grupoId && ids.has(nuevo.grupoId)) {
    const ultimo = curso.componentes.map((c) => c.grupoId).lastIndexOf(nuevo.grupoId)
    const componentes = [...curso.componentes.slice(0, ultimo + 1), nuevo, ...curso.componentes.slice(ultimo + 1)]
    const conNuevo = { ...curso, componentes }
    return fijarPesoEnGrupo(conNuevo, nuevo.id, 100 / miembros(conNuevo, nuevo.grupoId).length)
  }
  const conNuevo = { ...curso, componentes: [...curso.componentes, { ...nuevo, grupoId: null }] }
  return fijarPesoRaiz(conNuevo, { tipo: 'componente', id: nuevo.id }, 100 / raizItems(conNuevo).length)
}

/** Quita un componente sin reajustar a sus hermanos (el total se corrige con «Nivelar»). */
export function quitarComponente<T extends ConGrupos>(curso: T, compId: string): T {
  const comp = curso.componentes.find((c) => c.id === compId)
  if (!comp) return curso
  const componentes = curso.componentes.filter((c) => c.id !== compId)
  // Si su grupo quedó vacío, el grupo se elimina.
  return { ...curso, componentes, grupos: curso.grupos.filter((g) => componentes.some((c) => c.grupoId === g.id)) }
}
