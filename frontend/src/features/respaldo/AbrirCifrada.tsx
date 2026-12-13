import { useState, type FormEvent } from 'react'
import { LoaderCircle, X } from 'lucide-react'
import { ErrorSeed } from '../../lib/cifrado'

/** Pide la contraseña de una copia cifrada al importarla. */
export function AbrirCifrada({ onCerrar, onAbrir }: { onCerrar: () => void; onAbrir: (clave: string) => Promise<void> }) {
  const [clave, setClave] = useState('')
  const [cargando, setCargando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const enviar = async (ev: FormEvent<HTMLFormElement>) => {
    ev.preventDefault()
    if (cargando) return
    // Valor del campo, no del estado: el autocompletado del navegador no avisa a React.
    const campo = ev.currentTarget.elements.namedItem('clave')
    const valor = campo instanceof HTMLInputElement ? campo.value : clave
    setClave(valor)
    if (!valor) return setError('Escribe la contraseña.')
    setCargando(true)
    setError(null)
    try {
      await onAbrir(valor)
    } catch (e) {
      setError(e instanceof ErrorSeed ? e.message : 'La copia no tiene el formato esperado.')
    } finally {
      setCargando(false)
    }
  }

  return (
    <form onSubmit={enviar} className="mb-5 rounded-xl border border-acento/30 bg-acento-suave p-4">
      <div className="flex items-start justify-between gap-3">
        <label htmlFor="clave-copia" className="font-medium">
          Esta copia está protegida. Ingresa su contraseña:
        </label>
        <button type="button" onClick={onCerrar} className="btn-icono" aria-label="Cancelar">
          <X className="size-4" />
        </button>
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
        <input
          id="clave-copia"
          name="clave"
          type="password"
          autoComplete="current-password"
          autoFocus
          className="campo min-w-0 flex-1 basis-56"
          value={clave}
          onChange={(e) => setClave(e.target.value)}
        />
        <button type="submit" disabled={cargando} className="btn-pri">
          {cargando && <LoaderCircle className="size-4 animate-spin" aria-hidden />} Abrir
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
