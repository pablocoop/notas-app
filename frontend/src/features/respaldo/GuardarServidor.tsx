import { create } from 'zustand'
import { CloudUpload, LoaderCircle } from 'lucide-react'
import { useCursos } from '../../store/cursos'
import { useSesion } from '../../store/sesion'
import { ErrorSeed } from '../../lib/cifrado'
import { guardarEnServidor, sesionActual } from '../../lib/sincronizacion'
import { mensajeErrorServidor, mensajeGuardado } from '../../lib/respaldo'

type Aviso = (tipo: 'ok' | 'error', texto: string) => void

// Un solo guardado a la vez, compartido por todos los botones (lista de cursos y «Tus datos»):
// mientras uno guarda, los demás muestran «Guardando…» y no lanzan otro.
const useGuardado = create<{ guardando: boolean }>()(() => ({ guardando: false }))

async function guardar(onAviso: Aviso) {
  if (useGuardado.getState().guardando) return
  useGuardado.setState({ guardando: true })
  const { exportar, importar } = useCursos.getState()
  try {
    const sesion = await sesionActual()
    if (!sesion) throw new ErrorSeed('clave-incorrecta', 'La sesión se cerró. Vuelve a iniciar sesión.')
    onAviso('ok', mensajeGuardado(await guardarEnServidor(sesion, exportar, (d) => importar(d, 'mas-reciente'))))
  } catch (e) {
    onAviso('error', mensajeErrorServidor(e))
    // La sesión quedó inválida: se actualiza el estado para ocultar los botones.
    if (e instanceof ErrorSeed && e.motivo === 'clave-incorrecta') void useSesion.getState().refrescar()
  } finally {
    useGuardado.setState({ guardando: false })
  }
}

/**
 * «Guardar en el servidor»: se muestra solo con la sesión iniciada, si el servidor
 * permite guardar y hay cursos. El mismo componente se usa en la lista y en «Tus datos».
 */
export function BotonGuardarServidor({ onAviso, className = 'btn-sec', corto = false }: { onAviso: Aviso; className?: string; /** Etiqueta «Guardar» (cabeceras con poco espacio). */ corto?: boolean }) {
  const guardando = useGuardado((s) => s.guardando)
  const activa = useSesion((s) => s.sesion.activa)
  const escritura = useSesion((s) => s.servidor.escritura)
  const hayCursos = useCursos((s) => s.cursos.length > 0)

  if (!activa || !escritura || !hayCursos) return null
  return (
    <button
      onClick={() => void guardar(onAviso)}
      disabled={guardando}
      className={className}
      aria-label={corto && !guardando ? 'Guardar en el servidor' : undefined}
      title={corto ? 'Guardar en el servidor' : undefined}
    >
      {guardando ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : <CloudUpload className="size-4" aria-hidden />}
      {guardando ? 'Guardando…' : corto ? 'Guardar' : 'Guardar en el servidor'}
    </button>
  )
}
