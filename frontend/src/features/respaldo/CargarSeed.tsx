import { useState, type FormEvent } from 'react'
import { CloudDownload, LoaderCircle, X } from 'lucide-react'
import { useCursos, type ResultadoImportacion } from '../../store/cursos'
import { ErrorSeed } from '../../lib/cifrado'
import { cargarConContrasena } from '../../lib/sincronizacion'

interface Props {
  onCerrar: () => void
  onListo: (r: ResultadoImportacion, recordado: boolean) => void
}

/** Descarga los datos publicados en el servidor, los descifra con la contraseña y los guarda en este navegador. */
export function CargarSeed({ onCerrar, onListo }: Props) {
  const importar = useCursos((s) => s.importar)
  const [clave, setClave] = useState('')
  const [recordar, setRecordar] = useState(false)
  const [cargando, setCargando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const enviar = async (ev: FormEvent) => {
    ev.preventDefault()
    if (!clave) return
    setCargando(true)
    setError(null)
    try {
      const r = await cargarConContrasena(clave, recordar, (d) => importar(d, 'mas-reciente'))
      onListo(r, recordar)
    } catch (e) {
      setError(e instanceof ErrorSeed ? e.message : 'Los datos no tienen el formato esperado.')
    } finally {
      setCargando(false)
    }
  }

  return (
    <form onSubmit={enviar} className="mb-5 rounded-xl border border-acento/30 bg-acento-suave p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="flex items-center gap-2 font-medium">
            <CloudDownload className="size-4" aria-hidden /> Cargar datos guardados
          </p>
          <p className="mt-0.5 text-sm text-tenue">
            Ingresa la contraseña para cargar los cursos guardados en el servidor. Si un curso ya existe en este navegador, se mantiene la versión más reciente.
          </p>
        </div>
        <button type="button" onClick={onCerrar} className="btn-icono" aria-label="Cerrar">
          <X className="size-4" />
        </button>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <label htmlFor="clave-seed" className="sr-only">
          Contraseña
        </label>
        <input
          id="clave-seed"
          type="password"
          autoComplete="current-password"
          autoFocus
          value={clave}
          onChange={(e) => setClave(e.target.value)}
          placeholder="Contraseña"
          className="campo min-w-0 flex-1 basis-56"
        />
        <button type="submit" disabled={!clave || cargando} className="btn-pri">
          {cargando ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : <CloudDownload className="size-4" aria-hidden />}
          {cargando ? 'Cargando…' : 'Cargar'}
        </button>
      </div>
      <label className="mt-3 flex items-start gap-2 text-sm">
        <input type="checkbox" checked={recordar} onChange={(e) => setRecordar(e.target.checked)} className="mt-0.5 size-4 accent-tinta" />
        <span>
          Recordar en este dispositivo
          <span className="block text-xs text-tenue">Al abrir la página se cargarán solas las versiones nuevas y podrás guardar cambios sin escribir la contraseña. No lo uses en equipos compartidos.</span>
        </span>
      </label>
      {error && (
        <p role="alert" className="mt-2 text-sm font-medium text-mal">
          {error}
        </p>
      )}
    </form>
  )
}
