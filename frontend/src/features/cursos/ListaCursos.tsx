import { useState } from 'react'
import { Link } from 'react-router-dom'
import { BookOpen, LogIn, Plus, Upload } from 'lucide-react'
import { useCursos } from '../../store/cursos'
import { CLASES_TONO } from '../../lib/estado'
import { cursoEjemplo } from '../../lib/plantillas'
import { TarjetaCurso } from './TarjetaCurso'
import { useSesion } from '../../store/sesion'
import { useImportarExportar } from '../respaldo/useImportarExportar'
import { BotonGuardarServidor } from '../respaldo/GuardarServidor'


export function ListaCursos() {
  const cursos = useCursos((s) => s.cursos)
  const guardarCurso = useCursos((s) => s.guardarCurso)
  const [aviso, setAviso] = useState<{ tipo: 'ok' | 'error'; texto: string } | null>(null)
  const avisar = (tipo: 'ok' | 'error', texto: string) => setAviso({ tipo, texto })
  const { botones, panel, elegirArchivo } = useImportarExportar(avisar)

  const servidor = useSesion((s) => s.servidor)
  const sesion = useSesion((s) => s.sesion)

  return (
    <section>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3 md:flex-nowrap">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight">Mis cursos</h1>
          <p className="text-sm text-tenue">Registra cómo se evalúa cada curso y estima lo que necesitas.</p>
        </div>
        <div className="flex flex-wrap gap-2 md:shrink-0 md:justify-end">
          {botones}
          <BotonGuardarServidor onAviso={avisar} corto />
          <Link to="/curso/nuevo" className="btn-pri">
            <Plus className="size-4" aria-hidden /> Nuevo curso
          </Link>
        </div>
      </div>

      {panel}

      {aviso && (
        <p role="status" className={`mb-4 rounded-lg border px-3 py-2 text-sm ${aviso.tipo === 'ok' ? CLASES_TONO.ok : CLASES_TONO.mal}`}>
          {aviso.texto}
        </p>
      )}

      {cursos.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-linea bg-white/60 p-10 text-center">
          <BookOpen className="mx-auto size-10 text-tenue" aria-hidden />
          <p className="mt-3 text-lg font-medium">Aún no tienes cursos en este navegador</p>
          <p className="mx-auto mt-1 max-w-md text-sm text-tenue">Crea un curso con sus componentes y ponderaciones, importa una copia o prueba con un ejemplo.</p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <Link to="/curso/nuevo" className="btn-pri">
              <Plus className="size-4" aria-hidden /> Nuevo curso
            </Link>
            <button onClick={elegirArchivo} className="btn-sec">
              <Upload className="size-4" aria-hidden /> Importar
            </button>
            {servidor.hayDatos && !sesion.activa && (
              <Link to="/sincronizar" className="btn-sec">
                <LogIn className="size-4" aria-hidden /> Iniciar sesión
              </Link>
            )}
            <button onClick={() => guardarCurso(cursoEjemplo())} className="btn-sec">
              Cargar ejemplo
            </button>
          </div>
        </div>
      ) : (
        <ul className="grid items-stretch gap-3 sm:grid-cols-2">
          {cursos.map((c) => (
            <li key={c.id}>
              <TarjetaCurso curso={c} />
            </li>
          ))}
        </ul>
      )}

    </section>
  )
}
