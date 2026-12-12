import { useState, type FormEvent } from 'react'
import { KeyRound, LoaderCircle, X } from 'lucide-react'
import { useCursos, type ResultadoImportacion } from '../../store/cursos'
import { ErrorSeed, descargarSeedPublicada, descifrarSeed } from '../../lib/cifrado'

interface Props {
  onCerrar: () => void
  onListo: (r: ResultadoImportacion) => void
}

/** Descarga la seed publicada, la descifra con la contraseña y guarda los cursos en este navegador. */
export function CargarSeed({ onCerrar, onListo }: Props) {
  const importar = useCursos((s) => s.importar)
  const [clave, setClave] = useState('')
  const [cargando, setCargando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const enviar = async (ev: FormEvent) => {
    ev.preventDefault()
    if (!clave) return
    setCargando(true)
    setError(null)
    try {
      const seed = await descargarSeedPublicada()
      const datos = await descifrarSeed(seed, clave)
      onListo(importar(datos, 'mas-reciente'))
    } catch (e) {
      setError(e instanceof ErrorSeed ? e.message : 'La seed no tiene el formato esperado.')
    } finally {
      setCargando(false)
    }
  }

  return (
    <form onSubmit={enviar} className="mb-5 rounded-xl border border-acento/30 bg-acento-suave p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="flex items-center gap-2 font-medium">
            <KeyRound className="size-4" aria-hidden /> Cargar mis cursos
          </p>
          <p className="mt-0.5 text-sm text-tenue">
            Descarga tu seed cifrada desde el servidor y la guarda en este navegador. Si un curso ya existe aquí, se conserva la versión editada más recientemente.
          </p>
        </div>
        <button type="button" onClick={onCerrar} className="btn-icono" aria-label="Cerrar">
          <X className="size-4" />
        </button>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <label htmlFor="clave-seed" className="sr-only">
          Contraseña de la seed
        </label>
        <input
          id="clave-seed"
          type="password"
          autoComplete="current-password"
          autoFocus
          value={clave}
          onChange={(e) => setClave(e.target.value)}
          placeholder="Contraseña de la seed"
          className="campo min-w-0 flex-1 basis-56"
        />
        <button type="submit" disabled={!clave || cargando} className="btn-pri">
          {cargando ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : <KeyRound className="size-4" aria-hidden />}
          {cargando ? 'Descifrando…' : 'Cargar'}
        </button>
      </div>
      {error && (
        <p role="alert" className="mt-2 text-sm font-medium text-mal">
          {error}
        </p>
      )}
    </form>
  )
}
