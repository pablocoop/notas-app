import { useState } from 'react'
import { parseNumero } from '../../lib/formato'

interface Props {
  valor: number
  onCambio: (valor: number) => void
  etiqueta: string
  sufijo?: string
  className?: string
  min?: number
  /** Color del valor según el total de sus hermanos: azul si falta para 100 %, rojo si sobra. */
  tono?: 'falta' | 'ok' | 'sobra'
}

const CLASE_TONO = { falta: 'border-acento/50 text-acento', ok: '', sobra: 'border-mal/50 text-mal' }

// Muestra hasta 2 decimales (33,33) aunque el valor guardado sea exacto (100/3).
const aTexto = (v: number) => String(Number(v.toFixed(2))).replace('.', ',')

/** Campo numérico que acepta coma decimal; solo propaga valores válidos. */
export function CampoNumero({ valor, onCambio, etiqueta, sufijo, className = '', min = 0, tono = 'ok' }: Props) {
  const [texto, setTexto] = useState(aTexto(valor))
  // Sincroniza si el valor cambia desde fuera (sin pisar lo que el usuario escribe).
  const [previo, setPrevio] = useState(valor)
  if (previo !== valor) {
    setPrevio(valor)
    const actual = parseNumero(texto)
    if (actual === null || Number.isNaN(actual) || Math.abs(actual - valor) > 0.005) setTexto(aTexto(valor))
  }

  const n = parseNumero(texto)
  const invalido = n === null || Number.isNaN(n) || n < min

  return (
    <div className={`relative ${className}`}>
      <input
        type="text"
        inputMode="decimal"
        aria-label={etiqueta}
        aria-invalid={invalido}
        value={texto}
        onChange={(e) => {
          setTexto(e.target.value)
          const v = parseNumero(e.target.value)
          if (v !== null && !Number.isNaN(v) && v >= min) onCambio(v)
        }}
        onBlur={() => invalido && setTexto(aTexto(valor))}
        className={`campo tabular text-right ${sufijo ? 'pr-7' : ''} ${invalido ? 'border-mal' : CLASE_TONO[tono]}`}
      />
      {sufijo && <span className={`pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-sm ${tono === 'ok' ? 'text-tenue' : CLASE_TONO[tono]}`}>{sufijo}</span>}
    </div>
  )
}
