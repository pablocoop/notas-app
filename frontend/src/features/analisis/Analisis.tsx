import { useMemo, type ReactNode } from 'react'
import { ArrowDown, ArrowUp, Equal, Sparkles, SlidersHorizontal } from 'lucide-react'
import { analizar, type Escala, type Escenario, type IdEscenario, type PendienteAnalizada, type Viabilidad } from '@notas/shared'
import { simulacionDe, useCursos } from '../../store/cursos'
import { cursoANodo, type Curso } from '../../types/curso'
import { fmtCalculo, fmtNota, fmtPct } from '../../lib/formato'
import { CLASES_TONO, type Tono } from '../../lib/estado'

const INFO: Record<IdEscenario, { titulo: string; descripcion: string }> = {
  parejo: { titulo: 'Parejo', descripcion: 'La misma nota en todo lo pendiente. Es la opción que exige la nota más baja posible en la evaluación más difícil.' },
  tendencia: { titulo: 'Tu tendencia', descripcion: 'Parte de tu promedio en cada componente y lo ajusta igual en todas las evaluaciones.' },
  'mayor-peso': {
    titulo: 'Priorizar las de mayor peso',
    descripcion: 'Se apuesta primero por las evaluaciones que más pesan; las de menor peso quedan con lo mínimo que haga falta.',
  },
  'menor-peso': {
    titulo: 'Priorizar las de menor peso',
    descripcion: 'Se asegura primero lo que pesa menos (tareas, controles…): muestra cuánto necesitas en las más pesadas si te va bien en lo demás.',
  },
}

const VIABILIDAD: Record<Viabilidad, { texto: string; tono: Tono; detalle: string }> = {
  'muy-viable': { texto: 'Muy viable', tono: 'ok', detalle: 'Nada te exige más que tu referencia.' },
  viable: { texto: 'Viable', tono: 'ok', detalle: 'Te exige un poco más que tu referencia.' },
  exigente: { texto: 'Exigente', tono: 'meta', detalle: 'Necesitas subir bastante sobre tu referencia en alguna evaluación.' },
  'muy-exigente': { texto: 'Muy exigente', tono: 'mal', detalle: 'Requiere un salto grande sobre tu referencia.' },
}

/**
 * Análisis: explora distintas formas de llegar a la meta y su viabilidad.
 * No considera las notas fijadas en el simulador; «Usar en el simulador» las reemplaza.
 */
export function Analisis({ curso, onUsar }: { curso: Curso; onUsar: () => void }) {
  const sim = useCursos((s) => simulacionDe(s, curso.id))
  const setBloqueos = useCursos((s) => s.setBloqueos)
  const e = curso.escala
  const a = useMemo(
    () => analizar(cursoANodo(curso), e, { objetivo: curso.notaObjetivo, considerarRedondeo: sim.considerarRedondeo }),
    [curso, e, sim.considerarRedondeo],
  )
  const meta = fmtNota(curso.notaObjetivo, e)

  if (a.estado === 'sin-pendientes') {
    return <Caja tono="neutro">No quedan evaluaciones pendientes: tu nota final es {fmtNota(a.final, e)}.</Caja>
  }

  const nombres = new Map(curso.componentes.flatMap((c) => c.evaluaciones.map((ev) => [ev.id, { ev: ev.nombre || 'Sin nombre', comp: c.nombre }])))

  return (
    <div className="space-y-5">
      <p className="text-sm text-tenue">
        Para terminar con <strong className="text-tinta">{meta}</strong> te queda <strong className="text-tinta">{fmtPct(a.pendiente)}</strong> de la nota final en{' '}
        {a.pendientes.length} {a.pendientes.length === 1 ? 'evaluación' : 'evaluaciones'}. Tu <em>referencia</em> en cada una es tu promedio en ese componente (o tu promedio general, o{' '}
        {fmtNota(e.aprobacion, e)} si aún no hay notas). El análisis no considera las notas fijadas en el simulador.
      </p>

      {a.estado === 'asegurado' && (
        <Caja tono="ok">
          Tu meta ya está asegurada: aunque saques {fmtNota(e.min, e)} en todo lo pendiente, terminas con {fmtNota(a.piso, e)}.
        </Caja>
      )}
      {a.estado === 'inalcanzable' && (
        <Caja tono="mal">
          No alcanza para {meta}: aun con {fmtNota(e.max, e)} en todo lo pendiente, el máximo posible es {fmtNota(a.techo, e)}.
        </Caja>
      )}

      {a.estado === 'abierto' && (
        <div className="grid gap-3 md:grid-cols-2">
          {a.escenarios.map((esc) => (
            <TarjetaEscenario
              key={esc.id}
              esc={esc}
              recomendado={esc.id === a.recomendado}
              pendientes={a.pendientes}
              nombres={nombres}
              escala={e}
              onUsar={() => {
                setBloqueos(curso.id, esc.valores)
                onUsar()
              }}
            />
          ))}
        </div>
      )}

      <Importancia pendientes={a.pendientes} nombres={nombres} escala={e} meta={meta} />
    </div>
  )
}

function Caja({ tono, children }: { tono: Tono; children: ReactNode }) {
  return <p className={`rounded-xl border p-4 ${CLASES_TONO[tono]}`}>{children}</p>
}

type Nombres = Map<string, { ev: string; comp: string }>

function TarjetaEscenario(props: {
  esc: Escenario
  recomendado: boolean
  pendientes: PendienteAnalizada[]
  nombres: Nombres
  escala: Escala
  onUsar: () => void
}) {
  const { esc, recomendado, pendientes, nombres, escala: e, onUsar } = props
  const info = INFO[esc.id]
  const v = VIABILIDAD[esc.viabilidad]
  const pos = (x: number) => `${((x - e.min) / (e.max - e.min)) * 100}%`

  return (
    <article className={`flex flex-col rounded-xl border bg-white p-4 ${recomendado ? 'border-acento shadow-sm ring-1 ring-acento/30' : 'border-linea'}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h3 className="font-semibold">{info.titulo}</h3>
        <div className="flex flex-wrap gap-1">
          {recomendado && (
            <span className="inline-flex items-center gap-1 rounded-full bg-acento px-2 py-0.5 text-xs font-medium text-white">
              <Sparkles className="size-3" aria-hidden /> Más viable
            </span>
          )}
          <span className={`rounded-full border px-2 py-0.5 text-xs font-medium ${CLASES_TONO[v.tono]}`} title={v.detalle}>
            {v.texto}
          </span>
        </div>
      </div>
      <p className="mt-1 text-xs text-tenue">{info.descripcion}</p>
      {esc.id === 'tendencia' && esc.delta !== undefined && (
        <p className="mt-1 text-xs font-medium">
          {esc.delta > 0 ? `Subir ${fmtNota(esc.delta, e)} sobre tu promedio de cada componente.` : `Te basta con ${fmtNota(-esc.delta, e)} menos que tu promedio de cada componente.`}
        </p>
      )}

      <ul className="mt-3 space-y-2">
        {pendientes.map((p) => {
          const valor = esc.valores[p.id]
          // Diferencia con tu referencia exacta (intermedio: sin redondear).
          const dif = Math.abs(valor - p.referencia) < 1e-9 ? 0 : valor - p.referencia
          const n = nombres.get(p.id)
          return (
            <li key={p.id} className="text-sm">
              <div className="flex items-baseline justify-between gap-2">
                <span className="min-w-0 truncate">
                  {n?.ev} <span className="text-xs text-tenue">{n && n.comp && n.comp !== n.ev ? `· ${n.comp} ` : ''}· {fmtPct(p.alfa, 1)}</span>
                </span>
                <span className="tabular shrink-0 font-semibold">
                  {fmtNota(valor, e)}
                  <span className={`ml-1 inline-flex items-center text-xs font-normal ${dif > 0 ? 'text-meta' : 'text-ok'}`} title={`Tu referencia: ${fmtCalculo(p.referencia, e)}`}>
                    {dif > 0 ? <ArrowUp className="size-3" aria-hidden /> : dif < 0 ? <ArrowDown className="size-3" aria-hidden /> : <Equal className="size-3" aria-hidden />}
                    {dif !== 0 && fmtCalculo(Math.abs(dif), e)}
                  </span>
                </span>
              </div>
              {/* barra: nota del escenario; marca negra = tu referencia */}
              <div className="relative mt-1 h-1.5 rounded-full bg-linea" aria-hidden>
                <div className={`h-full rounded-full ${dif > 0 ? 'bg-meta' : 'bg-ok'}`} style={{ width: pos(valor) }} />
                <div className="absolute -top-0.5 h-2.5 w-0.5 bg-tinta" style={{ left: pos(p.referencia) }} />
              </div>
            </li>
          )
        })}
      </ul>

      <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-4">
        <span className="text-xs text-tenue">
          Final: <strong className="tabular text-sm text-tinta">{fmtNota(esc.final, e)}</strong> <span className="tabular">({fmtCalculo(esc.final, e)})</span> · máx.
          exigida {fmtNota(esc.maxima, e)}
        </span>
        <button className="btn-sec" onClick={onUsar}>
          <SlidersHorizontal className="size-4" aria-hidden /> Usar en el simulador
        </button>
      </div>
    </article>
  )
}

function Importancia({ pendientes, nombres, escala: e, meta }: { pendientes: PendienteAnalizada[]; nombres: Nombres; escala: Escala; meta: string }) {
  const paso = fmtNota(10 ** -e.decimales, e)
  return (
    <section className="rounded-xl border border-linea bg-white">
      <h3 className="border-b border-linea px-4 py-2 font-semibold">Importancia de cada evaluación</h3>
      <div className="overflow-x-auto">
        <table className="w-full whitespace-nowrap text-sm">
          <thead className="text-left text-xs text-tenue">
            <tr>
              <th className="px-4 py-2 font-medium">Evaluación</th>
              <th className="px-2 py-2 text-right font-medium">En la final</th>
              <th className="px-2 py-2 text-right font-medium">Cada {paso} suma</th>
              <th className="px-2 py-2 text-right font-medium">Tu referencia</th>
              <th className="px-4 py-2 text-right font-medium" title={`Nota mínima que te basta aquí para ${meta} si en todo lo demás pendiente sacas la máxima`}>
                Mínimo si lo demás sale {fmtNota(e.max, e)}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-linea">
            {pendientes.map((p) => {
              const n = nombres.get(p.id)
              const critico = p.minimoCritico > e.min
              return (
                <tr key={p.id}>
                  <td className="px-4 py-2">
                    {n?.ev} {n && n.comp && n.comp !== n.ev && <span className="text-xs text-tenue">· {n.comp}</span>}
                  </td>
                  <td className="tabular px-2 py-2 text-right">{fmtPct(p.alfa, 1)}</td>
                  <td className="tabular px-2 py-2 text-right">+{p.aportePorPaso.toLocaleString('es-CL', { maximumFractionDigits: 3 })}</td>
                  <td className="tabular px-2 py-2 text-right">{fmtCalculo(p.referencia, e)}</td>
                  <td className={`tabular px-4 py-2 text-right ${critico ? 'font-semibold text-meta' : 'text-tenue'}`}>
                    {p.minimoCritico > e.max ? 'no alcanza' : fmtNota(p.minimoCritico, e)}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <p className="px-4 py-2 text-xs text-tenue">
        Ordenadas de mayor a menor peso. En naranjo, las evaluaciones en que no puedes sacar la mínima aunque te vaya perfecto en el resto.
      </p>
    </section>
  )
}
