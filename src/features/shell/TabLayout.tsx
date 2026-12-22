import { useLayoutEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, Outlet, useLocation } from 'react-router'

import { PendingBanner } from '@/features/session/PendingBanner'
import { usePendingBanner } from '@/features/session/pendingState'
import { volant } from '@/features/event/vol'
import { enterScreen } from '@/ui/motion'
import { TabBar, type TabId } from '@/ui/TabBar/TabBar'

/**
 * Everything that sits above the tab bar.
 *
 * A layout route rather than a wrapper per screen: with a dozen routes the
 * wrapper version means the bar is re-mounted on every navigation, which on a
 * backdrop-blurred fixed element is a visible flicker, and it means twelve
 * places to forget it.
 *
 * The event screen lives under here too even though it is not a tab. It is
 * reached from the home screen and the bar has to stay put — a screen that
 * loses the navigation is a screen people leave by closing the app.
 *
 * La banda de pendent hi és pel mateix motiu que la barra: és cromàtica de
 * l'aplicació i no d'una pantalla. Aquí es munta un sol cop i les cinc
 * pestanyes no han de saber que existeix; abans era un avís dins de
 * `HomeScreen` que desapareixia en tocar qualsevol altra pestanya, i deixava
 * el QR buit i el botó desactivat del Rànquing sense cap explicació a la
 * vista.
 *
 * `.with-banner` va al contenidor de l'`Outlet` i no a les pantalles perquè
 * aquí és l'únic lloc que sap si la banda hi és i com està col·locada: només
 * fa falta amb la banda plegada, que és la que és `fixed` i per tant no ocupa
 * lloc. Desplegada va al flux i empeny.
 *
 * EL CANVI DE PANTALLA. La pantalla nova puja deu píxels mentre apareix, i
 * s'anima aquí perquè és l'únic lloc que veu canviar el camí. Només el
 * contingut: la barra i la banda es queden quietes, que és el que diu que
 * segueixes a la mateixa app. Tres excepcions:
 *
 *  - L'arrencada no s'anima: obrir l'app ha de ser ensenyar-la.
 *  - El QR tampoc. És el que s'ensenya a la porta amb la cua darrere, i un
 *    codi que encara s'està movent és un codi que l'escàner no llegeix.
 *  - El que ja hi era quan canvia només la cerca (`?…`) no és una pantalla nova.
 *  - Un cartell que vola cap a la seva fitxa ja és l'entrada (`event/vol.tsx`).
 *
 * Amb `transform`, el contenidor es converteix en el bloc de referència dels
 * seus fills `fixed` mentre dura l'animació. Per això embolcalla només
 * l'`Outlet`, no la banda, i els fulls de les pantalles s'obren quan l'usuari
 * toca, molt després dels 220 ms.
 */

/**
 * Una pestanya sense href es mostra desactivada i s'anuncia com a no preparada.
 * Les entrades hi arriben a mesura que arriben les seves pantalles: un href que
 * apunti a una ruta que encara no existeix cauria al comodí i retornaria la
 * persona a l'inici, cosa que es llegeix com un error i no com «no construït».
 */
const HREFS: Partial<Record<TabId, string>> = {
  home: '/',
  ranking: '/ranquing',
  qr: '/qr',
  proposals: '/idees',
  profile: '/perfil',
}

function currentTab(pathname: string): TabId {
  if (pathname.startsWith('/ranquing')) return 'ranking'
  if (pathname.startsWith('/qr')) return 'qr'
  if (pathname.startsWith('/idees')) return 'proposals'
  if (pathname.startsWith('/perfil')) return 'profile'
  return 'home'
}

export function TabLayout() {
  const { t } = useTranslation()
  const { pathname } = useLocation()
  const banner = usePendingBanner()
  const bar = useRef<HTMLElement>(null)
  const screen = useRef<HTMLDivElement>(null)
  const shown = useRef<string | null>(null)
  useLayoutEffect(() => {
    const before = shown.current
    shown.current = pathname
    if (before === null || before === pathname || pathname.startsWith('/qr')) return
    if (volant()) return
    enterScreen(screen.current)
  }, [pathname])
  useLayoutEffect(() => {
    const node = bar.current
    if (!node || typeof ResizeObserver === 'undefined') return
    // L'alçada mesurada ja inclou la zona segura i la vora.
    const root = document.documentElement
    const observer = new ResizeObserver(() => {
      root.style.setProperty('--tabbar-height', node.offsetHeight + 'px')
    })
    observer.observe(node, { box: 'border-box' })
    return () => {
      observer.disconnect()
      root.style.removeProperty('--tabbar-height')
    }
  }, [])

  return (
    <>
      {/* El coixí només quan la banda està plegada i per tant és `fixed`.
          Desplegada va al flux i ja empeny ella mateixa. */}
      <div className={banner.showing && banner.collapsed ? 'with-banner' : ''}>
        <PendingBanner {...banner} />
        <div ref={screen}>
          <Outlet />
        </div>
      </div>
      <TabBar
        ref={bar}
        current={currentTab(pathname)}
        hrefs={HREFS}
        navLabel={t('a11y.tabBar')}
        comingSoonLabel={t('a11y.comingSoon')}
        labels={{
          home: t('nav.home'),
          ranking: t('nav.ranking'),
          qr: t('nav.qr'),
          proposals: t('nav.proposals'),
          profile: t('nav.profile'),
        }}
        renderLink={({ href, className, children, ...rest }) => (
          <Link
            to={href}
            className={className}
            aria-label={rest['aria-label']}
            aria-current={rest['aria-current']}
          >
            {children}
          </Link>
        )}
      />
    </>
  )
}
