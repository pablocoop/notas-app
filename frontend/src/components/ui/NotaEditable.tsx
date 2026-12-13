import { useRef, useState } from 'react'
import type { Escala } from '@notas/shared'
import { fmtNota, parseNumero } from '../../lib/formato'

interface Props {
  valor: number
  escala: Escala
  /** Recibe la nota escrita, ya en la escala (paso de la escala, dentro de min–max). Con `vacioLibera`, null = vaciar. */
  onConfirmar: (valor: number | null) => void
  etiqueta: string
  /** Clases de ancho y color/fondo (p. ej. la píldora de la nota necesaria). */
  className?: string
  /** Si se borra el campo, se confirma null (p. ej. liberar una nota fijada). */
  vacioLibera?: boolean
}

const paso = (v: number, e: Escala) => Math.round(v * 10 ** e.decimales) / 10 ** e.decimales

/**
 * Nota que se muestra como texto pero se puede escribir (alternativa a la barra).
 * Confirma con Enter o al salir del campo; Esc descarta. Acepta coma o punto.
 */
export function NotaEditable({ valor, escala: e, onConfirmar, etiqueta, className = 'w-16', vacioLibera = false }: Props) {
  // null = no se está editando: se muestra el valor actual (que puede cambiar desde fuera).
  const [texto, setTexto] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  // Al hacer clic, el mouseup deseleccionaría el texto seleccionado en el foco.
  const recienEnfocado = useRef(false)

  const confirmar = () => {
    if (texto === null) return
    const n = parseNumero(texto)
    if (n === null) {
      setTexto(null)
      setError(null)
      if (vacioLibera) onConfirmar(null)
      return
    }
    if (Number.isNaN(n) || n < e.min || n > e.max) {
      setError(`Entre ${fmtNota(e.min, e)} y ${fmtNota(e.max, e)}`)
      return
    }
    setTexto(null)
    setError(null)
    onConfirmar(paso(n, e))
  }

  return (
    <span className="relative inline-block">
      <input
        type="text"
        inputMode="decimal"
        aria-label={etiqueta}
        aria-invalid={error !== null}
        title="Escribe una nota"
        value={texto ?? fmtNota(valor, e)}
        onFocus={(ev) => {
          setTexto(fmtNota(valor, e))
          ev.target.select()
          recienEnfocado.current = true
        }}
        onMouseUp={(ev) => {
          if (recienEnfocado.current) ev.preventDefault()
          recienEnfocado.current = false
        }}
        onChange={(ev) => setTexto(ev.target.value)}
        onBlur={() => {
          confirmar()
          // Si quedó inválido, al salir se vuelve al valor actual.
          setTexto(null)
          setError(null)
        }}
        onKeyDown={(ev) => {
          if (ev.key === 'Enter') confirmar()
          if (ev.key === 'Escape') {
            setTexto(null)
            setError(null)
            ev.currentTarget.blur()
          }
        }}
        className={`tabular cursor-text rounded-md border px-2 text-right font-semibold outline-none transition hover:border-tinta/25 focus:border-acento focus:bg-white focus:text-tinta focus:ring-2 focus:ring-acento/20 ${
          error ? 'border-mal' : 'border-transparent'
        } ${className}`}
      />
      {error && (
        <span role="alert" className="absolute right-0 top-full z-10 mt-1 whitespace-nowrap rounded bg-mal px-2 py-0.5 text-xs font-normal text-white">
          {error}
        </span>
      )}
    </span>
  )
}
