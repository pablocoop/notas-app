import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Info, LoaderCircle, LogIn, LogOut, ShieldCheck, Trash2, Download } from 'lucide-react'
import { useCursos } from '../../store/cursos'
import { ErrorSeed } from '../../lib/cifrado'
import { descargarJson, textoImportacion } from '../../lib/respaldo'
import { cargarConContrasena, cerrarSesion, copiaCifradaDeSesion, type EstadoServidor } from '../../lib/sincronizacion'
import { BotonGuardarServidor, ConfigurarServidor } from './GuardarServidor'

type Aviso = (tipo: 'ok' | 'error', texto: string) => void

interface Props {
  servidor: EstadoServidor
  sesion: { activa: boolean; recordada: boolean }
  /** Si cambia a un valor > 0, abre la sección y enfoca la contraseña (ruta #/sincronizar o «Iniciar sesión»). */
  abrirSesion: number
  onAviso: Aviso
  onCambioSesion: () => void
}

/** «Tus datos»: aviso de uso y sesión. Textos válidos para cualquier visitante. */
export function PanelDatos({ servidor, sesion, abrirSesion, onAviso, onCambioSesion }: Props) {
  const cursos = useCursos((s) => s.cursos)
  const borrarTodo = useCursos((s) => s.borrarTodo)
  const [confirmarBorrado, setConfirmarBorrado] = useState(false)
  const ref = useRef<HTMLDetailsElement>(null)

  useEffect(() => {
    if (abrirSesion > 0 && ref.current) {
      ref.current.open = true
      ref.current.scrollIntoView({ behavior: 'smooth', block: 'start' })
      // Se enfoca después de abrir la sección (dentro de un <details> cerrado no se puede).
      ref.current.querySelector<HTMLInputElement>('#clave-sesion')?.focus({ preventScroll: true })
    }
    // servidor.hayDatos: el formulario aparece cuando responde el servidor; se reintenta entonces.
  }, [abrirSesion, servidor.hayDatos])

  return (
    <details ref={ref} id="tus-datos" className="mt-10 scroll-mt-4 rounded-xl border border-linea bg-white">
      <summary className="cursor-pointer px-4 py-3 font-medium">Tus datos</summary>
      <div className="space-y-6 border-t border-linea px-4 py-4">
        <section>
          <h3 className="flex items-center gap-2 text-sm font-semibold">
            <Info className="size-4 text-tenue" aria-hidden /> Aviso
          </h3>
          <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-tenue">
            <li>Los cálculos son una estimación. Confirma siempre las reglas de evaluación en el programa oficial del curso.</li>
            <li>Tus cursos se guardan en este navegador. Usa «Exportar» para respaldarlos o llevarlos a otro equipo.</li>
            <li>Al iniciar sesión, los datos guardados en el servidor se descifran en este navegador; la contraseña no se envía.</li>
            <li>En equipos compartidos, cierra la sesión y borra los datos de este navegador al terminar.</li>
          </ul>
        </section>

        <section aria-labelledby="titulo-sesion">
          <h3 id="titulo-sesion" className="flex items-center gap-2 text-sm font-semibold">
            <ShieldCheck className="size-4 text-tenue" aria-hidden /> Sesión
          </h3>
          {sesion.activa ? (
            <SesionActiva servidor={servidor} recordada={sesion.recordada} onAviso={onAviso} onCambioSesion={onCambioSesion} />
          ) : servidor.hayDatos ? (
            <IniciarSesion onAviso={onAviso} onListo={onCambioSesion} />
          ) : servidor.configurable ? (
            <ConfigurarServidor onAviso={onAviso} onListo={onCambioSesion} />
          ) : (
            <p className="mt-1 text-sm text-tenue">No hay datos guardados en el servidor.</p>
          )}
        </section>

        <section>
          {confirmarBorrado ? (
            <span className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-mal/30 bg-mal-suave px-2 py-1 text-sm text-mal">
              ¿Borrar {cursos.length} curso(s) de este navegador y cerrar la sesión?
              <button
                className="rounded px-2 py-1 font-semibold hover:bg-mal hover:text-white"
                onClick={async () => {
                  borrarTodo()
                  await cerrarSesion()
                  onCambioSesion()
                  setConfirmarBorrado(false)
                  onAviso('ok', 'Se borraron los datos de este navegador.')
                }}
              >
                Sí, borrar
              </button>
              <button className="rounded px-2 py-1 hover:bg-white" onClick={() => setConfirmarBorrado(false)}>
                No
              </button>
            </span>
          ) : (
            <button onClick={() => setConfirmarBorrado(true)} disabled={cursos.length === 0 && !sesion.activa} className="btn-sec text-mal">
              <Trash2 className="size-4" aria-hidden /> Borrar datos de este navegador
            </button>
          )}
        </section>
      </div>
    </details>
  )
}

function IniciarSesion({ onAviso, onListo }: { onAviso: Aviso; onListo: () => void }) {
  const importar = useCursos((s) => s.importar)
  const [clave, setClave] = useState('')
  const [mantener, setMantener] = useState(false)
  const [cargando, setCargando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const enviar = async (ev: FormEvent) => {
    ev.preventDefault()
    if (!clave) return
    setCargando(true)
    setError(null)
    try {
      const r = await cargarConContrasena(clave, mantener, (d) => importar(d, 'mas-reciente'))
      setClave('')
      onListo()
      onAviso('ok', `Sesión iniciada. ${textoImportacion(r)}`)
    } catch (e) {
      setError(e instanceof ErrorSeed ? e.message : 'Los datos no tienen el formato esperado.')
    } finally {
      setCargando(false)
    }
  }

  return (
    <form onSubmit={enviar} className="mt-2 space-y-2">
      <div className="flex flex-wrap gap-2">
        <label htmlFor="clave-sesion" className="sr-only">
          Contraseña
        </label>
        <input
          id="clave-sesion"
          type="password"
          autoComplete="current-password"
          value={clave}
          onChange={(e) => setClave(e.target.value)}
          placeholder="Contraseña"
          className="campo min-w-0 flex-1 basis-56"
        />
        <button type="submit" disabled={!clave || cargando} className="btn-pri">
          {cargando ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : <LogIn className="size-4" aria-hidden />}
          {cargando ? 'Entrando…' : 'Iniciar sesión'}
        </button>
      </div>
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" checked={mantener} onChange={(e) => setMantener(e.target.checked)} className="mt-0.5 size-4 accent-tinta" />
        <span>
          Mantener la sesión en este dispositivo
          <span className="block text-xs text-tenue">Al abrir la página se cargarán solas las versiones nuevas. No lo uses en equipos compartidos.</span>
        </span>
      </label>
      {error && (
        <p role="alert" className="text-sm font-medium text-mal">
          {error}
        </p>
      )}
    </form>
  )
}

function SesionActiva({ servidor, recordada, onAviso, onCambioSesion }: { servidor: EstadoServidor; recordada: boolean; onAviso: Aviso; onCambioSesion: () => void }) {
  const exportar = useCursos((s) => s.exportar)
  const hayCursos = useCursos((s) => s.cursos.length > 0)
  return (
    <div className="mt-2 space-y-2">
      <p className="text-sm text-tenue">Sesión iniciada{recordada ? ' y recordada en este dispositivo' : ' (hasta cerrar esta página)'}.</p>
      <div className="flex flex-wrap gap-2">
        {servidor.escritura && hayCursos && <BotonGuardarServidor onAviso={onAviso} onOlvidado={onCambioSesion} />}
        <button
          className="btn-sec"
          disabled={!hayCursos}
          onClick={async () => {
            try {
              descargarJson(`notasdenotas-${new Date().toISOString().slice(0, 10)}.enc.json`, await copiaCifradaDeSesion(exportar()))
            } catch (e) {
              onAviso('error', e instanceof ErrorSeed ? e.message : 'No se pudo generar la copia.')
            }
          }}
        >
          <Download className="size-4" aria-hidden /> Copia cifrada
        </button>
        <button
          className="btn-sec"
          onClick={async () => {
            await cerrarSesion()
            onCambioSesion()
            onAviso('ok', 'Sesión cerrada. Tus cursos siguen en este navegador; bórralos abajo si este equipo es compartido.')
          }}
        >
          <LogOut className="size-4" aria-hidden /> Cerrar sesión
        </button>
      </div>
    </div>
  )
}
