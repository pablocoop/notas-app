import type { ReactNode } from 'react'
import type { Componente, Curso } from '../../types/curso'
import { bloques, pesosFinalesComponentes } from '../../lib/grupos'

const pct = (v: number) => `${Number(v.toFixed(2)).toLocaleString('es-CL')} %`

/** Encabezado de un componente: nombre y cuánto pesa en la nota final (y en su grupo, si tiene). */
export function EncabezadoComponente({ comp, pesoFinal, enGrupo }: { comp: Componente; pesoFinal: number; enGrupo: boolean }) {
  return (
    <div className="flex items-center justify-between gap-2 border-b border-linea bg-papel/60 px-4 py-2">
      <p className="font-medium">{comp.nombre || 'Sin nombre'}</p>
      <p className="tabular text-right text-sm text-tenue">
        {pct(pesoFinal)} de la final
        {enGrupo && <span className="block text-[11px]">{pct(comp.peso)} del grupo</span>}
      </p>
    </div>
  )
}

/**
 * Lista los componentes de un curso; los que pertenecen a un grupo de ponderación
 * se muestran juntos bajo el encabezado del grupo.
 */
export function PorBloques({ curso, render }: { curso: Curso; render: (comp: Componente, pesoFinal: number, enGrupo: boolean) => ReactNode }) {
  const finales = pesosFinalesComponentes(curso)
  return (
    <div className="space-y-3">
      {bloques(curso).map((b) =>
        b.tipo === 'componente' ? (
          <div key={b.componente.id}>{render(b.componente, finales[b.componente.id] ?? 0, false)}</div>
        ) : (
          <section key={b.grupo.id} aria-label={b.grupo.nombre} className="rounded-2xl border border-acento/25 bg-acento-suave/40 p-2 sm:p-3">
            <div className="flex items-baseline justify-between gap-2 px-1 pb-2">
              <p className="font-semibold">{b.grupo.nombre || 'Grupo'}</p>
              <p className="tabular text-sm text-tenue">{pct(b.grupo.peso)} de la final</p>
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
