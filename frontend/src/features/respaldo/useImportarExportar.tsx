import { useRef, useState } from 'react'
import { Download, Upload } from 'lucide-react'
import { useCursos } from '../../store/cursos'
import { descifrarSeed, esSeedCifrada } from '../../lib/cifrado'
import { AbrirCifrada } from './AbrirCifrada'
import { descargarJson, textoImportacion } from '../../lib/respaldo'

type Aviso = (tipo: 'ok' | 'error', texto: string) => void

/**
 * Exportar / Importar para la cabecera. Importar acepta copias normales y copias
 * cifradas (en ese caso pide su contraseña). Devuelve los botones y el panel de
 * contraseña por separado para ubicarlos en la página.
 */
export function useImportarExportar(onAviso: Aviso) {
  const cursos = useCursos((s) => s.cursos)
  const exportar = useCursos((s) => s.exportar)
  const importar = useCursos((s) => s.importar)
  const archivo = useRef<HTMLInputElement>(null)
  const [cifrada, setCifrada] = useState<unknown>(null)

  const leer = async (f: File) => {
    try {
      const datos: unknown = JSON.parse(await f.text())
      if (esSeedCifrada(datos)) {
        setCifrada(datos)
        return
      }
      onAviso('ok', textoImportacion(importar(datos)))
    } catch {
      onAviso('error', 'El archivo no es una copia válida de NotasDeNotas.')
    }
  }

  const botones = (
    <>
      <button onClick={() => descargarJson(`notasdenotas-${new Date().toISOString().slice(0, 10)}.json`, exportar())} disabled={cursos.length === 0} className="btn-sec">
        <Download className="size-4" aria-hidden /> Exportar
      </button>
      <button onClick={() => archivo.current?.click()} className="btn-sec">
        <Upload className="size-4" aria-hidden /> Importar
      </button>
      <input
        ref={archivo}
        type="file"
        accept="application/json,.json"
        className="hidden"
        aria-label="Archivo para importar"
        onChange={(e) => {
          const f = e.target.files?.[0]
          if (f) void leer(f)
          e.target.value = ''
        }}
      />
    </>
  )

  const panel =
    cifrada === null ? null : (
      <AbrirCifrada
        onCerrar={() => setCifrada(null)}
        onAbrir={async (clave) => {
          const r = importar(await descifrarSeed(cifrada, clave))
          setCifrada(null)
          onAviso('ok', textoImportacion(r))
        }}
      />
    )

  return { botones, panel, elegirArchivo: () => archivo.current?.click() }
}
