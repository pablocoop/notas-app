import { create } from 'zustand'
import { estadoServidor, estadoSesion, type EstadoServidor } from '../lib/sincronizacion'

// Estado del servidor y de la sesión, compartido por la cabecera, «Tus datos» y la lista.
// No se persiste: se consulta al abrir la página y tras iniciar o cerrar sesión.

interface EstadoSesionApp {
  servidor: EstadoServidor
  sesion: { activa: boolean; recordada: boolean }
  refrescar: () => Promise<void>
}

export const useSesion = create<EstadoSesionApp>()((set) => ({
  servidor: { api: false, hayDatos: false, escritura: false, configurable: false },
  sesion: { activa: false, recordada: false },
  refrescar: async () => {
    const [servidor, sesion] = await Promise.all([estadoServidor(), estadoSesion()])
    set({ servidor, sesion })
  },
}))
