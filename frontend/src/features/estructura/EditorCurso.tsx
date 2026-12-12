import { useMemo, useState } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Check, Plus, Trash2, TriangleAlert } from 'lucide-react'
import { resumir } from '@notas/shared'
import { useCursos } from '../../store/cursos'
import { cursoANodo, cursoSchema, esRepartoIgual, repartirIgual, type Componente, type Curso, type Evaluacion } from '../../types/curso'
import { PRESETS_ESCALA, presetDe } from '../../lib/escalas'
import { fmtPct, nuevoId } from '../../lib/formato'
import { PLANTILLAS, cursoVacio } from '../../lib/plantillas'
import { CampoNumero } from '../../components/ui/CampoNumero'
import { NotaInput } from '../../components/ui/NotaInput'

export function EditorCurso() {
  const { id } = useParams()
  const existente = useCursos((s) => (id ? s.cursos.find((c) => c.id === id) : undefined))
  if (id && !existente) return <Navigate to="/" replace />
  // key: reinicia el borrador al cambiar de curso
  return <Formulario key={id ?? 'nuevo'} inicial={existente ?? cursoVacio()} esNuevo={!existente} />
}

function Formulario({ inicial, esNuevo }: { inicial: Curso; esNuevo: boolean }) {
  const [curso, setCurso] = useState<Curso>(inicial)
  const [errores, setErrores] = useState<string[]>([])
  const guardarCurso = useCursos((s) => s.guardarCurso)
  const navigate = useNavigate()

  const e = curso.escala
  const resumen = useMemo(() => resumir(cursoANodo(curso), e), [curso, e])
  const suma = curso.componentes.reduce((a, c) => a + c.peso, 0)
  const sumaOk = Math.abs(suma - 100) <= 0.01

  const set = (parcial: Partial<Curso>) => setCurso((c) => ({ ...c, ...parcial }))
  const setComp = (compId: string, fn: (c: Componente) => Componente) =>
    setCurso((c) => ({ ...c, componentes: c.componentes.map((x) => (x.id === compId ? fn(x) : x)) }))

  const guardar = () => {
    const errs: string[] = []
    if (!curso.nombre.trim()) errs.push('Ponle un nombre al curso.')
    if (curso.componentes.length === 0) errs.push('Agrega al menos un componente.')
    curso.componentes.forEach((c) => {
      if (c.evaluaciones.length === 0) errs.push(`«${c.nombre || 'Sin nombre'}» no tiene evaluaciones.`)
      if (c.peso <= 0) errs.push(`«${c.nombre || 'Sin nombre'}» debe pesar más de 0 %.`)
      c.evaluaciones.forEach((ev) => {
        if (ev.peso <= 0) errs.push(`«${ev.nombre || 'Sin nombre'}» debe pesar más de 0 %.`)
        if (ev.nota !== null && (ev.nota < e.min || ev.nota > e.max))
          errs.push(`La nota de «${ev.nombre}» (${ev.nota}) queda fuera de la nueva escala.`)
      })
    })
    if (curso.notaObjetivo < e.min || curso.notaObjetivo > e.max) errs.push('La nota objetivo debe estar dentro de la escala.')
    const parsed = cursoSchema.safeParse({ ...curso, nombre: curso.nombre.trim() })
    if (!parsed.success) errs.push(...parsed.error.issues.map((i) => i.message))
    setErrores([...new Set(errs)])
    if (errs.length > 0 || !parsed.success) return
    guardarCurso(parsed.data)
    navigate(`/curso/${curso.id}`)
  }

  return (
    <section>
      <Link to={esNuevo ? '/' : `/curso/${curso.id}`} className="mb-3 inline-flex items-center gap-1 text-sm text-tenue hover:text-tinta">
        <ArrowLeft className="size-4" aria-hidden /> {esNuevo ? 'Mis cursos' : 'Volver al curso'}
      </Link>
      <h1 className="text-2xl font-semibold tracking-tight">{esNuevo ? 'Nuevo curso' : 'Editar curso'}</h1>

      {/* Datos básicos */}
      <fieldset className="mt-5 grid gap-3 rounded-xl border border-linea bg-white p-4 sm:grid-cols-[2fr_1fr]">
        <legend className="sr-only">Datos del curso</legend>
        <div>
          <label className="etiqueta" htmlFor="nombre">Nombre</label>
          <input id="nombre" className="campo" value={curso.nombre} placeholder="p. ej. Cálculo II" onChange={(ev) => set({ nombre: ev.target.value })} />
        </div>
        <div>
          <label className="etiqueta" htmlFor="codigo">Código (opcional)</label>
          <input id="codigo" className="campo" value={curso.codigo} placeholder="MA2001" onChange={(ev) => set({ codigo: ev.target.value })} />
        </div>
        <div>
          <label className="etiqueta" htmlFor="escala">Escala de notas</label>
          <select
            id="escala"
            className="campo"
            value={presetDe(e)}
            onChange={(ev) => {
              const p = PRESETS_ESCALA.find((x) => x.id === ev.target.value)
              if (p) set({ escala: { ...p.escala }, notaObjetivo: p.escala.aprobacion })
            }}
          >
            {PRESETS_ESCALA.map((p) => (
              <option key={p.id} value={p.id}>{p.nombre}</option>
            ))}
            {presetDe(e) === 'custom' && <option value="custom">Personalizada</option>}
          </select>
        </div>
        <div>
          <label className="etiqueta" htmlFor="objetivo">Nota objetivo</label>
          <CampoNumero valor={curso.notaObjetivo} etiqueta="Nota objetivo" min={e.min} onCambio={(v) => set({ notaObjetivo: v })} />
        </div>
        <details className="sm:col-span-2">
          <summary className="cursor-pointer text-xs text-tenue hover:text-tinta">Ajustar escala manualmente</summary>
          <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-5">
            {(['min', 'max', 'aprobacion'] as const).map((k) => (
              <div key={k}>
                <span className="etiqueta">{{ min: 'Mínima', max: 'Máxima', aprobacion: 'Aprobación' }[k]}</span>
                <CampoNumero valor={e[k]} etiqueta={k} min={-1e9} onCambio={(v) => set({ escala: { ...e, [k]: v } })} />
              </div>
            ))}
            <div>
              <label className="etiqueta" htmlFor="decimales">Decimales</label>
              <select id="decimales" className="campo" value={e.decimales} onChange={(ev) => set({ escala: { ...e, decimales: Number(ev.target.value) } })}>
                {[0, 1, 2].map((d) => <option key={d} value={d}>{d}</option>)}
              </select>
            </div>
            <div>
              <label className="etiqueta" htmlFor="redondeo">Redondeo</label>
              <select id="redondeo" className="campo" value={e.redondeo} onChange={(ev) => set({ escala: { ...e, redondeo: ev.target.value as 'half-up' | 'truncar' } })}>
                <option value="half-up">Aproximar</option>
                <option value="truncar">Truncar</option>
              </select>
            </div>
          </div>
        </details>
      </fieldset>

      {/* Estructura */}
      <div className="mt-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">Componentes y ponderaciones</h2>
          <p className="text-sm text-tenue">
            Cada componente pesa un % de la nota final, y cada evaluación un % de su componente (por defecto, partes iguales). Si ya rendiste alguna, escribe su nota; deja el campo vacío si está pendiente.
          </p>
        </div>
        {esNuevo && (
          <select
            aria-label="Usar plantilla"
            className="campo w-full sm:w-auto"
            value=""
            onChange={(ev) => {
              const p = PLANTILLAS.find((x) => x.id === ev.target.value)
              if (p) set({ componentes: p.crear() })
            }}
          >
            <option value="">Usar plantilla…</option>
            {PLANTILLAS.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
          </select>
        )}
      </div>

      <p
        className={`mt-3 inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-sm font-medium ${
          sumaOk ? 'border-ok/30 bg-ok-suave text-ok' : 'border-meta/30 bg-meta-suave text-meta'
        }`}
      >
        {sumaOk ? <Check className="size-4" aria-hidden /> : <TriangleAlert className="size-4" aria-hidden />}
        Suma de componentes: {suma.toLocaleString('es-CL')} %{sumaOk ? '' : ' (debería ser 100 %)'}
      </p>

      <div className="mt-4 space-y-3">
        {curso.componentes.map((c) => {
          const sumaEv = c.evaluaciones.reduce((a, x) => a + x.peso, 0)
          const sumaEvOk = Math.abs(sumaEv - 100) <= 0.01
          const setEvs = (fn: (evs: Evaluacion[]) => Evaluacion[]) => setComp(c.id, (comp) => ({ ...comp, evaluaciones: fn(comp.evaluaciones) }))
          const setEv = (evId: string, parcial: Partial<Evaluacion>) => setEvs((evs) => evs.map((y) => (y.id === evId ? { ...y, ...parcial } : y)))
          return (
            <div key={c.id} className="rounded-xl border border-linea bg-white">
              <div className="flex items-center gap-2 border-b border-linea bg-papel/60 p-3">
                <input
                  className="campo font-medium"
                  aria-label="Nombre del componente"
                  value={c.nombre}
                  placeholder="Componente"
                  onChange={(ev) => setComp(c.id, (x) => ({ ...x, nombre: ev.target.value }))}
                />
                <CampoNumero className="w-28 shrink-0" valor={c.peso} sufijo="%" etiqueta={`Peso de ${c.nombre} en la nota final`} onCambio={(v) => setComp(c.id, (x) => ({ ...x, peso: v }))} />
                <button
                  className="btn-icono shrink-0"
                  aria-label={`Quitar ${c.nombre}`}
                  onClick={() => set({ componentes: curso.componentes.filter((x) => x.id !== c.id) })}
                >
                  <Trash2 className="size-4" />
                </button>
              </div>

              {c.evaluaciones.length > 0 && (
                <div className="hidden gap-2 px-3 pt-2 text-[11px] font-medium uppercase tracking-wide text-tenue sm:flex">
                  <span className="flex-1">Evaluación</span>
                  <span className="w-24 text-right" title="Porcentaje dentro del componente">% del comp.</span>
                  <span className="w-20 text-right">Nota</span>
                  <span className="w-20 text-right">En la final</span>
                  <span className="w-8" />
                </div>
              )}
              <ul className="divide-y divide-linea">
                {c.evaluaciones.map((ev) => (
                  <li key={ev.id} className="flex flex-wrap items-center gap-2 px-3 py-2">
                    <input
                      className="campo min-w-0 flex-1 basis-full sm:basis-0"
                      aria-label="Nombre de la evaluación"
                      value={ev.nombre}
                      placeholder="Evaluación"
                      onChange={(x) => setEv(ev.id, { nombre: x.target.value })}
                    />
                    <CampoNumero
                      className="w-24 shrink-0"
                      valor={ev.peso}
                      sufijo="%"
                      etiqueta={`Porcentaje de ${ev.nombre} dentro de ${c.nombre}`}
                      onCambio={(v) => setEv(ev.id, { peso: v })}
                    />
                    <NotaInput
                      className="shrink-0"
                      valor={ev.nota}
                      escala={e}
                      etiqueta={`Nota de ${ev.nombre} (opcional)`}
                      placeholder="nota"
                      onCambio={(n) => setEv(ev.id, { nota: n })}
                    />
                    <span className="tabular shrink-0 text-right text-xs text-tenue sm:w-20" title="Peso efectivo en la nota final">
                      = {fmtPct(resumen.pesosEfectivos[ev.id] ?? 0, 1)}
                      <span className="sm:hidden"> de la final</span>
                    </span>
                    <button
                      className="btn-icono ml-auto shrink-0 sm:ml-0"
                      aria-label={`Quitar ${ev.nombre}`}
                      onClick={() => setEvs((evs) => (esRepartoIgual(evs) ? repartirIgual(evs.filter((y) => y.id !== ev.id)) : evs.filter((y) => y.id !== ev.id)))}
                    >
                      <Trash2 className="size-4" />
                    </button>
                  </li>
                ))}
              </ul>
              <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                <button
                  className="inline-flex items-center gap-1 text-sm font-medium text-acento hover:underline"
                  onClick={() =>
                    setEvs((evs) => {
                      const nueva: Evaluacion = { id: nuevoId(), nombre: `${c.nombre.slice(0, 1) || 'E'}${evs.length + 1}`, peso: 100 / (evs.length + 1), nota: null }
                      // Si estaban en partes iguales, se mantiene el reparto igual.
                      return esRepartoIgual(evs) ? repartirIgual([...evs, nueva]) : [...evs, nueva]
                    })
                  }
                >
                  <Plus className="size-4" aria-hidden /> Evaluación
                </button>
                {c.evaluaciones.length > 0 && (
                  <span className={`inline-flex items-center gap-2 text-xs ${sumaEvOk ? 'text-tenue' : 'font-medium text-meta'}`}>
                    {!sumaEvOk && <TriangleAlert className="size-3.5" aria-hidden />}
                    Suma: {Number(sumaEv.toFixed(2)).toLocaleString('es-CL')} %
                    {!sumaEvOk && (
                      <button className="rounded border border-meta/40 px-1.5 py-0.5 font-medium hover:bg-meta-suave" onClick={() => setEvs(repartirIgual)}>
                        Repartir igual
                      </button>
                    )}
                  </span>
                )}
              </div>
            </div>
          )
        })}
        <button
          className="btn-sec w-full justify-center border-dashed"
          onClick={() =>
            set({
              componentes: [
                ...curso.componentes,
                { id: nuevoId(), nombre: '', peso: Math.max(0, 100 - suma), evaluaciones: [{ id: nuevoId(), nombre: 'E1', peso: 100, nota: null }] },
              ],
            })
          }
        >
          <Plus className="size-4" aria-hidden /> Agregar componente
        </button>
      </div>

      {errores.length > 0 && (
        <ul role="alert" className="mt-5 space-y-1 rounded-lg border border-mal/30 bg-mal-suave px-4 py-3 text-sm text-mal">
          {errores.map((x) => <li key={x}>• {x}</li>)}
        </ul>
      )}

      <div className="sticky bottom-0 mt-6 flex justify-end gap-2 border-t border-linea bg-papel/95 py-3 backdrop-blur">
        <Link to={esNuevo ? '/' : `/curso/${curso.id}`} className="btn-sec">Cancelar</Link>
        <button onClick={guardar} className="btn-pri">
          <Check className="size-4" aria-hidden /> Guardar curso
        </button>
      </div>
    </section>
  )
}
