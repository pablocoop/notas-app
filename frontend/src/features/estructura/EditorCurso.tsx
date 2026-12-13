import { useMemo, useState } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Plus, Check, Ungroup } from 'lucide-react'
import { resumir } from '@notas/shared'
import { useCursos } from '../../store/cursos'
import { cursoANodo, cursoSchema, esMetaEnEscala, type Componente, type Curso, type Grupo } from '../../types/curso'
import { PRESETS_ESCALA, presetDe } from '../../lib/escalas'
import { fmtCalculo, fmtNota, nuevoId } from '../../lib/formato'
import {
  agregarComponente,
  asignarGrupo,
  bloques,
  claveRaiz,
  eliminarGrupo,
  fijarPesoEnGrupo,
  fijarPesoRaiz,
  nivelarGrupo,
  nivelarRaiz,
  pesosFinalesComponentes,
  quitarComponente,
  repartirGrupo,
  repartirRaiz,
  sumaGrupo,
  sumaNotaFinal,
} from '../../lib/grupos'
import { PLANTILLAS, cursoVacio } from '../../lib/plantillas'
import { CampoNumero } from '../../components/ui/CampoNumero'
import { estadoSuma } from '../../lib/reequilibrio'
import { SumaPorcentaje, TarjetaComponente } from './TarjetaComponente'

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
  const suma = sumaNotaFinal(curso)
  const tonoRaiz = estadoSuma(suma)
  const finales = pesosFinalesComponentes(curso)
  const enGrupo = (comp: Componente) => comp.grupoId !== null && curso.grupos.some((g) => g.id === comp.grupoId)

  // Porcentajes escritos a mano en esta edición: «Nivelar» no los toca (claves e:/c:/g: + id).
  const [editados, setEditados] = useState<ReadonlySet<string>>(() => new Set())
  const editado = (clave: string) => editados.has(clave)
  const marcarEditado = (clave: string) => setEditados((s) => (s.has(clave) ? s : new Set(s).add(clave)))

  const set = (parcial: Partial<Curso>) => setCurso((c) => ({ ...c, ...parcial }))
  const setComp = (compId: string, fn: (c: Componente) => Componente) =>
    setCurso((c) => ({ ...c, componentes: c.componentes.map((x) => (x.id === compId ? fn(x) : x)) }))
  const setGrupo = (grupoId: string, parcial: Partial<Grupo>) =>
    setCurso((c) => ({ ...c, grupos: c.grupos.map((g) => (g.id === grupoId ? { ...g, ...parcial } : g)) }))
  const quitar = (compId: string) => setCurso((c) => quitarComponente(c, compId))
  const agregar = (grupoId: string | null) => {
    const id = nuevoId()
    // Entra con una parte igual y cuenta como escrito a mano: «Nivelar» ajusta a los demás.
    marcarEditado(claveRaiz('componente', id))
    setCurso((c) => agregarComponente(c, { id, nombre: '', peso: 0, grupoId, evaluaciones: [{ id: nuevoId(), nombre: 'E1', peso: 100, nota: null }] }))
  }

  // Función (no componente) para que React no remonte las tarjetas en cada tecla.
  const tarjeta = (comp: Componente) => (
    <TarjetaComponente
      key={comp.id}
      comp={comp}
      grupos={curso.grupos}
      pesoFinal={finales[comp.id] ?? 0}
      pesosEfectivos={resumen.pesosEfectivos}
      escala={e}
      onCambio={(fn) => setComp(comp.id, fn)}
      onPeso={(v) => {
        marcarEditado(claveRaiz('componente', comp.id))
        setCurso((c) => (comp.grupoId && c.grupos.some((g) => g.id === comp.grupoId) ? fijarPesoEnGrupo(c, comp.id, v) : fijarPesoRaiz(c, { tipo: 'componente', id: comp.id }, v)))
      }}
      tonoPeso={enGrupo(comp) ? estadoSuma(sumaGrupo(curso, comp.grupoId!)) : tonoRaiz}
      editado={editado}
      marcarEditado={marcarEditado}
      onEliminar={() => quitar(comp.id)}
      onMover={(destino) => setCurso((c) => asignarGrupo(c, comp.id, destino))}
    />
  )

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
    curso.grupos.forEach((g) => {
      if (g.peso <= 0) errs.push(`El grupo «${g.nombre || 'Sin nombre'}» debe pesar más de 0 %.`)
      if (!curso.componentes.some((c) => c.grupoId === g.id)) errs.push(`El grupo «${g.nombre || 'Sin nombre'}» no tiene componentes.`)
    })
    // Cada conjunto de porcentajes debe sumar 100 % (se corrige con «Nivelar»).
    const noSuma = (total: number, que: string) => {
      if (estadoSuma(total) !== 'ok') errs.push(`${que} suman ${Number(total.toFixed(2)).toLocaleString('es-CL')} % (deben sumar 100 %). Usa «Nivelar».`)
    }
    if (curso.componentes.length > 0) noSuma(suma, 'Los porcentajes de la nota final')
    curso.grupos.forEach((g) => noSuma(sumaGrupo(curso, g.id), `Los componentes del grupo «${g.nombre || 'Sin nombre'}»`))
    curso.componentes.forEach((c) => {
      if (c.evaluaciones.length > 0) noSuma(c.evaluaciones.reduce((a, x) => a + x.peso, 0), `Las evaluaciones de «${c.nombre || 'Sin nombre'}»`)
    })
    if (curso.notaObjetivo < e.min || curso.notaObjetivo > e.max) errs.push('La nota objetivo debe estar dentro de la escala.')
    else if (!esMetaEnEscala(curso.notaObjetivo, e))
      errs.push(
        `La nota objetivo va con ${e.decimales} decimal${e.decimales === 1 ? '' : 'es'} (p. ej. ${fmtNota(e.aprobacion, e)}). La aproximación (3,95 → 4,0) la aplica la casilla «Aproximar la nota final» del simulador.`,
      )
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
          <p className="mt-1 text-xs text-tenue">
            Escríbela en la escala (p. ej. {fmtNota(e.aprobacion, e)}). En el simulador puedes aproximar: una final de {fmtCalculo(e.aprobacion - 0.5 * 10 ** -e.decimales, e)} cuenta
            como {fmtNota(e.aprobacion, e)}.
          </p>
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
            Cada componente pesa un % de la nota final, y cada evaluación un % de su componente; cada nivel debe sumar 100 %. Los porcentajes se ven en{' '}
            <span className="font-medium text-acento">azul</span> si falta para 100 % y en <span className="font-medium text-mal">rojo</span> si se pasan: «Nivelar» ajusta
            los que no modificaste. Si ya rendiste alguna evaluación, escribe su nota; deja el campo vacío si está pendiente.
          </p>
          <p className="mt-1 text-sm text-tenue">
            Opcional: usa el selector <span className="font-medium text-tinta">Grupo</span> para reunir componentes en una nota parcial (p. ej. «Nota Controles» = Controles +
            Examen). Al agrupar se conserva lo que pesa cada uno en la nota final.
          </p>
        </div>
        {esNuevo && (
          <select
            aria-label="Usar plantilla"
            className="campo w-full sm:w-auto"
            value=""
            onChange={(ev) => {
              const p = PLANTILLAS.find((x) => x.id === ev.target.value)
              if (p) set(p.crear())
            }}
          >
            <option value="">Usar plantilla…</option>
            {PLANTILLAS.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
          </select>
        )}
      </div>

      <div className="mt-3">
        <SumaPorcentaje
          className="text-sm font-medium"
          suma={suma}
          texto="Suma de la nota final"
          onNivelar={() => setCurso((c) => nivelarRaiz(c, editado))}
          onRepartir={() => setCurso((c) => repartirRaiz(c))}
        />
      </div>

      <div className="mt-4 space-y-3">
        {bloques(curso).map((b) =>
          b.tipo === 'componente' ? (
            tarjeta(b.componente)
          ) : (
            <div key={b.grupo.id} className="rounded-2xl border-2 border-dashed border-acento/30 bg-acento-suave/40 p-2 sm:p-3">
              <div className="flex flex-wrap items-center gap-2 px-1 pb-2">
                <span className="rounded bg-acento px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white">Grupo</span>
                <input
                  className="campo min-w-0 flex-1 basis-40 font-semibold"
                  aria-label="Nombre del grupo"
                  value={b.grupo.nombre}
                  placeholder="Nombre del grupo"
                  onChange={(ev) => setGrupo(b.grupo.id, { nombre: ev.target.value })}
                />
                <div className="flex items-center gap-1.5">
                  <CampoNumero
                    className="w-24 shrink-0"
                    valor={b.grupo.peso}
                    sufijo="%"
                    tono={tonoRaiz}
                    etiqueta={`Peso de ${b.grupo.nombre} en la nota final`}
                    onCambio={(v) => {
                      marcarEditado(claveRaiz('grupo', b.grupo.id))
                      setCurso((c) => fijarPesoRaiz(c, { tipo: 'grupo', id: b.grupo.id }, v))
                    }}
                  />
                  <span className="text-xs text-tenue">de la final</span>
                </div>
                <button
                  className="btn-icono ml-auto shrink-0"
                  aria-label={`Deshacer grupo ${b.grupo.nombre}`}
                  title="Deshacer grupo (los componentes conservan su peso en la nota final)"
                  onClick={() => setCurso((c) => eliminarGrupo(c, b.grupo.id))}
                >
                  <Ungroup className="size-4" />
                </button>
              </div>
              <div className="space-y-2">
                {b.componentes.map(tarjeta)}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 px-1 pt-2">
                <button className="inline-flex items-center gap-1 text-sm font-medium text-acento hover:underline" onClick={() => agregar(b.grupo.id)}>
                  <Plus className="size-4" aria-hidden /> Componente en este grupo
                </button>
                {b.componentes.length > 0 && (
                  <SumaPorcentaje
                    suma={sumaGrupo(curso, b.grupo.id)}
                    texto="Componentes del grupo"
                    onNivelar={() => setCurso((c) => nivelarGrupo(c, b.grupo.id, (id) => editado(claveRaiz('componente', id))))}
                    onRepartir={() => setCurso((c) => repartirGrupo(c, b.grupo.id))}
                  />
                )}
              </div>
            </div>
          ),
        )}
        <button className="btn-sec w-full justify-center border-dashed" onClick={() => agregar(null)}>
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
