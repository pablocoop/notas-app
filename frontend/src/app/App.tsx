import { HashRouter, Link, Route, Routes } from 'react-router-dom'
import { useEffect } from 'react'
import { GraduationCap, UserRound } from 'lucide-react'
import { ListaCursos } from '../features/cursos/ListaCursos'
import { EditorCurso } from '../features/estructura/EditorCurso'
import { DetalleCurso } from '../features/cursos/DetalleCurso'
import { Autocarga } from './Autocarga'
import { PaginaDatos } from '../features/respaldo/PanelDatos'
import { useSesion } from '../store/sesion'

// HashRouter: Apache (userdir del DCC) sirve archivos estáticos sin reglas de
// reescritura, así que las rutas viven después del "#" y nunca generan un 404.
export function App() {
  return (
    <HashRouter>
      <div className="mx-auto flex min-h-dvh max-w-4xl flex-col px-4 sm:px-6">
        <header className="flex items-center justify-between py-5">
          <Link to="/" className="flex items-center gap-2 text-tinta">
            <span className="grid size-9 place-items-center rounded-lg bg-tinta text-papel">
              <GraduationCap className="size-5" aria-hidden />
            </span>
            <span className="text-lg font-semibold tracking-tight">
              NotasDeNotas<sup className="ml-1 text-[10px] font-medium uppercase tracking-wide text-tenue">beta</sup>
            </span>
          </Link>
          <BotonDatos />
        </header>

        <Autocarga />
        <main className="flex-1 pb-16">
          <Routes>
            <Route path="/" element={<ListaCursos />} />
            <Route path="/datos" element={<PaginaDatos />} />
            {/* Ruta fija para accesos directos (p. ej. en el celular): «Tus datos» con la contraseña lista */}
            <Route path="/sincronizar" element={<PaginaDatos enfocar />} />
            <Route path="/curso/nuevo" element={<EditorCurso />} />
            <Route path="/curso/:id" element={<DetalleCurso />} />
            <Route path="/curso/:id/editar" element={<EditorCurso />} />
            <Route path="*" element={<NoEncontrado />} />
          </Routes>
        </main>

        <footer className="border-t border-linea py-4 text-xs text-tenue">
          Tus cursos se guardan en este navegador. Para no perderlos, usa «Exportar».
        </footer>
      </div>
    </HashRouter>
  )
}

/** Botón «Tus datos» de la cabecera; el punto verde indica sesión iniciada. */
function BotonDatos() {
  const activa = useSesion((s) => s.sesion.activa)
  const refrescar = useSesion((s) => s.refrescar)
  useEffect(() => {
    void refrescar()
  }, [refrescar])
  return (
    <Link to="/datos" className="btn-sec relative" title={activa ? 'Sesión iniciada' : 'Sesión y aviso de uso'}>
      <UserRound className="size-4" aria-hidden />
      Tus datos
      {activa && <span className="absolute -right-0.5 -top-0.5 size-2.5 rounded-full border-2 border-papel bg-ok" aria-label="Sesión iniciada" />}
    </Link>
  )
}

function NoEncontrado() {
  return (
    <div className="rounded-xl border border-linea bg-white p-8 text-center">
      <p className="text-lg font-medium">No encontramos esta página.</p>
      <Link to="/" className="mt-3 inline-block text-acento underline">
        Volver a mis cursos
      </Link>
    </div>
  )
}
