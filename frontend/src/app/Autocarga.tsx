import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { CloudDownload, X } from 'lucide-react'
import { useCursos } from '../store/cursos'
import { useSesion } from '../store/sesion'
import { autocargar } from '../lib/sincronizacion'
import { textoImportacion } from '../lib/respaldo'

/**
 * Al abrir la página, si este dispositivo está recordado y hay una versión nueva
 * publicada, la carga sin pedir la contraseña y lo informa con un aviso breve.
 */
export function Autocarga() {
  const importar = useCursos((s) => s.importar)
  const [aviso, setAviso] = useState<{ tipo: 'ok' | 'pedir'; texto: string } | null>(null)

  useEffect(() => {
    let vigente = true
    void autocargar((d) => importar(d, 'mas-reciente')).then((r) => {
      if (!vigente) return
      if (r.estado === 'actualizado') setAviso({ tipo: 'ok', texto: `Datos actualizados desde el servidor. ${textoImportacion(r.resultado)}` })
      if (r.estado === 'clave-cambiada') void useSesion.getState().refrescar()
      if (r.estado === 'clave-cambiada') setAviso({ tipo: 'pedir', texto: 'La contraseña de los datos del servidor cambió. Vuelve a iniciar sesión para seguir cargándolos.' })
    })
    return () => {
      vigente = false
    }
  }, [importar])

  if (!aviso) return null
  return (
    <div role="status" className="mb-4 flex items-start justify-between gap-3 rounded-lg border border-acento/30 bg-acento-suave px-3 py-2 text-sm">
      <p className="flex items-start gap-2">
        <CloudDownload className="mt-0.5 size-4 shrink-0" aria-hidden />
        <span>
          {aviso.texto}{' '}
          {aviso.tipo === 'pedir' && (
            <Link to="/sincronizar" className="font-medium text-acento underline" onClick={() => setAviso(null)}>
              Iniciar sesión
            </Link>
          )}
        </span>
      </p>
      <button className="btn-icono -my-1 shrink-0" aria-label="Cerrar aviso" onClick={() => setAviso(null)}>
        <X className="size-4" />
      </button>
    </div>
  )
}
