import { useRef, useState, type FormEvent } from 'react'
import { Download, LoaderCircle, ShieldCheck, Trash2, Upload } from 'lucide-react'
import { useCursos } from '../../store/cursos'
import { descargarJson, textoImportacion } from '../../lib/respaldo'
import { LARGO_MINIMO_CLAVE, cifrarSeed } from '../../lib/cifrado'

interface Props {
  onAviso: (tipo: 'ok' | 'error', texto: string) => void
}

export function PanelRespaldo({ onAviso }: Props) {
  const cursos = useCursos((s) => s.cursos)
  const exportar = useCursos((s) => s.exportar)
  const importar = useCursos((s) => s.importar)
  const borrarTodo = useCursos((s) => s.borrarTodo)
  const archivo = useRef<HTMLInputElement>(null)
  const [confirmarBorrado, setConfirmarBorrado] = useState(false)

  const cargarArchivo = async (f: File) => {
    try {
      onAviso('ok', textoImportacion(importar(JSON.parse(await f.text()))))
    } catch {
      onAviso('error', 'El archivo no es un respaldo válido de NotasDeNotas (si es una seed cifrada, usa «Cargar mis cursos»).')
    }
  }

  return (
    <details className="group mt-10 rounded-xl border border-linea bg-white">
      <summary className="cursor-pointer list-none px-4 py-3 font-medium marker:hidden">
        <span className="inline-flex items-center gap-2">
          <ShieldCheck className="size-4 text-tenue" aria-hidden /> Respaldo y acceso desde otros equipos
        </span>
      </summary>
      <div className="space-y-6 border-t border-linea px-4 py-4">
        <GenerarSeed deshabilitado={cursos.length === 0} contenido={exportar} onAviso={onAviso} />

        <section>
          <h3 className="text-sm font-semibold">Respaldo sin cifrar (solo para ti)</h3>
          <p className="mt-0.5 text-sm text-tenue">Archivo JSON legible. No lo publiques en el servidor.</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <button onClick={() => descargarJson(`notasdenotas-${new Date().toISOString().slice(0, 10)}.json`, exportar())} disabled={cursos.length === 0} className="btn-sec">
              <Download className="size-4" aria-hidden /> Exportar JSON
            </button>
            <button onClick={() => archivo.current?.click()} className="btn-sec">
              <Upload className="size-4" aria-hidden /> Importar JSON
            </button>
            <input
              ref={archivo}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0]
                if (f) void cargarArchivo(f)
                e.target.value = ''
              }}
            />
          </div>
        </section>

        <section>
          <h3 className="text-sm font-semibold">Usaste un computador compartido</h3>
          <p className="mt-0.5 text-sm text-tenue">Quita tus cursos de este navegador. La seed del servidor no se toca.</p>
          <div className="mt-2">
            {confirmarBorrado ? (
              <span className="inline-flex items-center gap-1 rounded-lg border border-mal/30 bg-mal-suave px-2 py-1 text-sm text-mal">
                ¿Borrar {cursos.length} curso(s) de este navegador?
                <button
                  className="rounded px-2 py-1 font-semibold hover:bg-mal hover:text-white"
                  onClick={() => {
                    borrarTodo()
                    setConfirmarBorrado(false)
                    onAviso('ok', 'Se borraron los cursos de este navegador.')
                  }}
                >
                  Sí, borrar
                </button>
                <button className="rounded px-2 py-1 hover:bg-white" onClick={() => setConfirmarBorrado(false)}>
                  No
                </button>
              </span>
            ) : (
              <button onClick={() => setConfirmarBorrado(true)} disabled={cursos.length === 0} className="btn-sec text-mal">
                <Trash2 className="size-4" aria-hidden /> Borrar datos de este navegador
              </button>
            )}
          </div>
        </section>
      </div>
    </details>
  )
}

function GenerarSeed({ deshabilitado, contenido, onAviso }: { deshabilitado: boolean; contenido: () => unknown; onAviso: Props['onAviso'] }) {
  const [clave, setClave] = useState('')
  const [repetida, setRepetida] = useState('')
  const [generando, setGenerando] = useState(false)
  const [lista, setLista] = useState(false)

  const corta = clave.length > 0 && clave.length < LARGO_MINIMO_CLAVE
  const distinta = repetida.length > 0 && repetida !== clave
  const valida = clave.length >= LARGO_MINIMO_CLAVE && clave === repetida

  const generar = async (ev: FormEvent) => {
    ev.preventDefault()
    if (!valida) return
    setGenerando(true)
    try {
      descargarJson('seed.enc.json', await cifrarSeed(contenido(), clave))
      setClave('')
      setRepetida('')
      setLista(true)
    } catch (e) {
      onAviso('error', e instanceof Error ? e.message : 'No se pudo generar la seed.')
    } finally {
      setGenerando(false)
    }
  }

  return (
    <section>
      <h3 className="text-sm font-semibold">Seed cifrada (para cargar tus cursos en otro equipo)</h3>
      <p className="mt-0.5 text-sm text-tenue">
        Guarda tus cursos actuales cifrados con una contraseña. Publícala en el servidor y, desde cualquier equipo, usa «Cargar mis cursos». Sin la contraseña el archivo no
        revela nada. Usa una frase larga y distinta de tu clave del DCC.
      </p>
      <form onSubmit={generar} className="mt-2 flex flex-wrap items-start gap-2">
        <div className="min-w-0 flex-1 basis-48">
          <label htmlFor="seed-clave" className="sr-only">
            Contraseña para la seed
          </label>
          <input
            id="seed-clave"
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
          <label htmlFor="seed-repetida" className="sr-only">
            Repite la contraseña
          </label>
          <input
            id="seed-repetida"
            type="password"
            autoComplete="new-password"
            className={`campo ${distinta ? 'border-mal' : ''}`}
            placeholder="Repite la contraseña"
            value={repetida}
            onChange={(e) => setRepetida(e.target.value)}
          />
          {distinta && <p className="mt-1 text-xs text-mal">No coincide.</p>}
        </div>
        <button type="submit" disabled={deshabilitado || !valida || generando} className="btn-pri">
          {generando ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : <Download className="size-4" aria-hidden />}
          Generar seed cifrada
        </button>
      </form>
      {lista && (
        <div role="status" className="mt-3 rounded-lg border border-ok/30 bg-ok-suave px-3 py-2 text-sm text-ok">
          Se descargó <code>seed.enc.json</code>. Para publicarla, desde la raíz del repo:
          <pre className="mt-1 overflow-x-auto rounded bg-white/70 px-2 py-1 text-xs text-tinta">./scripts/publicar-seed.sh ~/Descargas/seed.enc.json</pre>
          Cada vez que quieras actualizar tus cursos en el servidor, genera y publica una nueva.
        </div>
      )}
    </section>
  )
}
