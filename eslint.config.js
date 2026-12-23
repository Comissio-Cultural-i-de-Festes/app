import js from '@eslint/js'
import globals from 'globals'
import tseslint from 'typescript-eslint'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import prettier from 'eslint-config-prettier/flat'

export default tseslint.config(
  {
    ignores: [
      'dist/**',
      'dev-dist/**',
      'coverage/**',
      'supabase/.temp/**',
      'supabase/.branches/**',
      '.remember/**',
      // Els worktrees locals són checkouts complets d'aquest mateix repo. Si es deixen,
      // cada fitxer es linta dues vegades i el parser de TypeScript rebutja totes
      // dues, perquè dues arrels de tsconfig són dues arrels de projecte candidates.
      '**/worktrees/**',
      // design-sync: scripts convertidors preparats i la seva sortida de build, cap dels
      // quals és nostre. `.design-sync/` SÍ és nostre, però queda fora del `include`
      // de tsconfig.app, així que el lint tipat no el pot resoldre. Vegeu
      // .design-sync/NOTES.md.
      '.ds-sync/**',
      'ds-bundle/**',
      '.design-sync/**',
      // Runtime de Deno, la seva pròpia toolchain i la seva pròpia resolució de tipus.
      'supabase/functions/**',
      // Generat per `npm run db:types`. Reformatar-lo faria que la comprovació de deriva
      // comparés el nostre format amb el del generador per sempre.
      'src/lib/database.types.ts',
    ],
  },
  js.configs.recommended,
  tseslint.configs.recommendedTypeChecked,
  tseslint.configs.stylisticTypeChecked,
  {
    files: ['**/*.{ts,tsx}'],
    languageOptions: {
      globals: globals.browser,
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
  },
  reactHooks.configs.flat.recommended,
  {
    files: ['**/*.{ts,tsx}'],
    plugins: { 'react-refresh': reactRefresh },
    rules: {
      'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],
      '@typescript-eslint/consistent-type-imports': [
        'error',
        { prefer: 'type-imports', fixStyle: 'inline-type-imports' },
      ],
    },
  },
  {
    files: ['**/*.{js,mjs,cjs}'],
    extends: [tseslint.configs.disableTypeChecked],
    languageOptions: { globals: globals.node },
  },
  {
    files: ['public/tema.js'],
    languageOptions: { globals: globals.browser },
  },
  {
    // Els tipus de Node estan activats a tot el projecte perquè els tests puguin llegir
    // fixtures del disc. El codi de l'aplicació s'executa en un navegador i no ha de
    // buscar-los.
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/**/*.test.{ts,tsx}'],
    rules: {
      'no-restricted-globals': [
        'error',
        {
          name: 'process',
          message: 'Browser code has no process. Read config from src/config/env.ts.',
        },
        { name: '__dirname', message: 'Browser code has no __dirname.' },
      ],
    },
  },
  {
    files: ['tests/**/*.{ts,tsx}', 'src/**/*.test.{ts,tsx}'],
    rules: { '@typescript-eslint/no-non-null-assertion': 'off' },
  },
  prettier,
)
