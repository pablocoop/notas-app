import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { BookOpen, CloudDownload, Plus } from 'lucide-react'
import { useCursos } from '../../store/cursos'
import { CLASES_TONO, estadoCurso, textoCorto, tonoDe } from '../../lib/estado'
import { fmtNota, fmtPct } from '../../lib/formato'
import { cursoEjemplo } from '../../lib/plantillas'
import type { Curso } from '../../types/curso'
import { CargarSeed } from '../respaldo/CargarSeed'
import { PanelRespaldo } from '../respaldo/PanelRespaldo'
import { textoImportacion } from '../../lib/respaldo'
import { dispositivoRecordado, estadoServidor, type EstadoServidor } from '../../lib/sincronizacion'
import { BotonGuardarServidor } from '../respaldo/GuardarServidor'

const SIN_SERVIDOR: EstadoServidor = { api: false, hayDatos: false, escritura: false, configurable: false }

/** abrirCarga: la ruta fija #/sincronizar abre directamente «Cargar datos guardados». */
export function ListaCursos({ abrirCarga = false }: { abrirCarga?: boolean }) {
  const cursos = useCursos((s) => s.cursos)
  const guardarCurso = useCursos((s) => s.guardarCurso)
  const [aviso, setAviso] = useState<{ tipo: 'ok' | 'error'; texto: string } | null>(null)
  const [cargandoSeed, setCargandoSeed] = useState(abrirCarga)
  // «Cargar» solo aparece si hay datos en el servidor; «Guardar», solo en dispositivos recordados.
  const [servidor, setServidor] = useState<EstadoServidor>(SIN_SERVIDOR)
  const [recordado, setRecordado] = useState(false)
  const refrescar = () => {
    void estadoServidor().then(setServidor)
    void dispositivoRecordado().then(setRecordado)
  }
  useEffect(refrescar, [])
  const hayServidor = abrirCarga || servidor.hayDatos

  const avisar = (tipo: 'ok' | 'error', texto: string) => setAviso({ tipo, texto })
  const abrirSeed = () => {
    setAviso(null)
    setCargandoSeed(true)
  }

  return (
    <section>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Mis cursos</h1>
          <p className="text-sm text-tenue">Registra cómo se evalúa cada curso y estima lo que necesitas.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {hayServidor && (
            <button onClick={abrirSeed} className="btn-sec">
              <CloudDownload className="size-4" aria-hidden /> Cargar datos guardados
            </button>
          )}
          {servidor.escritura && recordado && cursos.length > 0 && <BotonGuardarServidor onAviso={avisar} onOlvidado={refrescar} />}
          <Link to="/curso/nuevo" className="btn-pri">
            <Plus className="size-4" aria-hidden /> Nuevo curso
          </Link>
        </div>
      </div>

      {cargandoSeed && (
        <CargarSeed
          onCerrar={() => setCargandoSeed(false)}
          onListo={(r, recordadoAhora) => {
            setCargandoSeed(false)
            refrescar()
            avisar('ok', textoImportacion(r) + (recordadoAhora ? ' Este dispositivo cargará automáticamente las versiones nuevas.' : ''))
          }}
        />
      )}

      {aviso && (
        <p role="status" className={`mb-4 rounded-lg border px-3 py-2 text-sm ${aviso.tipo === 'ok' ? CLASES_TONO.ok : CLASES_TONO.mal}`}>
          {aviso.texto}
        </p>
      )}

      {cursos.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-linea bg-white/60 p-10 text-center">
          <BookOpen className="mx-auto size-10 text-tenue" aria-hidden />
          <p className="mt-3 text-lg font-medium">Aún no tienes cursos en este navegador</p>
          <p className="mx-auto mt-1 max-w-md text-sm text-tenue">
            Crea un curso con sus componentes y ponderaciones, carga una copia guardada o prueba con un ejemplo.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <Link to="/curso/nuevo" className="btn-pri">
              <Plus className="size-4" aria-hidden /> Nuevo curso
            </Link>
            {hayServidor && (
              <button onClick={abrirSeed} className="btn-sec">
                <CloudDownload className="size-4" aria-hidden /> Cargar datos guardados
              </button>
            )}
            <button onClick={() => guardarCurso(cursoEjemplo())} className="btn-sec">
              Cargar ejemplo
            </button>
          </div>
        </div>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {cursos.map((c) => (
            <li key={c.id}>
              <TarjetaCurso curso={c} />
            </li>
          ))}
        </ul>
      )}

      <PanelRespaldo onAviso={avisar} servidor={servidor} recordado={recordado} onCambioDispositivo={refrescar} />
    </section>
  )
}

function TarjetaCurso({ curso }: { curso: Curso }) {
  const { resumen, estimacion } = estadoCurso(curso)
  const tono = tonoDe(estimacion, curso)
  const nEval = curso.componentes.reduce((a, c) => a + c.evaluaciones.length, 0)

  return (
    <Link
      to={`/curso/${curso.id}`}
      className="block rounded-xl border border-linea bg-white p-4 shadow-sm transition hover:-translate-y-0.5 hover:border-acento/40 hover:shadow-md"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate font-semibold">{curso.nombre}</p>
          <p className="text-xs text-tenue">
            {curso.codigo ? `${curso.codigo} · ` : ''}
            {curso.componentes.length} componentes · {nEval} evaluaciones
          </p>
        </div>
        <span className={`shrink-0 rounded-full border px-2 py-0.5 text-xs font-medium ${CLASES_TONO[tono]}`}>{textoCorto(estimacion, curso)}</span>
      </div>
      <div className="mt-4 flex items-end justify-between">
        <div>
          <p className="text-xs text-tenue">Promedio actual</p>
          <p className="tabular text-2xl font-semibold">{resumen.parcial === null ? '—' : fmtNota(resumen.parcial, curso.escala)}</p>
        </div>
        <div className="w-1/2">
          <p className="mb-1 text-right text-xs text-tenue">Avance {fmtPct(resumen.avance)}</p>
          <div className="h-1.5 overflow-hidden rounded-full bg-linea">
            <div className="h-full rounded-full bg-tinta" style={{ width: `${resumen.avance * 100}%` }} />
          </div>
        </div>
      </div>
    </Link>
  )
}
