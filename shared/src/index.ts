// @notas/shared — punto de entrada.
// Mientras el repositorio no use npm workspaces (fase 0 de arch.md), el
// frontend lo importa con el alias "@notas/shared" definido en vite.config.ts
// y tsconfig.app.json.
export * from './engine/types'
export { pesosEfectivos } from './engine/arbol'
export { redondear, truncar, techo, acotar, EPS } from './engine/redondeo'
export { resumir, simular, estimar, objetivoEfectivo, notaPresentada } from './engine/calculo'
export { analizar } from './engine/analisis'
export type { Analisis, Escenario, IdEscenario, PendienteAnalizada, Viabilidad } from './engine/analisis'
