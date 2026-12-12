import type { CSSProperties } from 'react'
import type { Escala } from '@notas/shared'

interface Props {
  valor: number
  escala: Escala
  onCambio: (valor: number) => void
  etiqueta: string
  /** Libre = valor calculado por el motor (no fijado por el usuario). */
  libre?: boolean
  color?: string
}

export function SliderNota({ valor, escala, onCambio, etiqueta, libre = false, color }: Props) {
  const paso = 10 ** -escala.decimales
  const relleno = ((valor - escala.min) / (escala.max - escala.min)) * 100
  const style = {
    '--relleno': `${Math.min(100, Math.max(0, relleno))}%`,
    ...(color ? { '--color-barra': color } : {}),
  } as CSSProperties

  return (
    <input
      type="range"
      className={`slider-nota ${libre ? 'libre' : ''}`}
      min={escala.min}
      max={escala.max}
      step={paso}
      value={valor}
      aria-label={etiqueta}
      style={style}
      onChange={(e) => onCambio(Number(e.target.value))}
    />
  )
}
