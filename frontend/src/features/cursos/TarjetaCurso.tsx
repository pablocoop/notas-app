import { Link } from 'react-router-dom'
import { Lock } from 'lucide-react'
import type { ResultadoEstimacion } from '@notas/shared'
import { simulacionDe, useCursos } from '../../store/cursos'
import { CLASES_TONO, ETIQUETA_TONO, bloqueosVigentes, estadoCurso, proyeccion, tonoDe } from '../../lib/estado'
import { fmtNota, fmtPct } from '../../lib/formato'
import { bloques, pesosFinalesComponentes } from '../../lib/grupos'
import type { Curso } from '../../types/curso'

const pct = (v: number) => `${Number(v.toFixed(1)).toLocaleString('es-CL')} %`

function textoNecesaria(r: ResultadoEstimacion, curso: Curso, nFijadas: number): { titulo: string; valor: string; detalle: string } {
  const e = curso.escala
  switch (r.estado) {
    case 'alcanzable':
      return {
        titulo: 'Nota mínima necesaria',
        valor: fmtNota(r.requerida, e),
        detalle: nFijadas > 0 ? `en ${Object.keys(r.requeridas).length === 1 ? 'la evaluación' : `las ${Object.keys(r.requeridas).length}`} sin fijar` : 'en cada evaluación pendiente',
      }
    case 'asegurado':
      return { titulo: 'Nota mínima necesaria', valor: fmtNota(e.min, e), detalle: 'la meta ya está asegurada' }
    case 'inalcanzable':
      return { titulo: 'Nota mínima necesaria', valor: '—', detalle: `no alcanza: máx. posible ${fmtNota(r.maximoAlcanzable, e)}` }
    case 'sin-pendientes':
      return nFijadas > 0
        ? { titulo: 'Final simulada', valor: fmtNota(r.notaFinal, e), detalle: 'con todas las pendientes fijadas' }
        : { titulo: 'Nota final', valor: fmtNota(r.notaFinal, e), detalle: 'no quedan evaluaciones pendientes' }
  }
}

const COLOR_TEXTO: Record<string, string> = { ok: 'text-ok', meta: 'text-meta', mal: 'text-mal', neutro: 'text-tinta' }

export function TarjetaCurso({ curso }: { curso: Curso }) {
  const sim = useCursos((s) => simulacionDe(s, curso.id))
  const e = curso.escala
  const fijadas = bloqueosVigentes(curso, sim.bloqueos)
  const nFijadas = Object.keys(fijadas).length
  // Mínima necesaria: sin notas fijadas. Simulada: con lo fijado en el simulador.
  const base = estadoCurso(curso, {}, sim.considerarRedondeo)
  const conFijadas = proyeccion(curso, fijadas, sim.considerarRedondeo)
  // Etiqueta: situación real (sin notas fijadas).
  const tono = tonoDe(base.estimacion, curso)
  // Principal: lo que necesitas en lo que queda sin fijar (cambia al fijar notas).
  const tonoSim = tonoDe(conFijadas.estimacion, curso)
  const principal = textoNecesaria(conFijadas.estimacion, curso, nFijadas)
  const sinSimular = textoNecesaria(base.estimacion, curso, 0)
  const { parcial, avance } = base.resumen
  const nPendientes = curso.componentes.reduce((acc, c) => acc + c.evaluaciones.filter((x) => x.nota === null).length, 0)
  const nPorCalcular = nPendientes - nFijadas
  const finales = pesosFinalesComponentes(curso)
  const nEval = curso.componentes.reduce((a, c) => a + c.evaluaciones.length, 0)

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

      <div className="mt-3 grid flex-1 grid-cols-[minmax(0,1fr)_minmax(0,10.5rem)] gap-4 border-t border-linea pt-3">
        {/* Principal: nota mínima necesaria */}
        <div className="min-w-0">
          <p className="text-xs text-tenue">{principal.titulo}</p>
          <p className={`tabular text-4xl font-semibold leading-tight ${COLOR_TEXTO[tonoSim]}`}>{principal.valor}</p>
          <p className="text-xs text-tenue">{principal.detalle}</p>
          {nFijadas > 0 && sinSimular.valor !== principal.valor && (
            <p className="mt-1 text-xs text-tenue">
              Sin simular: <span className="tabular font-medium text-tinta">{sinSimular.valor}</span>
            </p>
          )}
          {nFijadas > 0 && (
            <p className="mt-2 inline-flex items-center gap-1.5 rounded-md bg-acento-suave px-2 py-1 text-xs text-acento">
              <Lock className="size-3" aria-hidden />
              {nFijadas} fijada{nFijadas === 1 ? '' : 's'} · {nPorCalcular} por calcular
            </p>
          )}
        </div>

        {/* Derecha: promedio actual, % de cada componente y avance */}
        <div className="min-w-0 border-l border-linea pl-3 text-xs">
          <p className="flex items-baseline justify-between gap-2">
            <span className="text-tenue">Promedio actual</span>
            <span className="tabular text-base font-semibold">{parcial === null ? '—' : fmtNota(parcial, e)}</span>
          </p>
          <ul className="mt-1.5 space-y-0.5" aria-label="Componentes">
            {bloques(curso).map((b) =>
              b.tipo === 'componente' ? (
                <li key={b.componente.id} className="flex justify-between gap-2">
                  <span className="truncate">{b.componente.nombre || 'Sin nombre'}</span>
                  <span className="tabular shrink-0 text-tenue">{pct(finales[b.componente.id] ?? 0)}</span>
                </li>
              ) : (
                <li key={b.grupo.id}>
                  <p className="flex justify-between gap-2">
                    <span className="truncate font-medium">{b.grupo.nombre || 'Grupo'}</span>
                    <span className="tabular shrink-0 text-tenue">{pct(b.grupo.peso)}</span>
                  </p>
                  <ul>
                    {b.componentes.map((c) => (
                      <li key={c.id} className="flex justify-between gap-2 pl-2 text-tenue">
                        <span className="truncate">{c.nombre || 'Sin nombre'}</span>
                        <span className="tabular shrink-0">{pct(finales[c.id] ?? 0)}</span>
                      </li>
                    ))}
                  </ul>
                </li>
              ),
            )}
          </ul>
          <p className="mt-2 flex justify-between gap-2 text-tenue">
            <span>Avance</span>
            <span className="tabular">{fmtPct(avance)}</span>
          </p>
          <div className="mt-0.5 h-1 overflow-hidden rounded-full bg-linea" aria-hidden>
            <div className="h-full rounded-full bg-tinta" style={{ width: `${avance * 100}%` }} />
          </div>
        </div>
      </div>
    </Link>
  )
}
