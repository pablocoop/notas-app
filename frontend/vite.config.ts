/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'

const shared = fileURLToPath(new URL('../shared/src', import.meta.url))

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  // Rutas relativas: el mismo build funciona en https://users.dcc.uchile.cl/~posorio/notas/
  // (Apache userdir) o en cualquier otra subcarpeta, sin reconstruir.
  // Se puede forzar con VITE_BASE=/~usuario/carpeta/ si hiciera falta.
  base: process.env.VITE_BASE ?? './',
  resolve: {
    alias: {
      // Paquete compartido (motor de cálculo). Pasará a ser un workspace npm en la fase 0.
      '@notas/shared': `${shared}/index.ts`,
    },
  },
  server: {
    fs: { allow: ['..'] },
  },
  test: {
    include: ['src/**/*.test.{ts,tsx}', '../shared/src/**/*.test.ts'],
    exclude: ['**/node_modules/**', 'src/shared/**'],
  },
})
