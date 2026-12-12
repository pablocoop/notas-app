import { describe, expect, it } from 'vitest'
import { ErrorSeed, cifrarSeed, descifrarSeed, esSeedCifrada, llaveBase, tokenEscritura } from './cifrado'
import { pesosAPorcentaje } from '../types/curso'

// En los tests se usan pocas iteraciones para que sean rápidos; la app usa 600.000.
const IT = 1000

describe('seed cifrada', () => {
  const contenido = { app: 'notasdenotas', version: 2, cursos: [{ nombre: 'Cálculo — ñandú' }] }

  it('el archivo no deja ver el contenido en claro', async () => {
    const seed = await cifrarSeed(contenido, 'una frase larga y secreta', IT)
    expect(esSeedCifrada({ ...seed, kdf: { ...seed.kdf, iteraciones: 600_000 } })).toBe(true)
    expect(JSON.stringify(seed)).not.toContain('Cálculo')
    // publicar-seed.sh se niega a subir archivos que contengan "cursos"
    expect(JSON.stringify(seed)).not.toContain('cursos')
  })

  it('rechaza seeds con pocas iteraciones (posible manipulación)', async () => {
    const seed = await cifrarSeed(contenido, 'clave', IT)
    await expect(descifrarSeed(seed, 'clave')).rejects.toMatchObject({ motivo: 'formato' })
  })

  it('descifra con 100.000 iteraciones o más y detecta contraseña incorrecta', async () => {
    const seed = await cifrarSeed(contenido, 'una frase larga y secreta', 100_000)
    await expect(descifrarSeed(seed, 'una frase larga y secreta')).resolves.toEqual(contenido)
    const err = await descifrarSeed(seed, 'otra cosa').catch((e: unknown) => e)
    expect(err).toBeInstanceOf(ErrorSeed)
    expect((err as ErrorSeed).motivo).toBe('clave-incorrecta')
  })

  it('la llave recordada (no exportable) abre versiones nuevas con otra sal', async () => {
    const base = await llaveBase('una frase larga y secreta')
    expect(base.extractable).toBe(false)
    const v1 = await cifrarSeed(contenido, 'una frase larga y secreta', 100_000)
    const v2 = await cifrarSeed({ ...contenido, version: 3 }, 'una frase larga y secreta', 100_000)
    await expect(descifrarSeed(v1, base)).resolves.toEqual(contenido)
    await expect(descifrarSeed(v2, base)).resolves.toMatchObject({ version: 3 })
    await expect(descifrarSeed(v2, await llaveBase('otra'))).rejects.toMatchObject({ motivo: 'clave-incorrecta' })
  })

  it('el token de escritura es estable, depende de la contraseña y no es la llave de cifrado', async () => {
    const a1 = await tokenEscritura(await llaveBase('una frase larga y secreta'))
    const a2 = await tokenEscritura(await llaveBase('una frase larga y secreta'))
    const b = await tokenEscritura(await llaveBase('otra frase larga'))
    expect(a1).toBe(a2)
    expect(a1).not.toBe(b)
    expect(a1).toMatch(/^[A-Za-z0-9+/]{43}=$/)
  })

  it('cada cifrado usa sal e IV distintos', async () => {
    const a = await cifrarSeed(contenido, 'x', IT)
    const b = await cifrarSeed(contenido, 'x', IT)
    expect(a.kdf.sal).not.toBe(b.kdf.sal)
    expect(a.cifrado.iv).not.toBe(b.cifrado.iv)
    expect(a.datos).not.toBe(b.datos)
  })
})

describe('migración de pesos v1 → v2', () => {
  it('convierte pesos relativos en porcentajes del componente', () => {
    const c = pesosAPorcentaje({
      componentes: [
        { id: 'a', nombre: 'A', peso: 50, evaluaciones: [
          { id: '1', nombre: '1', peso: 1, nota: null },
          { id: '2', nombre: '2', peso: 3, nota: 5 },
        ] },
        { id: 'b', nombre: 'B', peso: 50, evaluaciones: [] },
      ],
    })
    expect(c.componentes[0].evaluaciones.map((e) => e.peso)).toEqual([25, 75])
    expect(c.componentes[1].evaluaciones).toEqual([])
  })
})
