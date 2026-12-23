import { useLayoutEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, Outlet, useLocation } from 'react-router'

import { PendingBanner } from '@/features/session/PendingBanner'
import { BandaObertaContext, usePendingBanner } from '@/features/session/pendingState'
import { volant } from '@/features/event/vol'
import { enterScreen } from '@/ui/motion'
import { TabBar, type TabId } from '@/ui/TabBar/TabBar'

/**
 * La barra de pestanyes i la banda de pendent, en una ruta perquè no es tornin a muntar (la barra
 * parpellejaria). `.with-banner` només cal amb la banda plegada, que és `fixed`.
 *
 * El contingut s'anima en canviar de camí, però no en arrencar, al QR (l'escàner no el llegiria),
 * si només canvia la cerca ni quan hi vola un cartell. El `transform` fa de bloc de referència dels
 * `fixed`, per això només embolcalla l'`Outlet`.
 */

/**
 * Sense `href`, la pestanya surt desactivada: un enllaç a una ruta que no hi és portaria a l'Inici.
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
          <BandaObertaContext value={banner.showing && !banner.collapsed}>
            <Outlet />
          </BandaObertaContext>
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
