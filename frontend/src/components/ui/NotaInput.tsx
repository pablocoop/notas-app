import { useState } from 'react'
import type { Escala } from '@notas/shared'
import { parseNumero } from '../../lib/formato'

interface Props {
  valor: number | null
  escala: Escala
  onCambio: (valor: number | null) => void
  etiqueta: string
  placeholder?: string
  className?: string
}

const aTexto = (v: number | null) => (v === null ? '' : String(v).replace('.', ','))

/**
 * Entrada numérica que acepta coma o punto decimal y valida contra la escala.
 * Confirma al salir del campo o con Enter; vacío = pendiente.
 */
export function NotaInput({ valor, escala, onCambio, etiqueta, placeholder = '—', className = '' }: Props) {
  const [texto, setTexto] = useState(aTexto(valor))
  const [error, setError] = useState<string | null>(null)

  // Si el valor cambia desde fuera, reinicia el texto (patrón "ajustar estado al renderizar").
  const [previo, setPrevio] = useState(valor)
  if (previo !== valor) {
    setPrevio(valor)
    setTexto(aTexto(valor))
  }

  const confirmar = () => {
    const n = parseNumero(texto)
    if (n === null) {
      setError(null)
      if (valor !== null) onCambio(null)
      return
    }
    if (Number.isNaN(n) || n < escala.min || n > escala.max) {
      setError(`Entre ${aTexto(escala.min)} y ${aTexto(escala.max)}`)
      return
    }
    setError(null)
    if (n !== valor) onCambio(n)
  }

  return (
    <div className={`relative ${className}`}>
      <input
        type="text"
        inputMode="decimal"
        aria-label={etiqueta}
        aria-invalid={error !== null}
        title={error ?? undefined}
        value={texto}
        placeholder={placeholder}
        onChange={(e) => setTexto(e.target.value)}
        onBlur={confirmar}
        onKeyDown={(e) => {
          if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
          if (e.key === 'Escape') {
            setTexto(aTexto(valor))
            setError(null)
          }
        }}
        className={`tabular w-20 rounded-md border bg-white px-2 py-1.5 text-right text-base font-medium outline-none transition focus:ring-2 ${
          error ? 'border-mal focus:ring-mal/30' : 'border-linea focus:border-acento focus:ring-acento/20'
        }`}
      />
      {error && <p className="absolute right-0 top-full z-10 mt-1 whitespace-nowrap rounded bg-mal px-2 py-0.5 text-xs text-white">{error}</p>}
    </div>
  )
}
