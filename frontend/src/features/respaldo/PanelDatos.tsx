import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, Info, LoaderCircle, LogIn, LogOut, ShieldCheck, Trash2, Download } from 'lucide-react'
import { useSesion } from '../../store/sesion'
import { CLASES_TONO } from '../../lib/estado'
import { useCursos } from '../../store/cursos'
import { ErrorSeed, LARGO_MINIMO_CLAVE } from '../../lib/cifrado'
import { descargarJson, mensajeGuardado, textoImportacion } from '../../lib/respaldo'
import { cerrarSesion, copiaCifradaDeSesion, crearUsuarioEnServidor, iniciarSesion } from '../../lib/sincronizacion'
import { BotonGuardarServidor } from './GuardarServidor'

type Aviso = (tipo: 'ok' | 'error', texto: string) => void

/** Valor actual de un campo del formulario (incluye lo que llenó el autocompletado). */
const valorDe = (form: HTMLFormElement, nombre: string) => {
  const campo = form.elements.namedItem(nombre)
  return campo instanceof HTMLInputElement ? campo.value : ''
}

/**
 * Página «Tus datos» (botón de la cabecera): aviso de uso y sesión.
 * Textos válidos para cualquier visitante. `enfocar`: la ruta fija #/sincronizar
 * deja el cursor en la contraseña.
 */
export function PaginaDatos({ enfocar = false }: { enfocar?: boolean }) {
  const cursos = useCursos((s) => s.cursos)
  const borrarTodo = useCursos((s) => s.borrarTodo)
  const servidor = useSesion((s) => s.servidor)
  const sesion = useSesion((s) => s.sesion)
  const refrescar = useSesion((s) => s.refrescar)
  const [confirmarBorrado, setConfirmarBorrado] = useState(false)
  const [aviso, setAviso] = useState<{ tipo: 'ok' | 'error'; texto: string } | null>(null)
  const onAviso: Aviso = (tipo, texto) => setAviso({ tipo, texto })
  const onCambioSesion = () => void refrescar()
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    void refrescar()
  }, [refrescar])

  useEffect(() => {
    // El formulario aparece cuando responde el servidor (servidor.hayDatos); se enfoca entonces.
    if (enfocar) ref.current?.querySelector<HTMLInputElement>('#clave-sesion')?.focus()
  }, [enfocar, servidor.hayDatos])

  return (
    <section ref={ref}>
      <Link to="/" className="mb-3 inline-flex items-center gap-1 text-sm text-tenue hover:text-tinta">
        <ArrowLeft className="size-4" aria-hidden /> Mis cursos
      </Link>
      <h1 className="text-2xl font-semibold tracking-tight">Tus datos</h1>

      {aviso && (
        <p role="status" className={`mt-4 rounded-lg border px-3 py-2 text-sm ${aviso.tipo === 'ok' ? CLASES_TONO.ok : CLASES_TONO.mal}`}>
          {aviso.texto}
        </p>
      )}

      <div className="mt-5 space-y-5">
        <section className="rounded-xl border border-linea bg-white p-4" aria-labelledby="titulo-sesion">
          <h2 id="titulo-sesion" className="flex items-center gap-2 font-semibold">
            <ShieldCheck className="size-4 text-tenue" aria-hidden /> Sesión
          </h2>
          {sesion.activa ? (
            <SesionActiva recordada={sesion.recordada} usuario={sesion.usuario} onAviso={onAviso} onCambioSesion={onCambioSesion} />
          ) : servidor.api || servidor.hayDatos ? (
            <IniciarSesion conUsuario={servidor.api} onAviso={onAviso} onListo={onCambioSesion} />
          ) : (
            <p className="mt-1 text-sm text-tenue">No hay datos guardados en el servidor.</p>
          )}
        </section>

        <section className="rounded-xl border border-linea bg-white p-4">
          <h2 className="flex items-center gap-2 font-semibold">
            <Info className="size-4 text-tenue" aria-hidden /> Aviso
          </h2>
          <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-tenue">
            <li>Los cálculos son una estimación. Confirma siempre las reglas de evaluación en el programa oficial del curso.</li>
            <li>Tus cursos se guardan en este navegador. Usa «Exportar» para respaldarlos o llevarlos a otro equipo.</li>
            <li>Al iniciar sesión, los datos guardados en el servidor se descifran en este navegador; la contraseña no se envía.</li>
            <li>En equipos compartidos, cierra la sesión y borra los datos de este navegador al terminar.</li>
          </ul>
        </section>

        <section className="rounded-xl border border-linea bg-white p-4">
          <h2 className="font-semibold">Este navegador</h2>
          <p className="mt-0.5 text-sm text-tenue">Quita los cursos guardados aquí y cierra la sesión. Útil en equipos compartidos.</p>
          <div className="mt-2">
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
          </div>
        </section>
      </div>
    </section>
  )
}

function IniciarSesion({ conUsuario, onAviso, onListo }: { conUsuario: boolean; onAviso: Aviso; onListo: () => void }) {
  const importar = useCursos((s) => s.importar)
  const exportar = useCursos((s) => s.exportar)
  const [usuario, setUsuario] = useState('')
  const [clave, setClave] = useState('')
  const [repetida, setRepetida] = useState('')
  const [mantener, setMantener] = useState(false)
  const [cargando, setCargando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // Primera vez de un usuario habilitado por el dueño: se pide repetir la contraseña.
  const [crear, setCrear] = useState<{ usuario: string | null } | null>(null)

  const corta = crear !== null && clave.length > 0 && clave.length < LARGO_MINIMO_CLAVE
  const distinta = crear !== null && repetida.length > 0 && repetida !== clave

  const enviar = async (ev: FormEvent<HTMLFormElement>) => {
    ev.preventDefault()
    if (cargando) return
    // Se leen los campos del formulario, no del estado: el autocompletado del navegador
    // (gestor de contraseñas) llena los campos sin avisar a React, y con el botón
    // deshabilitado según el estado, el clic no hacía nada (solo funcionaba Enter).
    const usuario = valorDe(ev.currentTarget, 'usuario')
    const clave = valorDe(ev.currentTarget, 'clave')
    const repetida = valorDe(ev.currentTarget, 'repetida')
    setUsuario(usuario)
    setClave(clave)
    setRepetida(repetida)
    if (!clave) return setError('Escribe la contraseña.')
    if (crear && clave.length < LARGO_MINIMO_CLAVE) return setError(`La contraseña debe tener al menos ${LARGO_MINIMO_CLAVE} caracteres.`)
    if (crear && repetida !== clave) return setError('Las contraseñas no coinciden.')
    setCargando(true)
    setError(null)
    try {
      if (crear) {
        const r = await crearUsuarioEnServidor(crear.usuario, clave, mantener, exportar, (d) => importar(d, 'mas-reciente'))
        onListo()
        onAviso('ok', `Contraseña creada. ${mensajeGuardado(r)}`)
        return
      }
      const r = await iniciarSesion(usuario, clave, mantener, (d) => importar(d, 'mas-reciente'))
      if (r.tipo === 'crear') {
        setCrear({ usuario: r.usuario })
        setRepetida('')
        return
      }
      onListo()
      onAviso('ok', `Sesión iniciada${r.usuario ? ` como «${r.usuario}»` : ''}. ${textoImportacion(r.resultado)}`)
    } catch (e) {
      setError(e instanceof ErrorSeed ? e.message : 'Los datos no tienen el formato esperado.')
    } finally {
      setCargando(false)
    }
  }

  return (
    <form onSubmit={enviar} className="mt-2 space-y-2">
      {crear && (
        <p className="rounded-md bg-acento-suave px-3 py-2 text-sm text-acento">
          Primera vez{crear.usuario ? ` de «${crear.usuario}»` : ''}: elige tu contraseña (mín. {LARGO_MINIMO_CLAVE} caracteres) y repítela. Tus cursos de este navegador se
          guardarán cifrados en el servidor.
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {conUsuario && (
          <>
            <label htmlFor="usuario-sesion" className="sr-only">
              Usuario
            </label>
            <input
              id="usuario-sesion"
              name="usuario"
              type="text"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              value={usuario}
              disabled={crear !== null}
              onChange={(e) => setUsuario(e.target.value)}
              placeholder="Usuario (opcional)"
              className="campo min-w-0 flex-1 basis-40"
            />
          </>
        )}
        <label htmlFor="clave-sesion" className="sr-only">
          Contraseña
        </label>
        <input
          id="clave-sesion"
          name="clave"
          type="password"
          autoComplete={crear ? 'new-password' : 'current-password'}
          value={clave}
          onChange={(e) => setClave(e.target.value)}
          placeholder="Contraseña"
          className={`campo min-w-0 flex-1 basis-40 ${corta ? 'border-mal' : ''}`}
        />
        {crear && (
          <>
            <label htmlFor="clave-repetida" className="sr-only">
              Repite la contraseña
            </label>
            <input
              id="clave-repetida"
              name="repetida"
              type="password"
              autoComplete="new-password"
              autoFocus
              value={repetida}
              onChange={(e) => setRepetida(e.target.value)}
              placeholder="Repite la contraseña"
              className={`campo min-w-0 flex-1 basis-40 ${distinta ? 'border-mal' : ''}`}
            />
          </>
        )}
        <button type="submit" disabled={cargando} className="btn-pri">
          {cargando ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : <LogIn className="size-4" aria-hidden />}
          {crear ? 'Crear y guardar' : cargando ? 'Entrando…' : 'Iniciar sesión'}
        </button>
        {crear && (
          <button
            type="button"
            className="btn-sec"
            onClick={() => {
              setCrear(null)
              setRepetida('')
            }}
          >
            Cancelar
          </button>
        )}
      </div>
      {conUsuario && !crear && <p className="text-xs text-tenue">Deja el usuario vacío si usas la cuenta principal.</p>}
      {corta && <p className="text-xs text-mal">Mínimo {LARGO_MINIMO_CLAVE} caracteres.</p>}
      {distinta && <p className="text-xs text-mal">No coincide.</p>}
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

function SesionActiva(props: { recordada: boolean; usuario: string | null; onAviso: Aviso; onCambioSesion: () => void }) {
  const { recordada, usuario, onAviso, onCambioSesion } = props
  const exportar = useCursos((s) => s.exportar)
  const hayCursos = useCursos((s) => s.cursos.length > 0)
  return (
    <div className="mt-2 space-y-2">
      <p className="text-sm text-tenue">Sesión iniciada{usuario ? <> como «{usuario}»</> : ''}{recordada ? ' y recordada en este dispositivo' : ' (hasta cerrar esta página)'}.</p>
      <div className="flex flex-wrap gap-2">
        <BotonGuardarServidor onAviso={onAviso} />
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
