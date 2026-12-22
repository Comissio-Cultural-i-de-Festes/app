/**
 * L'entrada del bundle per a design-sync (`--entry`), i l'únic fitxer d'aquest
 * repo escrit per a ell. L'app mai no l'importa.
 *
 * app-comi és una aplicació, no una llibreria de components publicada: no hi ha
 * cap `dist/` de components compilats ni cap mapa `exports`, així que res no li
 * diu al convertidor què és el sistema de disseny. Aquest fitxer sí: una llista
 * explícita de tot el que es converteix en component de la llibreria publicada.
 * Afegir un component vol dir afegir-hi una línia i una entrada a
 * `componentSrcMap` de `.design-sync/config.json`.
 *
 * També porta `DesignPreviewProviders`, el wrapper que `cfg.provider` posa al
 * voltant de cada targeta de previsualització: diverses de les peces de sota
 * llegeixen context (i18n per al seu text, el router per a `<Link>`, react-query
 * per a les dades en memòria cau) i es renderitzarien en blanc o fallarien sense
 * ell.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useState, type ReactNode } from 'react'
import { I18nextProvider } from 'react-i18next'
import { MemoryRouter } from 'react-router'

import i18n from '@/i18n'

/* ── src/ui — el sistema de disseny pròpiament dit ──────────────────────── */
export { Avatar } from '@/ui/Avatar/Avatar'
export { Button, ButtonGroup } from '@/ui/Button/Button'
export { FieldShell, TextField } from '@/ui/Field/Field'
export { LogoMark, Wordmark } from '@/ui/Logo/Logo'
export { TabBar } from '@/ui/TabBar/TabBar'
export { HomeIcon, ProfileIcon, ProposalsIcon, QrIcon, RankingIcon } from '@/ui/TabBar/icons'

/* ── src/features — les peces que dibuixen en lloc de carregar dades ────── */
export { GoogleButton } from '@/features/entry/GoogleButton'
export { Cover, Fact, Places } from '@/features/event/detail'
export { JuntaHeader } from '@/features/junta/JuntaHeader'
export { ExitPhotoCard } from '@/features/photos/ExitPhotoCard'
export { CarDrawing } from '@/features/rides/CarDrawing'
export { ShareCard } from '@/features/share/ShareCard'

/**
 * Les previsualitzacions mai no carreguen dades: una consulta fallida ha de caure
 * directament a l'estat buit del component, en lloc de reintentar durant trenta
 * segons darrere d'una captura de pantalla. Una targeta que de debò necessita
 * dades omple la memòria cau ella mateixa.
 */
/**
 * Sempre en català. El detector de l'app llegeix l'idioma del navegador, i un
 * chromium sense interfície diu `en-US`; sense això, cada targeta de
 * previsualització es capturaria en una llengua que l'associació no fa servir.
 */
void i18n.changeLanguage('ca')

const previewQueryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: false, staleTime: Infinity, gcTime: Infinity, refetchOnWindowFocus: false },
  },
})

/**
 * Dades en memòria cau per a una cel·la de previsualització, des del react-query
 * del propi bundle.
 *
 * Una previsualització no pot portar el seu propi `QueryClientProvider`: importar
 * @tanstack/react-query dins la targeta compila una SEGONA còpia de la llibreria,
 * el context de la qual el component del bundle mai no llegeix; el proveïdor hi
 * seria i la memòria cau semblaria buida. Omplir la memòria cau ha de passar a
 * aquest costat de la frontera del bundle, i per cel·la, perquè dues cel·les
 * puguin mostrar dos estats de la mateixa consulta.
 */
export function PreviewQuery({
  seed,
  children,
}: {
  readonly seed: readonly (readonly [readonly unknown[], unknown])[]
  readonly children: ReactNode
}) {
  const [client] = useState(() => {
    const c = new QueryClient({
      defaultOptions: { queries: { retry: false, staleTime: Infinity, gcTime: Infinity } },
    })
    for (const [key, data] of seed) c.setQueryData(key, data)
    return c
  })
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>
}

/**
 * Els tres contexts que llegeix aquesta llibreria: i18n per al seu text en
 * català, un router per a `<Link>`, react-query per a les dades en memòria cau.
 * **Aquest és el wrapper que vol una pantalla real**: no afegeix cap marcatge ni
 * estil propi, així que no canvia res de la maquetació.
 */
export function AppComiProviders({ children }: { readonly children: ReactNode }) {
  return (
    <QueryClientProvider client={previewQueryClient}>
      <I18nextProvider i18n={i18n}>
        <MemoryRouter>{children}</MemoryRouter>
      </I18nextProvider>
    </QueryClientProvider>
  )
}

/**
 * `AppComiProviders` més el marc propi de la targeta de previsualització,
 * **només per a la graella de targetes**, mai per a una pantalla.
 *
 * El fons fosc amb padding no és decoració: una targeta conté un component sense
 * res al voltant, i aquests es dibuixen per a `--ds-bg-app` sense tema clar. Una
 * cel·la sense pintar mostraria colors que l'app mai no posa a la pantalla. Una
 * pantalla obté aquest fons de `base.css`.
 */
export function DesignPreviewProviders({ children }: { readonly children: ReactNode }) {
  return (
    <AppComiProviders>
      <div
        style={{
          background: 'var(--ds-bg-app)',
          color: 'var(--ds-text-primary)',
          fontFamily: 'var(--ds-font-body)',
          padding: '24px',
          minHeight: '100%',
        }}
      >
        {children}
      </div>
    </AppComiProviders>
  )
}
