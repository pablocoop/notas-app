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
  const simuladaAlcanza = conFijadas.final >= objetivoEfectivo(curso.notaObjetivo, e, sim.considerarRedondeo) - 1e-9
  // Promedio simulado: lo rendido más lo fijado en el simulador.
  const { parcial, avance, pesosEfectivos } = base.resumen
  const pesoFijado = Object.keys(fijadas).reduce((acc, id) => acc + (pesosEfectivos[id] ?? 0), 0)
  const sumaFijada = Object.entries(fijadas).reduce((acc, [id, v]) => acc + (pesosEfectivos[id] ?? 0) * v, 0)
  const promedioSimulado = avance + pesoFijado > 1e-9 ? ((parcial ?? 0) * avance + sumaFijada) / (avance + pesoFijado) : null
  const nPendientes = curso.componentes.reduce((acc, c) => acc + c.evaluaciones.filter((x) => x.nota === null).length, 0)
  const nPorCalcular = nPendientes - nFijadas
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

      <div className="mt-auto border-t border-linea pt-3">
        <p className="text-xs text-tenue">{principal.titulo}</p>
        <p className="flex flex-wrap items-baseline gap-x-2">
          <span className={`tabular text-3xl font-semibold leading-tight ${COLOR_TEXTO[tonoSim]}`}>{principal.valor}</span>
          <span className="text-xs text-tenue">{principal.detalle}</span>
        </p>
        {nFijadas > 0 && sinSimular.valor !== principal.valor && (
          <p className="text-xs text-tenue">
            Sin simular: <span className="tabular font-medium text-tinta">{sinSimular.valor}</span> {sinSimular.detalle}
          </p>
        )}

        <dl className="mt-2 grid grid-cols-2 gap-2 text-xs">
          <div>
            <dt className="text-tenue">Promedio actual</dt>
            <dd className="tabular text-base font-medium">{parcial === null ? '—' : fmtNota(parcial, e)}</dd>
            <dd className="text-tenue">avance {fmtPct(avance)}</dd>
          </div>
          {nFijadas > 0 ? (
            <div>
              <dt className="text-tenue">Promedio simulado</dt>
              <dd className="tabular text-base font-medium">{promedioSimulado === null ? '—' : fmtNota(promedioSimulado, e)}</dd>
              <dd className="text-tenue">
                final proyectada{' '}
                <span className={`tabular font-medium ${simuladaAlcanza ? 'text-ok' : 'text-mal'}`}>{fmtNota(redondear(conFijadas.final, e), e)}</span>
              </dd>
            </div>
          ) : (
            <div>
              <dt className="text-tenue">Por rendir</dt>
              <dd className="tabular text-base font-medium">{fmtPct(1 - avance)}</dd>
              <dd className="text-tenue">
                {nPendientes} evaluaci{nPendientes === 1 ? 'ón' : 'ones'}
              </dd>
            </div>
          )}
        </dl>

        {nFijadas > 0 && (
          <p className="mt-2 inline-flex items-center gap-1.5 rounded-md bg-acento-suave px-2 py-1 text-xs text-acento">
            <Lock className="size-3" aria-hidden />
            Simulación: {nFijadas} fijada{nFijadas === 1 ? '' : 's'} · {nPorCalcular} por calcular
          </p>
        )}
      </div>
      <div className="mt-2 h-1 overflow-hidden rounded-full bg-linea" aria-hidden>
        <div className="h-full rounded-full bg-tinta" style={{ width: `${base.resumen.avance * 100}%` }} />
      </div>
    </Link>
  )
}
