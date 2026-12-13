import { useState } from 'react'
import { CloudUpload, LoaderCircle } from 'lucide-react'
import { useCursos } from '../../store/cursos'
import { ErrorSeed } from '../../lib/cifrado'
import { guardarEnServidor, sesionActual } from '../../lib/sincronizacion'
import { mensajeErrorServidor, mensajeGuardado } from '../../lib/respaldo'

type Aviso = (tipo: 'ok' | 'error', texto: string) => void

/** Guarda los cursos en la carpeta del usuario de la sesión. */
export function BotonGuardarServidor({ onAviso, onOlvidado, className = 'btn-sec' }: { onAviso: Aviso; onOlvidado?: () => void; className?: string }) {
  const exportar = useCursos((s) => s.exportar)
  const importar = useCursos((s) => s.importar)
  const [guardando, setGuardando] = useState(false)

  const guardar = async () => {
    setGuardando(true)
    try {
      const sesion = await sesionActual()
      if (!sesion) throw new ErrorSeed('clave-incorrecta', 'La sesión se cerró. Vuelve a iniciar sesión.')
      onAviso('ok', mensajeGuardado(await guardarEnServidor(sesion, exportar, (d) => importar(d, 'mas-reciente'))))
    } catch (e) {
      onAviso('error', mensajeErrorServidor(e))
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
