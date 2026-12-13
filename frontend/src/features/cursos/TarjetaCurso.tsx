import { Link } from 'react-router-dom'
import { Lock } from 'lucide-react'
import { objetivoEfectivo, redondear, type ResultadoEstimacion } from '@notas/shared'
import { simulacionDe, useCursos } from '../../store/cursos'
import { CLASES_TONO, ETIQUETA_TONO, bloqueosVigentes, estadoCurso, proyeccion, tonoDe } from '../../lib/estado'
import { fmtNota, fmtPct } from '../../lib/formato'
import { bloques, pesosFinalesComponentes } from '../../lib/grupos'
import type { Componente, Curso } from '../../types/curso'

const pct = (v: number) => `${Number(v.toFixed(1)).toLocaleString('es-CL')} %`

/** Promedio (ponderado por su %) de las evaluaciones ya rendidas de un componente. */
function promedioComponente(c: Componente): number | null {
  const rendidas = c.evaluaciones.filter((e) => e.nota !== null)
  const peso = rendidas.reduce((a, e) => a + e.peso, 0)
  if (rendidas.length === 0) return null
  return peso > 0 ? rendidas.reduce((a, e) => a + e.peso * (e.nota as number), 0) / peso : rendidas.reduce((a, e) => a + (e.nota as number), 0) / rendidas.length
}

function textoNecesaria(r: ResultadoEstimacion, curso: Curso): { valor: string; detalle: string } {
  const e = curso.escala
  switch (r.estado) {
    case 'alcanzable':
      return { valor: fmtNota(r.requerida, e), detalle: 'en cada pendiente' }
    case 'asegurado':
      return { valor: fmtNota(e.min, e), detalle: 'ya está asegurada' }
    case 'inalcanzable':
      return { valor: '—', detalle: `máx. posible ${fmtNota(r.maximoAlcanzable, e)}` }
    case 'sin-pendientes':
      return { valor: '—', detalle: 'nada pendiente' }
  }
}

export function TarjetaCurso({ curso }: { curso: Curso }) {
  const sim = useCursos((s) => simulacionDe(s, curso.id))
  const e = curso.escala
  const fijadas = bloqueosVigentes(curso, sim.bloqueos)
  const nFijadas = Object.keys(fijadas).length
  // Mínima necesaria: sin notas fijadas. Simulada: con lo fijado en el simulador.
  const base = estadoCurso(curso, {}, sim.considerarRedondeo)
  const conFijadas = proyeccion(curso, fijadas, sim.considerarRedondeo)
  // La etiqueta describe la situación real (sin notas fijadas); la simulada se colorea aparte.
  const tono = tonoDe(base.estimacion, curso)
  const simuladaAlcanza = conFijadas.final >= objetivoEfectivo(curso.notaObjetivo, e, sim.considerarRedondeo) - 1e-9
  const necesaria = textoNecesaria(base.estimacion, curso)
  const finales = pesosFinalesComponentes(curso)
  const fijadasPorComp = (c: Componente) => c.evaluaciones.filter((x) => x.id in fijadas).length
  const nEval = curso.componentes.reduce((a, c) => a + c.evaluaciones.length, 0)

  const filaComponente = (c: Componente, sangria: boolean) => {
    const prom = promedioComponente(c)
    const nf = fijadasPorComp(c)
    return (
      <li key={c.id} className={`flex items-baseline justify-between gap-2 ${sangria ? 'pl-3' : ''}`}>
        <span className="min-w-0 truncate">
          {c.nombre || 'Sin nombre'} <span className="tabular text-tenue">{pct(finales[c.id] ?? 0)}</span>
          {nf > 0 && (
            <span className="ml-1 inline-flex items-center gap-0.5 text-acento" title={`${nf} nota(s) fijada(s) en el simulador`}>
              <Lock className="size-3" aria-hidden />
              {nf}
            </span>
          )}
        </span>
        <span className="tabular shrink-0 text-tenue">{prom === null ? 'pendiente' : `prom. ${fmtNota(prom, e)}`}</span>
      </li>
    )
  }

  return (
    <Link
      to={`/curso/${curso.id}`}
      className="flex h-full flex-col rounded-xl border border-linea bg-white p-4 shadow-sm transition hover:-translate-y-0.5 hover:border-acento/40 hover:shadow-md"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate font-semibold">{curso.nombre}</p>
          <p className="text-xs text-tenue">
            {curso.codigo ? `${curso.codigo} · ` : ''}
            {nEval} evaluaciones · meta {fmtNota(curso.notaObjetivo, e)}
          </p>
        </div>
        <span className={`shrink-0 rounded-full border px-2 py-0.5 text-xs font-medium ${CLASES_TONO[tono]}`}>{ETIQUETA_TONO[tono]}</span>
      </div>

      <ul className="mt-3 space-y-0.5 text-xs" aria-label="Componentes">
        {bloques(curso).map((b) =>
          b.tipo === 'componente' ? (
            filaComponente(b.componente, false)
          ) : (
            <li key={b.grupo.id}>
              <p className="flex justify-between gap-2 font-medium">
                <span className="truncate">{b.grupo.nombre || 'Grupo'}</span>
                <span className="tabular text-tenue">{pct(b.grupo.peso)}</span>
              </p>
              <ul className="space-y-0.5">{b.componentes.map((c) => filaComponente(c, true))}</ul>
            </li>
          ),
        )}
      </ul>

      <dl className="mt-auto grid grid-cols-3 gap-2 border-t border-linea pt-3 text-xs">
        <div>
          <dt className="text-tenue">Promedio actual</dt>
          <dd className="tabular text-lg font-semibold">{base.resumen.parcial === null ? '—' : fmtNota(base.resumen.parcial, e)}</dd>
          <dd className="text-tenue">avance {fmtPct(base.resumen.avance)}</dd>
        </div>
        <div>
          <dt className="text-tenue">Mínima necesaria</dt>
          <dd className="tabular text-lg font-semibold">{necesaria.valor}</dd>
          <dd className="text-tenue">{necesaria.detalle}</dd>
        </div>
        <div>
          <dt className="text-tenue">Final simulada</dt>
          <dd className={`tabular text-lg font-semibold ${nFijadas > 0 ? (simuladaAlcanza ? 'text-ok' : 'text-mal') : ''}`} title={simuladaAlcanza ? 'Alcanza la meta' : 'No alcanza la meta'}>
            {fmtNota(redondear(conFijadas.final, e), e)}
          </dd>
          <dd className={nFijadas > 0 ? 'inline-flex items-center gap-1 font-medium text-acento' : 'text-tenue'}>
            {nFijadas > 0 ? (
              <>
                <Lock className="size-3" aria-hidden /> {nFijadas} fijada{nFijadas === 1 ? '' : 's'}
              </>
            ) : (
              'sin notas fijadas'
            )}
          </dd>
        </div>
      </dl>
      <div className="mt-2 h-1 overflow-hidden rounded-full bg-linea" aria-hidden>
        <div className="h-full rounded-full bg-tinta" style={{ width: `${base.resumen.avance * 100}%` }} />
      </div>
    </Link>
  )
}
