import { useRef, useState, type FormEvent } from 'react'
import { Cloud, Download, LoaderCircle, Lock, Smartphone, Trash2, Upload } from 'lucide-react'
import { useCursos } from '../../store/cursos'
import { ErrorSeed, LARGO_MINIMO_CLAVE, cifrarSeed, descifrarSeed, esSeedCifrada } from '../../lib/cifrado'
import { descargarJson, textoImportacion } from '../../lib/respaldo'
import { olvidarDispositivo, type EstadoServidor } from '../../lib/sincronizacion'
import { BotonGuardarServidor, ConfigurarServidor } from './GuardarServidor'

interface Props {
  onAviso: (tipo: 'ok' | 'error', texto: string) => void
}

interface PropsPanel extends Props {
  servidor: EstadoServidor
  recordado: boolean
  onCambioDispositivo: () => void
}

const hoy = () => new Date().toISOString().slice(0, 10)

/** «Tus datos»: copias de seguridad, este dispositivo y borrado. Textos válidos para cualquier visitante. */
export function PanelRespaldo({ onAviso, servidor, recordado, onCambioDispositivo }: PropsPanel) {
  const cursos = useCursos((s) => s.cursos)
  const borrarTodo = useCursos((s) => s.borrarTodo)
  const [confirmarBorrado, setConfirmarBorrado] = useState(false)
  // La configuración inicial solo se ofrece mientras el dueño la tiene habilitada en el servidor.
  const mostrarServidor = servidor.escritura && (recordado || servidor.configurable)

  return (
    <details className="mt-10 rounded-xl border border-linea bg-white" open={servidor.configurable && !recordado ? true : undefined}>
      <summary className="cursor-pointer px-4 py-3 font-medium">Tus datos</summary>
      <div className="space-y-6 border-t border-linea px-4 py-4">
        {mostrarServidor && (
          <section>
            <h3 className="flex items-center gap-2 text-sm font-semibold">
              <Cloud className="size-4 text-tenue" aria-hidden /> Servidor
            </h3>
            {recordado ? (
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <BotonGuardarServidor onAviso={onAviso} onOlvidado={onCambioDispositivo} />
                <span className="text-xs text-tenue">Cifra tus cursos en este dispositivo y los guarda en el servidor.</span>
              </div>
            ) : (
              <ConfigurarServidor onAviso={onAviso} onListo={onCambioDispositivo} />
            )}
          </section>
        )}
        <DescargarCopia hayCursos={cursos.length > 0} onAviso={onAviso} />
        <CargarCopia onAviso={onAviso} />

        <section>
          <h3 className="flex items-center gap-2 text-sm font-semibold">
            <Smartphone className="size-4 text-tenue" aria-hidden /> Este dispositivo
          </h3>
          {recordado ? (
            <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-tenue">
              Carga automáticamente los datos del servidor al abrir la página{servidor.escritura ? ' y puede guardar cambios' : ''}.
              <button
                className="btn-sec"
                onClick={async () => {
                  await olvidarDispositivo()
                  onCambioDispositivo()
                  onAviso('ok', 'Este dispositivo ya no carga los datos automáticamente.')
                }}
              >
                Dejar de recordar
              </button>
            </div>
          ) : (
            <p className="mt-1 text-sm text-tenue">No está configurado para cargar datos automáticamente.</p>
          )}
          <div className="mt-3">
            {confirmarBorrado ? (
              <span className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-mal/30 bg-mal-suave px-2 py-1 text-sm text-mal">
                ¿Borrar {cursos.length} curso(s) de este navegador?
                <button
                  className="rounded px-2 py-1 font-semibold hover:bg-mal hover:text-white"
                  onClick={async () => {
                    borrarTodo()
                    await olvidarDispositivo()
                    onCambioDispositivo()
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
              <button onClick={() => setConfirmarBorrado(true)} disabled={cursos.length === 0 && !recordado} className="btn-sec text-mal">
                <Trash2 className="size-4" aria-hidden /> Borrar datos de este navegador
              </button>
            )}
            <p className="mt-1 text-xs text-tenue">Quita los cursos guardados aquí y olvida este dispositivo. Útil en equipos compartidos.</p>
          </div>
        </section>
      </div>
    </details>
  )
}

function DescargarCopia({ hayCursos, onAviso }: { hayCursos: boolean; onAviso: Props['onAviso'] }) {
  const exportar = useCursos((s) => s.exportar)
  const [proteger, setProteger] = useState(false)
  const [clave, setClave] = useState('')
  const [repetida, setRepetida] = useState('')
  const [generando, setGenerando] = useState(false)

  const corta = clave.length > 0 && clave.length < LARGO_MINIMO_CLAVE
  const distinta = repetida.length > 0 && repetida !== clave
  const valida = !proteger || (clave.length >= LARGO_MINIMO_CLAVE && clave === repetida)

  const descargar = async (ev: FormEvent) => {
    ev.preventDefault()
    if (!valida) return
    if (!proteger) {
      descargarJson(`notasdenotas-${hoy()}.json`, exportar())
      return
    }
    setGenerando(true)
    try {
      descargarJson(`notasdenotas-${hoy()}.enc.json`, await cifrarSeed(exportar(), clave))
      setClave('')
      setRepetida('')
      onAviso('ok', 'Se descargó la copia protegida con contraseña.')
    } catch (e) {
      onAviso('error', e instanceof Error ? e.message : 'No se pudo generar la copia.')
    } finally {
      setGenerando(false)
    }
  }

  return (
    <section>
      <h3 className="flex items-center gap-2 text-sm font-semibold">
        <Download className="size-4 text-tenue" aria-hidden /> Descargar una copia
      </h3>
      <p className="mt-0.5 text-sm text-tenue">Guarda tus cursos en un archivo para respaldarlos o llevarlos a otro equipo.</p>
      <form onSubmit={descargar} className="mt-2 space-y-2">
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={proteger} onChange={(e) => setProteger(e.target.checked)} className="size-4 accent-tinta" />
          <Lock className="size-3.5 text-tenue" aria-hidden /> Proteger con contraseña
        </label>
        {proteger && (
          <div className="flex flex-wrap items-start gap-2">
            <div className="min-w-0 flex-1 basis-48">
              <label htmlFor="copia-clave" className="sr-only">
                Contraseña para la copia
              </label>
              <input
                id="copia-clave"
                type="password"
                autoComplete="new-password"
                className={`campo ${corta ? 'border-mal' : ''}`}
                placeholder={`Contraseña (mín. ${LARGO_MINIMO_CLAVE} caracteres)`}
                value={clave}
                onChange={(e) => setClave(e.target.value)}
              />
              {corta && <p className="mt-1 text-xs text-mal">Mínimo {LARGO_MINIMO_CLAVE} caracteres.</p>}
            </div>
            <div className="min-w-0 flex-1 basis-48">
              <label htmlFor="copia-repetida" className="sr-only">
                Repite la contraseña
              </label>
              <input
                id="copia-repetida"
                type="password"
                autoComplete="new-password"
                className={`campo ${distinta ? 'border-mal' : ''}`}
                placeholder="Repite la contraseña"
                value={repetida}
                onChange={(e) => setRepetida(e.target.value)}
              />
              {distinta && <p className="mt-1 text-xs text-mal">No coincide.</p>}
            </div>
          </div>
        )}
        {proteger && <p className="text-xs text-tenue">Sin la contraseña no se puede abrir la copia ni recuperarla. Usa una frase larga.</p>}
        <button type="submit" disabled={!hayCursos || !valida || generando} className="btn-sec">
          {generando ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : <Download className="size-4" aria-hidden />}
          Descargar copia
        </button>
      </form>
    </section>
  )
}

function CargarCopia({ onAviso }: { onAviso: Props['onAviso'] }) {
  const importar = useCursos((s) => s.importar)
  const archivo = useRef<HTMLInputElement>(null)
  const [cifrada, setCifrada] = useState<unknown>(null)
  const [clave, setClave] = useState('')
  const [cargando, setCargando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const leer = async (f: File) => {
    setError(null)
    try {
      const datos: unknown = JSON.parse(await f.text())
      if (esSeedCifrada(datos)) {
        setCifrada(datos)
        return
      }
      onAviso('ok', textoImportacion(importar(datos)))
    } catch {
      onAviso('error', 'El archivo no es una copia válida de NotasDeNotas.')
    }
  }

  const abrir = async (ev: FormEvent) => {
    ev.preventDefault()
    setCargando(true)
    setError(null)
    try {
      onAviso('ok', textoImportacion(importar(await descifrarSeed(cifrada, clave))))
      setCifrada(null)
      setClave('')
    } catch (e) {
      setError(e instanceof ErrorSeed ? e.message : 'La copia no tiene el formato esperado.')
    } finally {
      setCargando(false)
    }
  }

  return (
    <section>
      <h3 className="flex items-center gap-2 text-sm font-semibold">
        <Upload className="size-4 text-tenue" aria-hidden /> Cargar una copia
      </h3>
      <p className="mt-0.5 text-sm text-tenue">Abre un archivo descargado antes. Si un curso ya existe aquí, se reemplaza por el de la copia.</p>
      <div className="mt-2">
        <button onClick={() => archivo.current?.click()} className="btn-sec">
          <Upload className="size-4" aria-hidden /> Elegir archivo
        </button>
        <input
          ref={archivo}
          type="file"
          accept="application/json,.json"
          className="hidden"
          aria-label="Archivo de copia"
          onChange={(e) => {
            const f = e.target.files?.[0]
            if (f) void leer(f)
            e.target.value = ''
          }}
        />
      </div>
      {cifrada !== null && (
        <form onSubmit={abrir} className="mt-2 flex flex-wrap items-center gap-2">
          <label htmlFor="copia-abrir" className="w-full text-sm">
            Esta copia está protegida. Ingresa su contraseña:
          </label>
          <input
            id="copia-abrir"
            type="password"
            autoComplete="current-password"
            autoFocus
            className="campo min-w-0 flex-1 basis-48"
            value={clave}
            onChange={(e) => setClave(e.target.value)}
          />
          <button type="submit" disabled={!clave || cargando} className="btn-pri">
            {cargando && <LoaderCircle className="size-4 animate-spin" aria-hidden />} Abrir
          </button>
          <button type="button" className="btn-sec" onClick={() => setCifrada(null)}>
            Cancelar
          </button>
          {error && (
            <p role="alert" className="w-full text-sm font-medium text-mal">
              {error}
            </p>
          )}
        </form>
      )}
    </section>
  )
}
