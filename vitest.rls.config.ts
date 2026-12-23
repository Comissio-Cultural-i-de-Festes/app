import { fileURLToPath, URL } from 'node:url'

import { defineConfig } from 'vitest/config'

/**
 * El nivell PostgREST. Separat de la suite unitària perquè necessita que el stack
 * local de Supabase estigui en marxa, i `npm test` ha de poder executar-se amb
 * només node_modules.
 *
 * Els fitxers s'executen d'un en un: comparteixen una base de dades, i els tests
 * de fitxada muten files deliberadament per poder afirmar què fa el segon escaneig.
 */
export default defineConfig({
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  test: {
    environment: 'node',
    globals: true,
    include: ['tests/rls/**/*.test.ts'],
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 60_000,
    env: { TZ: 'UTC' },
  },
})
