import type { Escala } from '@notas/shared'

export interface PresetEscala {
  id: string
  nombre: string
  escala: Escala
}

export const PRESETS_ESCALA: PresetEscala[] = [
  { id: 'cl', nombre: 'Chile 1,0 – 7,0 (aprueba con 4,0)', escala: { min: 1, max: 7, aprobacion: 4, decimales: 1, redondeo: 'half-up' } },
  { id: 'cl-2', nombre: 'Chile 1,00 – 7,00 (dos decimales)', escala: { min: 1, max: 7, aprobacion: 4, decimales: 2, redondeo: 'half-up' } },
  { id: '20', nombre: '0 – 20 (aprueba con 10)', escala: { min: 0, max: 20, aprobacion: 10, decimales: 1, redondeo: 'half-up' } },
  { id: '10', nombre: '0 – 10 (aprueba con 5)', escala: { min: 0, max: 10, aprobacion: 5, decimales: 1, redondeo: 'half-up' } },
  { id: '100', nombre: '0 – 100 (aprueba con 60)', escala: { min: 0, max: 100, aprobacion: 60, decimales: 0, redondeo: 'half-up' } },
]

export const ESCALA_POR_DEFECTO = PRESETS_ESCALA[0].escala

export function presetDe(escala: Escala): string {
  const p = PRESETS_ESCALA.find((p) => JSON.stringify(p.escala) === JSON.stringify(escala))
  return p?.id ?? 'custom'
}
