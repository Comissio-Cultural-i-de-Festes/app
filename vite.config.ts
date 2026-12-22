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

  // Tot el que serveix Supabase — PostgREST, GoTrue, Realtime, Storage i Edge
  // Functions — viu en aquest mateix origen.
  //
  // Ha de ser una RegExp, no una arrow function. Workbox serialitza una
  // urlPattern en forma de funció dins de sw.js tal qual, així que un closure
  // sobre una variable de temps de build arriba com un identificador no definit,
  // i tot el worker mor amb un ReferenceError abans de registrar cap ruta. Una
  // RegExp es serialitza amb el seu valor inclòs.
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
        // `og:image` ha de ser una URL absoluta: WhatsApp i Facebook no
        // resolen la relativa contra la pàgina. L'origen no surt de res de
        // l'HTML estàtic, així que ve de VITE_SITE_URL. Buida, no fa petar el
        // build: cau a la ruta relativa, que és pitjor per als rastrejadors
        // però millor que un marcador literal.
        //
        // La descripció cau al nom si no n'hi ha: un `og:description` buit fa
        // que alguns rastrejadors se n'inventin una a partir de la pàgina.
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
          // El tros de service worker que rep l'avís de la revelació.
          //
          // `generateSW` —que és el que aquest bloc `workbox` tria— escriu el
          // service worker sencer i no deixa cap lloc on posar un
          // `addEventListener('push')` propi. L'alternativa era `injectManifest`,
          // o sigui escriure i mantenir tot el service worker (precaching,
          // rutes, neteja de memòries cau, el `NetworkOnly` que protegeix la
          // revelació) per afegir-hi vint línies. `importScripts` l'enganxa al
          // que Workbox ja genera.
          //
          // El fitxer viu a `public/` perquè aquesta ruta la resol el service
          // worker en temps d'execució: no és una importació que el bundler
          // pugui reescriure, i per tant el nom no pot portar hash.
          importScripts: ['push.js'],

          // El precache és només sortida del build: aquests globs mai no veuen res
          // fora de dist/. Les fonts no hi són a propòsit: el navegador només
          // descarrega el subconjunt que necessita, i la regla de sota el guarda
          // per sempre, cosa més lleugera que precachear tots els subconjunts en
          // la instal·lació.
          globPatterns: ['**/*.{js,css,html,png,ico,webmanifest}'],
          // Només la veuen els rastrejadors dels enllaços; un soci no la baixa
          // mai i al precache seria pes mort a cada instal·lació.
          //
          // Les dues icones de 512, tampoc: uns 21 KiB gzip. Les fa servir el
          // navegador en instal·lar l'app a la pantalla d'inici, i aleshores
          // les baixa ell, amb la xarxa amb què acaba d'obrir la pàgina; un cop
          // instal·lada, la icona i la pantalla d'arrencada són del sistema.
          // Cap pàgina ni cap avís no les demana. La de 192 sí que es queda:
          // és la de les notificacions (`public/push.js`), juntament amb la
          // insígnia monocroma. I l'iPhone fa servir `apple-touch-icon.png`,
          // que també es queda.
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
            // ───────────────────────────────────────────────────────────────
            //  Contingut amb programació horària. Es registra PRIMER perquè Workbox
            //  fa coincidir les rutes en ordre de registre, així que això eclipsa
            //  qualsevol cosa que un commit futur afegeixi al final.
            //
            //  Estrictament parlant, Workbox ja no guarda res de l'origen creuat sense
            //  una regla, així que això avui és redundant. És aquí perquè la
            //  redundància és invisible: d'aquí a sis mesos algú afegirà un
            //  StaleWhileRevalidate per a /rest/v1/* etiquetat «suport offline» i
            //  trencarà la revelació sense fer soroll.
            //
            //  NetworkOnly, no NetworkFirst. NetworkFirst encara escriu una còpia
            //  a Cache Storage i la serveix quan no hi ha xarxa — i aquesta còpia és
            //  exactament la instantània anterior a la revelació, que mai no s'ha de
            //  mostrar. Fallar en veu alta deixa que la UI mostri un estat sense xarxa
            //  honest.
            //
            //  Segon motiu, independent de la revelació: aquestes respostes estan
            //  autenticades. /auth/v1/token porta refresh tokens, i Cache Storage es
            //  pot llegir per qualsevol script de l'origen i sobreviu al sign-out.
            // ───────────────────────────────────────────────────────────────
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
                // Un build en deixa fora una vintena llarga; n'hi caben uns quants
                // seguits, i els vells marxen primer. L'edat és la de les altres
                // regles: amb `CacheFirst` caducar vol dir tornar a la xarxa.
                //
                // Sense `purgeOnQuotaError`: buidaria aquesta memòria cau quan
                // el navegador s'escanyés d'espai per qualsevol altre motiu,
                // sense dir-ho, i el que no hi hauria després no es veu fins que
                // s'obre sense xarxa.
                expiration: { maxEntries: 200, maxAgeSeconds: 60 * 60 * 24 * 365 },
                cacheableResponse: { statuses: [200] },
                // El que desa `src/lib/firstControl.ts` arriba amb un `fetch()`,
                // i el que el busca després és un `import()`, que porta
                // `Origin`. Amb un `Vary: Origin` a la resposta —el de
                // `vite preview`, i el de qualsevol servidor que faci CORS— les
                // dues peticions no casen: el tros és a la memòria cau, però
                // sense xarxa no en surt. Porten hash i no canvien, o sigui que
                // no hi ha cap variant que distingir.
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
          // EL QUE FAN SERVIR SIS TROSSOS O MÉS VA JUNT. Per defecte cada peça
          // compartida és un fitxer: en sortien cinquanta-dos per obrir la primera
          // pantalla, la majoria de menys d'un kilobyte, i cadascun es comprimeix
          // sol i paga la seva petició. Junts són cinc i 15 KB menys, i 24 KB menys
          // de tota la instal·lació.
          //
          // Sis i no dos: amb un llindar baix hi entraria el que només comparteixen
          // dues pantalles, i ho baixaria tothom en obrir. Ni la junta ni la porta hi
          // són: els seus trossos es queden fora del precache pel que tenen a dins
          // (`build/precache.ts`), i un tros barrejat els hi tornaria a ficar.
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
      // I ha de funcionar només amb node_modules, cosa que vol dir no llegir el .env
      // de ningú. Dues raons, i la segona és la que mossega: config/env.ts llança
      // error si falta VITE_APP_NAME, així que en un clon net i al CI cada suite
      // que l'importa de manera transitiva no es carrega mai. I la zona horària
      // es llegeix de la configuració, així que els tests de dates afirmarien en
      // silenci la zona que tingui posada qui els executa, en lloc de la de
      // l'associació.
      //
      // Valors clarament sintètics, la mateixa regla que les dades de prova de la
      // base de dades: cap associació real, cap campus real, cap clau real.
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
