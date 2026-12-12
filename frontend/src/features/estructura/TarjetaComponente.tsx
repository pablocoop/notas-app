import { Check, Plus, Trash2, TriangleAlert } from 'lucide-react'
import type { Escala } from '@notas/shared'
import { esRepartoIgual, repartirIgual, type Componente, type Evaluacion, type Grupo } from '../../types/curso'
import { fmtPct, nuevoId } from '../../lib/formato'
import { NUEVO_GRUPO } from '../../lib/grupos'
import { CampoNumero } from '../../components/ui/CampoNumero'
import { NotaInput } from '../../components/ui/NotaInput'

/** Indicador de suma (verde si suma 100 %, ámbar con «Repartir igual» si no). */
export function SumaPorcentaje({ suma, texto, onRepartir }: { suma: number; texto: string; onRepartir?: () => void }) {
  const ok = Math.abs(suma - 100) <= 0.01
  return (
    <span className={`inline-flex flex-wrap items-center gap-1.5 text-xs ${ok ? 'text-ok' : 'font-medium text-meta'}`}>
      {ok ? <Check className="size-3.5" aria-hidden /> : <TriangleAlert className="size-3.5" aria-hidden />}
      {texto}: {Number(suma.toFixed(2)).toLocaleString('es-CL')} %{ok ? '' : ' (debería ser 100 %)'}
      {!ok && onRepartir && (
        <button type="button" className="rounded border border-meta/40 px-1.5 py-0.5 font-medium hover:bg-meta-suave" onClick={onRepartir}>
          Repartir igual
        </button>
      )}
    </span>
  )
}

interface Props {
  comp: Componente
  grupos: Grupo[]
  /** Peso del componente en la nota final (considerando su grupo). */
  pesoFinal: number
  pesosEfectivos: Record<string, number>
  escala: Escala
  onCambio: (fn: (c: Componente) => Componente) => void
  onEliminar: () => void
  onMover: (destino: string | null) => void
}

export function TarjetaComponente({ comp: c, grupos, pesoFinal, pesosEfectivos, escala, onCambio, onEliminar, onMover }: Props) {
  const enGrupo = c.grupoId !== null && grupos.some((g) => g.id === c.grupoId)
  const sumaEv = c.evaluaciones.reduce((a, x) => a + x.peso, 0)
  const setEvs = (fn: (evs: Evaluacion[]) => Evaluacion[]) => onCambio((comp) => ({ ...comp, evaluaciones: fn(comp.evaluaciones) }))
  const setEv = (evId: string, parcial: Partial<Evaluacion>) => setEvs((evs) => evs.map((y) => (y.id === evId ? { ...y, ...parcial } : y)))

  return (
    <div className="rounded-xl border border-linea bg-white">
      <div className="flex flex-wrap items-center gap-2 border-b border-linea bg-papel/60 p-3">
        <input
          className="campo min-w-0 flex-1 basis-40 font-medium"
          aria-label="Nombre del componente"
          value={c.nombre}
          placeholder="Componente"
          onChange={(ev) => onCambio((x) => ({ ...x, nombre: ev.target.value }))}
        />
        <div className="flex items-center gap-1.5">
          <CampoNumero
            className="w-24 shrink-0"
            valor={c.peso}
            sufijo="%"
            etiqueta={enGrupo ? `Peso de ${c.nombre} dentro de su grupo` : `Peso de ${c.nombre} en la nota final`}
            onCambio={(v) => onCambio((x) => ({ ...x, peso: v }))}
          />
          <span className="text-xs leading-tight text-tenue">
            {enGrupo ? (
              <>
                del grupo
                <span className="block">= {fmtPct(pesoFinal / 100, 1)} final</span>
              </>
            ) : (
              'de la final'
            )}
          </span>
        </div>
        <select
          aria-label={`Grupo de ${c.nombre}`}
          className="campo w-auto max-w-44 shrink-0 text-xs"
          value={enGrupo ? (c.grupoId ?? '') : ''}
          onChange={(ev) => onMover(ev.target.value === '' ? null : ev.target.value)}
        >
          <option value="">Sin grupo</option>
          {grupos.map((g) => (
            <option key={g.id} value={g.id}>
              En «{g.nombre || 'Sin nombre'}»
            </option>
          ))}
          <option value={NUEVO_GRUPO}>+ Nuevo grupo…</option>
        </select>
        <button className="btn-icono ml-auto shrink-0" aria-label={`Quitar ${c.nombre}`} onClick={onEliminar}>
          <Trash2 className="size-4" />
        </button>
      </div>

      {c.evaluaciones.length > 0 && (
        <div className="hidden gap-2 px-3 pt-2 text-[11px] font-medium uppercase tracking-wide text-tenue sm:flex">
          <span className="flex-1">Evaluación</span>
          <span className="w-24 text-right" title="Porcentaje dentro del componente">
            % del comp.
          </span>
          <span className="w-20 text-right">Nota</span>
          <span className="w-20 text-right">En la final</span>
          <span className="w-8" />
        </div>
      )}
      <ul className="divide-y divide-linea">
        {c.evaluaciones.map((ev) => (
          <li key={ev.id} className="flex flex-wrap items-center gap-2 px-3 py-2">
            <input
              className="campo min-w-0 flex-1 basis-full sm:basis-0"
              aria-label="Nombre de la evaluación"
              value={ev.nombre}
              placeholder="Evaluación"
              onChange={(x) => setEv(ev.id, { nombre: x.target.value })}
            />
            <CampoNumero
              className="w-24 shrink-0"
              valor={ev.peso}
              sufijo="%"
              etiqueta={`Porcentaje de ${ev.nombre} dentro de ${c.nombre}`}
              onCambio={(v) => setEv(ev.id, { peso: v })}
            />
            <NotaInput
              className="shrink-0"
              valor={ev.nota}
              escala={escala}
              etiqueta={`Nota de ${ev.nombre} (opcional)`}
              placeholder="nota"
              onCambio={(n) => setEv(ev.id, { nota: n })}
            />
            <span className="tabular shrink-0 text-right text-xs text-tenue sm:w-20" title="Peso efectivo en la nota final">
              = {fmtPct(pesosEfectivos[ev.id] ?? 0, 1)}
            </span>
            <button
              className="btn-icono ml-auto shrink-0 sm:ml-0"
              aria-label={`Quitar ${ev.nombre}`}
              onClick={() => setEvs((evs) => (esRepartoIgual(evs) ? repartirIgual(evs.filter((y) => y.id !== ev.id)) : evs.filter((y) => y.id !== ev.id)))}
            >
              <Trash2 className="size-4" />
            </button>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
        <button
          className="inline-flex items-center gap-1 text-sm font-medium text-acento hover:underline"
          onClick={() =>
            setEvs((evs) => {
              const nueva: Evaluacion = { id: nuevoId(), nombre: `${c.nombre.slice(0, 1) || 'E'}${evs.length + 1}`, peso: 100 / (evs.length + 1), nota: null }
              // Si estaban en partes iguales, se mantiene el reparto igual.
              return esRepartoIgual(evs) ? repartirIgual([...evs, nueva]) : [...evs, nueva]
            })
          }
        >
          <Plus className="size-4" aria-hidden /> Evaluación
        </button>
        {c.evaluaciones.length > 0 && <SumaPorcentaje suma={sumaEv} texto="Evaluaciones" onRepartir={() => setEvs(repartirIgual)} />}
      </div>
    </div>
  )
}
