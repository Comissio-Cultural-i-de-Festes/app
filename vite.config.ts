import { fileURLToPath, URL } from 'node:url'

import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { loadEnv } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig } from 'vitest/config'

import { localeSplit } from './build/localeSplit.ts'
import { trimPrecache } from './build/precache.ts'

const REQUIRED_ENV = [
  'VITE_APP_NAME',
  'VITE_APP_SHORT_NAME',
  'VITE_SUPABASE_URL',
  'VITE_SUPABASE_ANON_KEY',
  // Sense ell, l'HTML enviava el marcador literal i el color era invàlid. Amb
  // `display: standalone` la banda de dalt es pinta a partir d'aquest valor,
  // o sigui que un color invàlid és una banda que no és la que toca.
  'VITE_THEME_COLOR',
] as const

/** El de `--ds-bg-app`. També el del manifest, i el mateix a tots dos llocs. */
const FALLBACK_COLOR = '#fff9ef'

const escapeAttribute = (value: string) =>
  value.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;')

export default defineConfig(({ mode, command }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_')

  const missing = REQUIRED_ENV.filter((key) => !env[key])
  if (missing.length > 0) {
    const message = `Missing env vars: ${missing.join(', ')}. Copy .env.example to .env.`
    // Un valor que faltés arribaria com a %VITE_APP_NAME% literal a la barra de
    // títol, així que un build de release es nega en lloc de produir-ho.
    if (command === 'build') throw new Error(message)
    console.warn(`\n[app-comi] ${message}\n`)
  }

  // RegExp i no funció: Workbox serialitza les funcions a sw.js i les variables del
  // build hi arriben sense definir.
  const supabaseOrigin = env.VITE_SUPABASE_URL ? new URL(env.VITE_SUPABASE_URL).origin : ''
  // Un origen és scheme://host[:port]; l'únic caràcter de la regex que hi pot
  // aparèixer i té significat especial és el punt.
  const supabasePattern = new RegExp(`^${supabaseOrigin.split('.').join('\\.')}/`)

  const precache = trimPrecache()

  // Cloudflare Pages respon `index.html` amb un 200 a qualsevol camí que no
  // existeix, també a un tros o a un wasm d'un desplegament anterior. Guardar-lo
  // amb aquell nom en una memòria cau `CacheFirst` seria servir per sempre una
  // pàgina on hi havia d'haver codi. Sense res de fora per la mateixa raó que
  // `supabasePattern`: Workbox l'escriu tal qual a sw.js.
  const neverHtml = {
    cacheWillUpdate: ({ response }: { response: Response }) =>
      Promise.resolve(
        response.headers.get('content-type')?.includes('text/html') ? null : response,
      ),
  }

  return {
    plugins: [
      react(),
      tailwindcss(),
      // Els textos de la junta, fora de l'entrada: el perquè, al fitxer.
      localeSplit(),
      precache.plugin,
      {
        // La substitució de `%VITE_*%` que fa Vite deixa el marcador tal qual
        // quan la variable no hi és, i aleshores `content="%VITE_THEME_COLOR%"`
        // és un color invàlid. El manifest ja tenia xarxa de seguretat i l'HTML
        // no; ara la comparteixen.
        name: 'app-comi:theme-color',
        transformIndexHtml(html: string) {
          return html.replaceAll('%VITE_THEME_COLOR%', env.VITE_THEME_COLOR || FALLBACK_COLOR)
        },
      },
      {
        // L'origen de Supabase és a l'entorn i no a l'HTML estàtic. Sense
        // origen (un `dev` sense .env) les dues línies se'n van senceres: un
        // `href` buit no és un error però tampoc fa res de bo.
        name: 'app-comi:preconnect',
        transformIndexHtml(html: string) {
          if (supabaseOrigin !== '') return html.replaceAll('%SUPABASE_ORIGIN%', supabaseOrigin)
          return html
            .split('\n')
            .filter((line) => !line.includes('%SUPABASE_ORIGIN%'))
            .join('\n')
        },
      },
      {
        name: 'app-comi:sense-comentaris',
        transformIndexHtml(html: string) {
          return html.replace(/\s*<!--[\s\S]*?-->/g, '')
        },
      },
      {
        // `og:image` ha de ser absoluta i ve de `VITE_SITE_URL`; buida, cau a la ruta
        // relativa. La descripció cau al nom.
        name: 'app-comi:link-preview',
        transformIndexHtml(html: string) {
          const site = (env.VITE_SITE_URL ?? '').trim().replace(/\/+$/, '')
          const description = env.VITE_APP_DESCRIPTION || env.VITE_APP_NAME || ''
          return html
            .replaceAll('%OG_IMAGE_URL%', `${site}/og-image.png`)
            .replaceAll('%OG_DESCRIPTION%', escapeAttribute(description))
        },
      },
      VitePWA({
        registerType: 'autoUpdate',
        injectRegister: null, // registrat explícitament a src/lib/pwa.ts
        includeAssets: ['favicon.png', 'apple-touch-icon.png'],
        // Sense això les icones del manifest hi tornen per una altra porta, i
        // `globIgnores` no les veu. El perquè, a `globIgnores`.
        includeManifestIcons: false,
        manifest: {
          id: '/',
          // Un manifest té un sol nom, així que és el català.
          name: env.VITE_APP_NAME,
          short_name: env.VITE_APP_SHORT_NAME,
          description: env.VITE_APP_DESCRIPTION ?? '',
          lang: env.VITE_DEFAULT_LOCALE ?? 'ca',
          dir: 'ltr',
          start_url: '/',
          scope: '/',
          display: 'standalone',
          orientation: 'portrait',
          // `||` i no `??`: dotenv torna una cadena BUIDA per a un valor sense
          // cometes que comenci per `#` —ho avisa el propi .env.example— i `??`
          // només atrapa null i undefined.
          theme_color: env.VITE_THEME_COLOR || FALLBACK_COLOR,
          background_color: env.VITE_BACKGROUND_COLOR || FALLBACK_COLOR,
          icons: [
            { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
            { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
            {
              src: 'pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          // `generateSW` no deixa afegir un `push` propi: s'enganxa amb
          // `importScripts`. A `public/` perquè el nom no pot portar hash.
          importScripts: ['push.js'],

          // El precache és només sortida del build: aquests globs mai no veuen res
          // fora de dist/. Les fonts no hi són a propòsit: el navegador només
          // descarrega el subconjunt que necessita, i la regla de sota el guarda
          // per sempre, cosa més lleugera que precachear tots els subconjunts en
          // la instal·lació.
          globPatterns: ['**/*.{js,css,html,png,ico,webmanifest}'],
          // No es precarreguen la imatge OG ni les icones de 512; la de 192 la fan
          // servir les notificacions.
          globIgnores: ['og-image.png', 'pwa-512x512.png', 'pwa-maskable-512x512.png'],
          // Les pantalles d'escriptori de la junta i els seus textos, el mapa,
          // el castellà i l'anglès, fora: el perquè i com es decideix són a
          // `build/precache.ts`. Els serveix la regla `chunks` de més avall.
          manifestTransforms: [precache.manifestTransform],
          cleanupOutdatedCaches: true,
          clientsClaim: true,
          skipWaiting: true,
          navigateFallback: '/index.html',
          navigateFallbackDenylist: [/^\/_/, /\/[^/?]+\.[^/]+$/],

          runtimeCaching: [
            // `NetworkOnly` i registrada primer: una còpia a la cau ensenyaria l'estat
            // d'abans de la revelació i desaria tokens.
            ...(supabaseOrigin
              ? [{ urlPattern: supabasePattern, handler: 'NetworkOnly' as const }]
              : []),
            {
              // El decodificador QR (wasm). Deliberadament fora del precache —un
              // megabyte en la instal·lació per a dos-cents socis que mai no
              // obriran l'escàner— i es guarda per sempre quan la porta l'ha
              // descarregat, perquè la segona vegada que s'obre normalment no hi
              // ha senyal amb què baixar-lo.
              urlPattern: /\.wasm$/,
              handler: 'CacheFirst' as const,
              options: {
                cacheName: 'wasm',
                expiration: { maxEntries: 4, maxAgeSeconds: 60 * 60 * 24 * 365 },
                // Del mateix origen: una resposta opaca (0) no hi pot arribar,
                // i acceptar-la només serviria per guardar-ne una d'errònia.
                cacheableResponse: { statuses: [200] },
                plugins: [neverHtml],
              },
            },
            {
              // Self-hosted fonts, same origin, content-hashed filenames.
              urlPattern: ({ request }: { request: Request }) => request.destination === 'font',
              handler: 'CacheFirst' as const,
              options: {
                cacheName: 'fonts',
                expiration: { maxEntries: 12, maxAgeSeconds: 60 * 60 * 24 * 365 },
                cacheableResponse: { statuses: [0, 200] },
              },
            },
            {
              // Els trossos que no són a la precache: les pantalles d'escriptori
              // de la junta i els seus textos, el mapa i els idiomes que no van
              // dins de l'entrada.
              // Si la primera visita n'ha baixat algun abans que el service
              // worker hi manés, `src/lib/firstControl.ts` el torna a demanar
              // perquè passi per aquí. Porten hash al nom i no canvien mai, així
              // que el que s'ha baixat un cop serveix sense xarxa fins que un
              // desplegament el canvia. La ruta de la precache es registra
              // abans, i el que hi és no arriba mai aquí.
              //
              // Funció i no RegExp, i sense res de fora: Workbox l'escriu tal
              // qual a sw.js (vegeu el comentari de `supabaseOrigin`).
              urlPattern: ({ url, sameOrigin }: { url: URL; sameOrigin: boolean }) =>
                sameOrigin &&
                url.pathname.startsWith('/assets/') &&
                /\.(?:js|css)$/.test(url.pathname),
              handler: 'CacheFirst' as const,
              options: {
                cacheName: 'chunks',
                // `CacheFirst` amb edat; sense `purgeOnQuotaError`, que la buidaria
                // sense avisar.
                expiration: { maxEntries: 200, maxAgeSeconds: 60 * 60 * 24 * 365 },
                cacheableResponse: { statuses: [200] },
                // `ignoreVary`: el `fetch` i l'`import` difereixen en `Origin` i sense
                // xarxa no casarien.
                matchOptions: { ignoreVary: true },
                plugins: [neverHtml],
              },
            },
          ],
        },
        devOptions: { enabled: false, type: 'module' },
      }),
    ],
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
        // supabase-js els porta sempre i l'app no els fa servir: el perquè, als fitxers.
        '@supabase/realtime-js': fileURLToPath(new URL('./src/lib/noRealtime.ts', import.meta.url)),
        '@supabase/functions-js': fileURLToPath(
          new URL('./src/lib/noFunctions.ts', import.meta.url),
        ),
        'iceberg-js': fileURLToPath(new URL('./src/lib/noIceberg.ts', import.meta.url)),
      },
    },
    server: { host: true, port: 5173 },
    build: {
      sourcemap: true,
      rolldownOptions: {
        output: {
          // El que comparteixen sis trossos o més va junt, per estalviar peticions. Ni
          // junta ni porta, que van fora del precache.
          codeSplitting: {
            groups: [
              {
                name: 'comu',
                test: /src\/(ui|lib|i18n|config|design)\/(?!locales)|src\/features\/(session|event|home|photos|checkin|share)\//,
                minShareCount: 6,
              },
            ],
          },
        },
      },
    },
    test: {
      environment: 'jsdom',
      globals: true,
      setupFiles: ['./tests/setup.ts'],
      include: ['tests/**/*.test.{ts,tsx}', 'src/**/*.test.{ts,tsx}', 'build/**/*.test.ts'],
      // tests/rls necessita un stack de Supabase en marxa, així que té la seva pròpia
      // configuració i el seu propi script. `npm test` ha de funcionar només amb
      // node_modules.
      exclude: ['tests/rls/**'],
      // Valors sintètics: les proves no llegeixen cap `.env`, o fallarien al CI i la
      // zona horària dependria de qui les executa.
      env: {
        VITE_APP_NAME: 'Associació de Proves',
        VITE_APP_SHORT_NAME: 'proves.',
        VITE_APP_DESCRIPTION: 'Fixture',
        VITE_APP_TAGLINE: 'Campus Alfa',
        VITE_WHATSAPP_URL: 'https://example.test/grup',
        VITE_DEFAULT_LOCALE: 'ca',
        VITE_TIME_ZONE: 'Europe/Madrid',
        VITE_SUPABASE_URL: 'http://127.0.0.1:54321',
        VITE_SUPABASE_ANON_KEY: 'fixture-anon-key',
      },
    },
  }
})
