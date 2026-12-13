import type { ReactNode } from 'react'
import type { Componente, Curso } from '../../types/curso'
import { bloques, pesosFinalesComponentes } from '../../lib/grupos'
import { fmtCalculo } from '../../lib/formato'
import type { NotaBloque } from '../../lib/estado'

const pct = (v: number) => `${Number(v.toFixed(2)).toLocaleString('es-CL')} %`

/** Etiqueta de la nota de un bloque: proyectada (simulador) o parcial (lo rendido). */
function NotaDeBloque({ nota, modo, escala }: { nota?: NotaBloque; modo: 'proyectada' | 'actual'; escala: Curso['escala'] }) {
  if (!nota) return null
  const etiqueta = nota.nota === null ? 'sin notas' : modo === 'proyectada' && nota.completa ? 'nota proyectada' : nota.completa ? 'nota' : 'promedio parcial'
  return (
    <p className="text-right">
      <span className="tabular block text-lg font-semibold leading-tight">{nota.nota === null ? '—' : fmtCalculo(nota.nota, escala)}</span>
      <span className="block text-[10px] uppercase tracking-wide text-tenue">{etiqueta}</span>
    </p>
  )
}

/** Encabezado de un componente: nombre, cuánto pesa en la nota final (y en su grupo) y su nota. */
export function EncabezadoComponente(props: { comp: Componente; pesoFinal: number; enGrupo: boolean; nota?: NotaBloque; modo: 'proyectada' | 'actual'; escala: Curso['escala'] }) {
  const { comp, pesoFinal, enGrupo, nota, modo, escala } = props
  return (
    <div className="flex items-center justify-between gap-3 border-b border-linea bg-papel/60 px-4 py-2">
      <div className="min-w-0">
        <p className="truncate font-medium">{comp.nombre || 'Sin nombre'}</p>
        <p className="tabular text-xs text-tenue">
          vale {pct(pesoFinal)} de la nota final{enGrupo && ` · ${pct(comp.peso)} del grupo`}
        </p>
      </div>
      <NotaDeBloque nota={nota} modo={modo} escala={escala} />
    </div>
  )
}

/**
 * Lista los componentes de un curso; los que pertenecen a un grupo de ponderación
 * se muestran juntos bajo el encabezado del grupo, con su nota y su %.
 */
export function PorBloques(props: {
  curso: Curso
  notas?: Record<string, NotaBloque>
  modo?: 'proyectada' | 'actual'
  render: (comp: Componente, pesoFinal: number, enGrupo: boolean) => ReactNode
}) {
  const { curso, notas, modo = 'actual', render } = props
  const finales = pesosFinalesComponentes(curso)
  return (
    <div className="space-y-3">
      {bloques(curso).map((b) =>
        b.tipo === 'componente' ? (
          <div key={b.componente.id}>{render(b.componente, finales[b.componente.id] ?? 0, false)}</div>
        ) : (
          <section key={b.grupo.id} aria-label={b.grupo.nombre} className="rounded-2xl border border-acento/25 bg-acento-suave/40 p-2 sm:p-3">
            <div className="flex items-center justify-between gap-3 px-1 pb-2">
              <div className="min-w-0">
                <p className="truncate font-semibold">{b.grupo.nombre || 'Grupo'}</p>
                <p className="tabular text-xs text-tenue">vale {pct(b.grupo.peso)} de la nota final</p>
              </div>
              <NotaDeBloque nota={notas?.[b.grupo.id]} modo={modo} escala={curso.escala} />
            </div>
            <div className="space-y-2">
              {b.componentes.map((c) => (
                <div key={c.id}>{render(c, finales[c.id] ?? 0, true)}</div>
              ))}
            </div>
          </section>
        ),
      )}
    </div>
  )
}
