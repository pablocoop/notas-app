import { useState } from 'react'
import { Calculator, Check, Copy } from 'lucide-react'
import type { Curso } from '../../types/curso'
import { expresionCalculadora, type Separador } from '../../lib/calculadora'
import { fmtCalculo, fmtNota } from '../../lib/formato'

async function copiar(texto: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(texto)
    return true
  } catch {
    // Respaldo para navegadores sin permiso de portapapeles.
    const area = document.createElement('textarea')
    area.value = texto
    area.setAttribute('readonly', '')
    area.style.position = 'fixed'
    area.style.opacity = '0'
    document.body.appendChild(area)
    area.select()
    const ok = document.execCommand('copy')
    area.remove()
    return ok
  }
}

/**
 * Muestra la nota final como una expresión para pegar en la calculadora del celular,
 * con los valores de la simulación (rendidas, fijadas y necesarias).
 */
export function Calculadora({ curso, valores, final }: { curso: Curso; valores: Record<string, number>; final: number }) {
  const [abierta, setAbierta] = useState(false)
  const [sep, setSep] = useState<Separador>(',')
  const [copiado, setCopiado] = useState(false)
  const e = curso.escala
  const expr = expresionCalculadora(curso, valores, sep)

  return (
    <div className="rounded-xl border border-linea bg-white">
      <button
        className="flex w-full items-center justify-between gap-2 px-4 py-2.5 text-left text-sm font-medium"
        aria-expanded={abierta}
        onClick={() => setAbierta((v) => !v)}
      >
        <span className="inline-flex items-center gap-2">
          <Calculator className="size-4 text-tenue" aria-hidden /> Comprobar en una calculadora
        </span>
        <span className="text-xs font-normal text-tenue">{abierta ? 'Ocultar' : 'Ver cálculo'}</span>
      </button>
      {abierta && (
        <div className="space-y-2 border-t border-linea px-4 py-3">
          <p className="text-xs text-tenue">Copia y pega en la calculadora del celular. Usa las notas de esta simulación (rendidas, fijadas y necesarias).</p>
          <code className="tabular block break-all rounded-md bg-papel px-3 py-2 font-mono text-sm select-all">{expr}</code>
          <p className="text-sm">
            = <strong className="tabular">{fmtCalculo(final, e)}</strong> → nota final <strong className="tabular">{fmtNota(final, e)}</strong>
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <button
              className="btn-pri"
              onClick={async () => {
                if (await copiar(expr)) {
                  setCopiado(true)
                  setTimeout(() => setCopiado(false), 2000)
                }
              }}
            >
              {copiado ? <Check className="size-4" aria-hidden /> : <Copy className="size-4" aria-hidden />}
              {copiado ? 'Copiado' : 'Copiar cálculo'}
            </button>
            <label className="inline-flex items-center gap-1.5 text-xs text-tenue">
              Decimales con
              <select className="campo w-auto py-1 text-xs" value={sep} onChange={(ev) => setSep(ev.target.value as Separador)} aria-label="Separador decimal">
                <option value=",">coma (5,5)</option>
                <option value=".">punto (5.5)</option>
              </select>
            </label>
          </div>
        </div>
      )}
    </div>
  )
}
