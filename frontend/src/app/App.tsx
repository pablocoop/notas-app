import { HashRouter, Link, Route, Routes } from 'react-router-dom'
import { GraduationCap } from 'lucide-react'
import { ListaCursos } from '../features/cursos/ListaCursos'
import { EditorCurso } from '../features/estructura/EditorCurso'
import { DetalleCurso } from '../features/cursos/DetalleCurso'
import { Autocarga } from './Autocarga'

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
            <span className="text-lg font-semibold tracking-tight">NotasDeNotas</span>
          </Link>
          <span className="hidden rounded-full border border-linea px-2.5 py-0.5 text-xs text-tenue sm:inline">Beta</span>
        </header>

        <Autocarga />
        <main className="flex-1 pb-16">
          <Routes>
            <Route path="/" element={<ListaCursos />} />
            {/* Ruta fija para accesos directos (p. ej. en el celular): abre la carga de datos */}
            <Route path="/sincronizar" element={<ListaCursos abrirCarga />} />
            <Route path="/curso/nuevo" element={<EditorCurso />} />
            <Route path="/curso/:id" element={<DetalleCurso />} />
            <Route path="/curso/:id/editar" element={<EditorCurso />} />
            <Route path="*" element={<NoEncontrado />} />
          </Routes>
        </main>

        <footer className="border-t border-linea py-4 text-xs text-tenue">
          Tus cursos se guardan en este navegador. Para no perderlos, descarga una copia desde «Tus datos».
        </footer>
      </div>
    </HashRouter>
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
