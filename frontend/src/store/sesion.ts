import { create } from 'zustand'
import { estadoServidor, estadoSesion, type EstadoServidor } from '../lib/sincronizacion'

// Estado del servidor (para el usuario de la sesión, o el por defecto) y de la sesión,
// compartido por la cabecera, «Tus datos» y la lista. No se persiste.

interface EstadoSesionApp {
  servidor: EstadoServidor
  sesion: { activa: boolean; recordada: boolean; usuario: string | null }
  refrescar: () => Promise<void>
}

export const useSesion = create<EstadoSesionApp>()((set) => ({
  servidor: { api: false, porDefecto: true, hayDatos: false, escritura: false, configurable: false },
  sesion: { activa: false, recordada: false, usuario: null },
  refrescar: async () => {
    const sesion = await estadoSesion()
    const servidor = await estadoServidor(sesion.activa ? sesion.usuario : null)
    set({ servidor, sesion })
  },
}))
