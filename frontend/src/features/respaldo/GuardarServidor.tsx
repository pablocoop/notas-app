import { useState, type FormEvent } from 'react'
import { CloudUpload, LoaderCircle } from 'lucide-react'
import { useCursos, type ResultadoImportacion } from '../../store/cursos'
import { ErrorSeed, LARGO_MINIMO_CLAVE } from '../../lib/cifrado'
import { guardarConContrasena, guardarEnServidor, llaveRecordada, type ResultadoGuardado } from '../../lib/sincronizacion'
import { textoImportacion } from '../../lib/respaldo'

type Aviso = (tipo: 'ok' | 'error', texto: string) => void

const mensajeGuardado = (r: ResultadoGuardado<ResultadoImportacion>) =>
  r.combinado
    ? `Guardado en el servidor. Antes se combinó una versión más nueva de otro dispositivo (${textoImportacion(r.combinado).replace(/^Cursos cargados: /, '').replace(/\.$/, '')}).`
    : 'Guardado en el servidor.'

const mensajeError = (e: unknown) => (e instanceof ErrorSeed ? e.message : 'No se pudo guardar en el servidor.')

/** Botón de un clic para dispositivos recordados. */
export function BotonGuardarServidor({ onAviso, onOlvidado, className = 'btn-sec' }: { onAviso: Aviso; onOlvidado?: () => void; className?: string }) {
  const exportar = useCursos((s) => s.exportar)
  const importar = useCursos((s) => s.importar)
  const [guardando, setGuardando] = useState(false)

  const guardar = async () => {
    setGuardando(true)
    try {
      const llave = await llaveRecordada()
      if (!llave) throw new ErrorSeed('clave-incorrecta', 'Este dispositivo ya no está recordado. Carga los datos con la contraseña.')
      onAviso('ok', mensajeGuardado(await guardarEnServidor(llave, exportar, (d) => importar(d, 'mas-reciente'))))
    } catch (e) {
      onAviso('error', mensajeError(e))
      if (e instanceof ErrorSeed && e.motivo === 'clave-incorrecta') onOlvidado?.()
    } finally {
      setGuardando(false)
    }
  }

  return (
    <button onClick={guardar} disabled={guardando} className={className}>
      {guardando ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : <CloudUpload className="size-4" aria-hidden />}
      {guardando ? 'Guardando…' : 'Guardar en el servidor'}
    </button>
  )
}

/** Primera configuración: fija la contraseña con la que se guardarán y abrirán los datos. */
export function ConfigurarServidor({ onAviso, onListo }: { onAviso: Aviso; onListo: () => void }) {
  const exportar = useCursos((s) => s.exportar)
  const importar = useCursos((s) => s.importar)
  const [clave, setClave] = useState('')
  const [repetida, setRepetida] = useState('')
  const [recordar, setRecordar] = useState(true)
  const [guardando, setGuardando] = useState(false)

  const corta = clave.length > 0 && clave.length < LARGO_MINIMO_CLAVE
  const distinta = repetida.length > 0 && repetida !== clave
  const valida = clave.length >= LARGO_MINIMO_CLAVE && clave === repetida

  const enviar = async (ev: FormEvent) => {
    ev.preventDefault()
    if (!valida) return
    setGuardando(true)
    try {
      onAviso('ok', mensajeGuardado(await guardarConContrasena(clave, recordar, exportar, (d) => importar(d, 'mas-reciente'))))
      setClave('')
      setRepetida('')
      onListo()
    } catch (e) {
      onAviso('error', mensajeError(e))
    } finally {
      setGuardando(false)
    }
  }

  return (
    <form onSubmit={enviar} className="mt-2 space-y-2">
      <p className="text-sm text-tenue">Elige la contraseña con la que se guardarán y abrirán los datos en el servidor.</p>
      <div className="flex flex-wrap items-start gap-2">
        <div className="min-w-0 flex-1 basis-48">
          <label htmlFor="srv-clave" className="sr-only">
            Contraseña del servidor
          </label>
          <input
            id="srv-clave"
            type="password"
            autoComplete="new-password"
            className={`campo ${corta ? 'border-mal' : ''}`}
            placeholder={`Contraseña (mín. ${LARGO_MINIMO_CLAVE} caracteres)`}
            value={clave}
            onChange={(e) => setClave(e.target.value)}
          />
          {corta && <p className="mt-1 text-xs text-mal">Mínimo {LARGO_MINIMO_CLAVE} caracteres.</p>}
        </div>
        <div className="min-w-0 flex-1 basis-48">
          <label htmlFor="srv-repetida" className="sr-only">
            Repite la contraseña del servidor
          </label>
          <input
            id="srv-repetida"
            type="password"
            autoComplete="new-password"
            className={`campo ${distinta ? 'border-mal' : ''}`}
            placeholder="Repite la contraseña"
            value={repetida}
            onChange={(e) => setRepetida(e.target.value)}
          />
          {distinta && <p className="mt-1 text-xs text-mal">No coincide.</p>}
        </div>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={recordar} onChange={(e) => setRecordar(e.target.checked)} className="size-4 accent-tinta" />
        Recordar en este dispositivo
      </label>
      <button type="submit" disabled={!valida || guardando} className="btn-pri">
        {guardando ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : <CloudUpload className="size-4" aria-hidden />}
        Guardar en el servidor
      </button>
    </form>
  )
}
