import { useState, type ReactNode } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, ListChecks, Pencil, SlidersHorizontal, Trash2, TriangleAlert, ChartNoAxesColumn } from 'lucide-react'
import { resumir } from '@notas/shared'
import { useCursos } from '../../store/cursos'
import { cursoANodo, type Curso } from '../../types/curso'
import { fmtNota, fmtPct } from '../../lib/formato'
import { NotaInput } from '../../components/ui/NotaInput'
import { Simulador } from '../simulador/Simulador'
import { Analisis } from '../analisis/Analisis'
import { EncabezadoComponente, PorBloques } from './PorBloques'
import { notasPorBloque } from '../../lib/estado'
import { sumaNotaFinal } from '../../lib/grupos'

type Pestana = 'simulador' | 'analisis' | 'notas'

export function DetalleCurso() {
  const { id } = useParams()
  const curso = useCursos((s) => s.cursos.find((c) => c.id === id))
  const borrarCurso = useCursos((s) => s.borrarCurso)
  const navigate = useNavigate()
  const [pestana, setPestana] = useState<Pestana>('simulador')
  const [confirmarBorrado, setConfirmarBorrado] = useState(false)

  if (!curso) return <Navigate to="/" replace />

  const resumen = resumir(cursoANodo(curso), curso.escala)
  const e = curso.escala
  const sumaPesos = sumaNotaFinal(curso)

  return (
    <section>
      <Link to="/" className="mb-3 inline-flex items-center gap-1 text-sm text-tenue hover:text-tinta">
        <ArrowLeft className="size-4" aria-hidden /> Mis cursos
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight">{curso.nombre}</h1>
          <p className="text-sm text-tenue">
            {curso.codigo ? `${curso.codigo} · ` : ''}Escala {fmtNota(e.min, e)}–{fmtNota(e.max, e)}, aprueba con {fmtNota(e.aprobacion, e)}
          </p>
        </div>
        <div className="flex gap-2">
          <Link to={`/curso/${curso.id}/editar`} className="btn-sec">
            <Pencil className="size-4" aria-hidden /> Editar estructura
          </Link>
          {confirmarBorrado ? (
            <span className="inline-flex items-center gap-1 rounded-lg border border-mal/30 bg-mal-suave px-2 text-sm text-mal">
              ¿Borrar curso?
              <button
                className="rounded px-2 py-1 font-semibold hover:bg-mal hover:text-white"
                onClick={() => {
                  borrarCurso(curso.id)
                  navigate('/')
                }}
              >
                Sí
              </button>
              <button className="rounded px-2 py-1 hover:bg-white" onClick={() => setConfirmarBorrado(false)}>
                No
              </button>
            </span>
          ) : (
            <button onClick={() => setConfirmarBorrado(true)} className="btn-sec" aria-label="Borrar curso">
              <Trash2 className="size-4" aria-hidden />
            </button>
          )}
        </div>
      </div>

      <dl className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Dato titulo="Promedio actual" valor={resumen.parcial === null ? '—' : fmtNota(resumen.parcial, e)} nota="sobre lo evaluado" />
        <Dato titulo="Avance" valor={fmtPct(resumen.avance)} nota="del curso calificado" />
        <Dato titulo="Piso" valor={fmtNota(resumen.piso, e)} nota={`si lo pendiente sale ${fmtNota(e.min, e)}`} />
        <Dato titulo="Techo" valor={fmtNota(resumen.techo, e)} nota={`si lo pendiente sale ${fmtNota(e.max, e)}`} />
      </dl>

      {Math.abs(sumaPesos - 100) > 0.01 && (
        <p className="mt-3 flex items-center gap-2 rounded-lg border border-meta/30 bg-meta-suave px-3 py-2 text-sm text-meta">
          <TriangleAlert className="size-4 shrink-0" aria-hidden />
          La nota final suma {Number(sumaPesos.toFixed(2)).toLocaleString('es-CL')} % en vez de 100 %. Los cálculos los normalizan; revisa la estructura.
        </p>
      )}

      <div role="tablist" aria-label="Vista del curso" className="mt-6 flex gap-1 overflow-x-auto border-b border-linea">
        <TabBoton activo={pestana === 'simulador'} onClick={() => setPestana('simulador')}>
          <SlidersHorizontal className="size-4" aria-hidden /> Simulador
        </TabBoton>
        <TabBoton activo={pestana === 'analisis'} onClick={() => setPestana('analisis')}>
          <ChartNoAxesColumn className="size-4" aria-hidden /> Análisis
        </TabBoton>
        <TabBoton activo={pestana === 'notas'} onClick={() => setPestana('notas')}>
          <ListChecks className="size-4" aria-hidden /> Registrar notas
        </TabBoton>
      </div>

      <div className="pt-5">
        {pestana === 'simulador' && <Simulador curso={curso} />}
        {pestana === 'analisis' && <Analisis curso={curso} onUsar={() => setPestana('simulador')} />}
        {pestana === 'notas' && <RegistroNotas curso={curso} pesos={resumen.pesosEfectivos} />}
      </div>
    </section>
  )
}

function Dato({ titulo, valor, nota }: { titulo: string; valor: string; nota: string }) {
  return (
    <div className="rounded-xl border border-linea bg-white px-3 py-2.5">
      <dt className="text-xs text-tenue">{titulo}</dt>
      <dd className="tabular text-xl font-semibold">{valor}</dd>
      <dd className="text-[11px] text-tenue">{nota}</dd>
    </div>
  )
}

function TabBoton({ activo, onClick, children }: { activo: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      role="tab"
      aria-selected={activo}
      onClick={onClick}
      className={`-mb-px inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium transition ${
        activo ? 'border-tinta text-tinta' : 'border-transparent text-tenue hover:text-tinta'
      }`}
    >
      {children}
    </button>
  )
}

function RegistroNotas({ curso, pesos }: { curso: Curso; pesos: Record<string, number> }) {
  const notas = notasPorBloque(curso)
  const setNota = useCursos((s) => s.setNota)
  return (
    <div className="space-y-4">
      <p className="text-sm text-tenue">Escribe la nota de cada evaluación rendida (acepta coma o punto). Deja el campo vacío si aún está pendiente.</p>
      <PorBloques
        curso={curso}
        notas={notas}
        render={(c, pesoFinal, enGrupo) => (
        <div className="overflow-hidden rounded-xl border border-linea bg-white">
          <EncabezadoComponente comp={c} pesoFinal={pesoFinal} enGrupo={enGrupo} nota={notas[c.id]} modo="actual" escala={curso.escala} />
          <ul className="divide-y divide-linea">
            {c.evaluaciones.map((ev) => (
              <li key={ev.id} className="flex items-center justify-between gap-3 px-4 py-2">
                <div>
                  <p className="text-sm font-medium">{ev.nombre || 'Sin nombre'}</p>
                  <p className="text-xs text-tenue">{fmtPct(pesos[ev.id] ?? 0, 1)} de la nota final</p>
                </div>
                <div className="flex items-center gap-2">
                  {ev.nota === null && <span className="text-xs text-tenue">pendiente</span>}
                  <NotaInput
                    valor={ev.nota}
                    escala={curso.escala}
                    etiqueta={`Nota de ${ev.nombre}`}
                    onCambio={(n) => setNota(curso.id, ev.id, n)}
                  />
                </div>
              </li>
            ))}
          </ul>
        </div>
        )}
      />
    </div>
  )
}
