import { useMemo } from 'react'
import { Lock, LockOpen, RotateCcw, Target } from 'lucide-react'
import { objetivoEfectivo, type Escala, type ResultadoEstimacion } from '@notas/shared'
import { simulacionDe, useCursos } from '../../store/cursos'
import type { Curso } from '../../types/curso'
import { fmtCalculo, fmtNota, fmtPct } from '../../lib/formato'
import { NotaEditable } from '../../components/ui/NotaEditable'
import { CLASES_TONO, COLOR_TONO, PILDORA_TONO, notasPorBloque, proyeccion, tonoDe, type Tono } from '../../lib/estado'
import { SliderNota } from '../../components/ui/SliderNota'
import { EncabezadoComponente, PorBloques } from '../cursos/PorBloques'
import { Calculadora } from './Calculadora'

const redondearPaso = (v: number, e: Escala) => Math.round(v * 10 ** e.decimales) / 10 ** e.decimales

/**
 * Simulador: cada evaluación pendiente tiene una barra desplazable.
 * - Sin tocar, la barra muestra la nota que el motor calcula como necesaria (estrategia uniforme).
 * - Al moverla, queda fijada (bloqueo) y el resto se recalcula al instante, en el navegador.
 */
export function Simulador({ curso }: { curso: Curso }) {
  const sim = useCursos((s) => simulacionDe(s, curso.id))
  const setBloqueo = useCursos((s) => s.setBloqueo)
  const limpiarBloqueos = useCursos((s) => s.limpiarBloqueos)
  const setObjetivo = useCursos((s) => s.setObjetivo)
  const setConsiderarRedondeo = useCursos((s) => s.setConsiderarRedondeo)
  const e = curso.escala

  const calculo = useMemo(() => proyeccion(curso, sim.bloqueos, sim.considerarRedondeo), [curso, sim.bloqueos, sim.considerarRedondeo])

  const { resumen, estimacion, valores, final } = calculo
  const notas = useMemo(() => notasPorBloque(curso, valores), [curso, valores])
  const tono = tonoDe(estimacion, curso)
  const nFijadas = Object.keys(valores).filter((id) => sim.bloqueos[id] !== undefined).length
  const nPendientes = Object.keys(valores).length
  const hayBloqueos = nFijadas > 0
  const hayPendientes = curso.componentes.some((c) => c.evaluaciones.some((ev) => ev.nota === null))
  const alcanzaObjetivo = final >= objetivoEfectivo(curso.notaObjetivo, e, sim.considerarRedondeo) - 1e-9

  return (
    <div className="space-y-5">
      {/* Objetivo */}
      <div className="rounded-xl border border-linea bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <label htmlFor="objetivo" className="flex items-center gap-2 font-medium">
            <Target className="size-4 text-tenue" aria-hidden /> Nota final objetivo
          </label>
          <NotaEditable
            valor={curso.notaObjetivo}
            escala={e}
            etiqueta="Nota final objetivo (escríbela)"
            className="w-20 bg-tinta py-1 text-xl text-papel"
            onConfirmar={(v) => v !== null && setObjetivo(curso.id, v)}
          />
        </div>
        <div className="mt-2">
          <input
            id="objetivo"
            type="range"
            className="slider-nota"
            min={e.min}
            max={e.max}
            step={10 ** -e.decimales}
            value={curso.notaObjetivo}
            style={{ ['--relleno' as string]: `${((curso.notaObjetivo - e.min) / (e.max - e.min)) * 100}%`, ['--color-barra' as string]: 'var(--color-tinta)' }}
            onChange={(ev) => setObjetivo(curso.id, redondearPaso(Number(ev.target.value), e))}
          />
          <div className="tabular flex justify-between text-xs text-tenue">
            <span>{fmtNota(e.min, e)}</span>
            <button className="underline-offset-2 hover:underline" onClick={() => setObjetivo(curso.id, e.aprobacion)}>
              aprobar ({fmtNota(e.aprobacion, e)})
            </button>
            <span>{fmtNota(e.max, e)}</span>
          </div>
        </div>
        {e.redondeo === 'half-up' && (
          <label className="mt-3 flex items-center gap-2 text-sm text-tenue">
            <input
              type="checkbox"
              checked={sim.considerarRedondeo}
              onChange={(ev) => setConsiderarRedondeo(curso.id, ev.target.checked)}
              className="size-4 accent-tinta"
            />
            <span>
              Aproximar la nota final: desde <strong className="tabular font-medium text-tinta">{fmtCalculo(curso.notaObjetivo - 0.5 * 10 ** -e.decimales, e)}</strong> se
              aproxima a <strong className="tabular font-medium text-tinta">{fmtNota(curso.notaObjetivo, e)}</strong> (
              {fmtCalculo(curso.notaObjetivo - 0.6 * 10 ** -e.decimales, e)} queda en {fmtNota(curso.notaObjetivo - 10 ** -e.decimales, e)})
            </span>
          </label>
        )}
      </div>

      {/* Resultado */}
      <div className={`rounded-xl border p-4 ${CLASES_TONO[tono]}`} role="status" aria-live="polite">
        <Mensaje estimacion={estimacion} curso={curso} hayBloqueos={hayBloqueos} umbral={sim.considerarRedondeo && e.redondeo === 'half-up' ? fmtCalculo(objetivoEfectivo(curso.notaObjetivo, e, true), e) : null} />
        <BarraFinal escala={e} piso={resumen.piso} techo={resumen.techo} objetivo={curso.notaObjetivo} final={final} tono={alcanzaObjetivo ? tono : 'mal'} />
      </div>

      {hayPendientes && <Calculadora curso={curso} valores={valores} final={final} />}

      {/* Evaluaciones */}
      {hayPendientes && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-tenue">
            Mueve una barra o escribe una nota para fijarla; las demás se ajustan solas. <Lock className="inline size-3.5" aria-hidden /> = fijada.
          </p>
          {hayBloqueos && (
            <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-acento-suave px-2 py-1 text-xs text-acento">
              <Lock className="size-3" aria-hidden /> {nFijadas} fijada{nFijadas === 1 ? '' : 's'} · {nPendientes - nFijadas} por calcular
            </span>
          )}
          <button onClick={() => limpiarBloqueos(curso.id)} disabled={!hayBloqueos} className="btn-sec shrink-0">
            <RotateCcw className="size-4" aria-hidden /> Liberar todas
          </button>
        </div>
      )}

      <PorBloques
        curso={curso}
        notas={notas}
        modo="proyectada"
        render={(c, pesoFinal, enGrupo) => (
          <div className="overflow-hidden rounded-xl border border-linea bg-white">
            <EncabezadoComponente comp={c} pesoFinal={pesoFinal} enGrupo={enGrupo} nota={notas[c.id]} modo="proyectada" escala={e} />
            <ul className="divide-y divide-linea">
              {c.evaluaciones.map((ev) => {
                const alfa = resumen.pesosEfectivos[ev.id] ?? 0
                if (ev.nota !== null) {
                  return (
                    <li key={ev.id} className="grid grid-cols-[1fr_auto] items-center gap-3 px-4 py-2.5 sm:grid-cols-[10rem_1fr_5.5rem_2rem]">
                      <Nombre nombre={ev.nombre} alfa={alfa} />
                      <div className="hidden h-1.5 overflow-hidden rounded-full bg-linea sm:block">
                        <div className="h-full rounded-full bg-tinta/70" style={{ width: `${((ev.nota - e.min) / (e.max - e.min)) * 100}%` }} />
                      </div>
                      <p className="tabular text-right text-lg font-semibold">
                        {fmtNota(ev.nota, e)}
                        <span className="ml-1 align-middle text-[10px] font-normal uppercase tracking-wide text-tenue">rendida</span>
                      </p>
                      <span className="hidden sm:block" />
                    </li>
                  )
                }
                const fijada = sim.bloqueos[ev.id] !== undefined
                const valor = valores[ev.id]
                return (
                  <li key={ev.id} className="grid grid-cols-[1fr_auto_2rem] items-center gap-x-3 gap-y-1 px-4 py-2.5 sm:grid-cols-[10rem_1fr_5.5rem_2rem]">
                    <Nombre nombre={ev.nombre} alfa={alfa} />
                    <div className="col-span-3 row-start-2 sm:col-span-1 sm:row-start-auto">
                      <SliderNota
                        valor={valor}
                        escala={e}
                        libre={!fijada}
                        color={fijada ? 'var(--color-acento)' : COLOR_TONO[tono]}
                        etiqueta={`Nota hipotética para ${ev.nombre}`}
                        onCambio={(v) => setBloqueo(curso.id, ev.id, redondearPaso(v, e))}
                      />
                    </div>
                    <p className="text-right">
                      <NotaEditable
                        valor={valor}
                        escala={e}
                        etiqueta={`Nota para ${ev.nombre} (escríbela para fijarla)`}
                        className={`w-14 text-lg ${fijada ? 'bg-transparent text-acento' : `shadow-sm ${PILDORA_TONO[tono]}`}`}
                        vacioLibera
                        onConfirmar={(v) => setBloqueo(curso.id, ev.id, v)}
                      />
                      <span className={`block text-[10px] uppercase tracking-wide ${fijada ? 'text-tenue' : 'font-semibold text-tinta'}`}>{fijada ? 'fijada' : 'necesaria'}</span>
                    </p>
                    <button
                      className="btn-icono"
                      aria-label={fijada ? `Liberar ${ev.nombre}` : `Fijar ${ev.nombre}`}
                      aria-pressed={fijada}
                      title={fijada ? 'Liberar (el motor la recalcula)' : 'Fijar este valor'}
                      onClick={() => setBloqueo(curso.id, ev.id, fijada ? null : valor)}
                    >
                      {fijada ? <Lock className="size-4 text-acento" /> : <LockOpen className="size-4" />}
                    </button>
                  </li>
                )
              })}
            </ul>
          </div>
        )}
      />
    </div>
  )
}

function Nombre({ nombre, alfa }: { nombre: string; alfa: number }) {
  return (
    <div className="min-w-0">
      <p className="truncate text-sm font-medium">{nombre || 'Sin nombre'}</p>
      <p className="text-xs text-tenue">{fmtPct(alfa, 1)} de la final</p>
    </div>
  )
}

function Mensaje({ estimacion, curso, hayBloqueos, umbral }: { estimacion: ResultadoEstimacion; curso: Curso; hayBloqueos: boolean; umbral: string | null }) {
  const e = curso.escala
  const obj = fmtNota(curso.notaObjetivo, e)
  const libres = hayBloqueos ? 'cada evaluación no fijada' : 'cada evaluación pendiente'
  switch (estimacion.estado) {
    case 'alcanzable':
      return (
        <p>
          <span className="text-lg font-semibold">Necesitas {fmtNota(estimacion.requerida, e)}</span> en {libres} para terminar con {obj}
          {umbral !== null && <span className="text-sm"> (final ≥ {umbral})</span>}.
        </p>
      )
    case 'asegurado':
      return (
        <p>
          <span className="text-lg font-semibold">Objetivo asegurado.</span> Aunque saques {fmtNota(e.min, e)} en {libres}, terminas con{' '}
          {fmtNota(estimacion.notaFinalMinima, e)}.
        </p>
      )
    case 'inalcanzable':
      return (
        <p>
          <span className="text-lg font-semibold">No alcanza para {obj}.</span> El máximo posible es {fmtNota(estimacion.maximoAlcanzable, e)}
          {hayBloqueos ? ' con las notas fijadas; prueba subiendo o liberando alguna.' : '.'}
        </p>
      )
    case 'sin-pendientes':
      return (
        <p>
          <span className="text-lg font-semibold">Nota final {fmtNota(estimacion.notaFinal, e)}.</span>{' '}
          {hayBloqueos ? 'Todas las pendientes están fijadas; libera alguna para que el motor la calcule.' : 'Todas las evaluaciones están rendidas.'}
        </p>
      )
  }
}

function BarraFinal(props: { escala: Escala; piso: number; techo: number; objetivo: number; final: number; tono: Tono }) {
  const { escala: e, piso, techo, objetivo, final, tono } = props
  const pos = (v: number) => `${((v - e.min) / (e.max - e.min)) * 100}%`
  return (
    <div className="mt-4">
      <div className="mb-1 flex justify-between text-xs">
        <span>
          Nota final proyectada: <strong className="tabular text-base">{fmtNota(final, e)}</strong>{' '}
          <span className="tabular opacity-80" title="Valor calculado (2 decimales), antes del redondeo final">({fmtCalculo(final, e)})</span>
        </span>
        <span className="tabular opacity-80">
          rango posible {fmtNota(piso, e)} – {fmtNota(techo, e)}
        </span>
      </div>
      <div className="relative h-3 rounded-full bg-white/70" aria-hidden>
        <div className="absolute inset-y-0 rounded-full bg-current opacity-15" style={{ left: pos(piso), right: `calc(100% - ${pos(techo)})` }} />
        <div className="absolute inset-y-[-3px] w-0.5 bg-tinta" style={{ left: pos(objetivo) }} title="Objetivo" />
        <div
          className="absolute top-1/2 size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow"
          style={{ left: pos(final), background: COLOR_TONO[tono] }}
        />
      </div>
      <div className="tabular mt-1 flex justify-between text-[11px] opacity-70">
        <span>{fmtNota(e.min, e)}</span>
        <span>│ objetivo {fmtNota(objetivo, e)}</span>
        <span>{fmtNota(e.max, e)}</span>
      </div>
    </div>
  )
}
