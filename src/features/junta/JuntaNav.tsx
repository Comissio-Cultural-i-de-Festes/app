import { useTranslation } from 'react-i18next'
import { NavLink } from 'react-router'

import { useMyProfile } from '@/features/session/useMyProfile'
import { Wordmark } from '@/ui/Logo/Logo'

/**
 * La barra superior que té la junta en un portàtil.
 *
 * Només a partir de `lg` i només dins de /junta. Tot el que veu un soci manté
 * la seva columna de 430 píxels a cada amplada: el prototip és explícit que
 * l'app del soci no canvia en una pantalla gran, només es centra. El que sí
 * canvia és la feina: escriure la descripció d'un esdeveniment, repassar una
 * llista de pagaments de quaranta persones, decidir qui entra. Això es fa
 * assegut.
 *
 * L'escàner i el fitxatge manual hi són absents a posta. Es fan a una porta,
 * amb una mà, i un enllaç a ells des d'un portàtil només seria un toc erroni.
 */

const LINK =
  'flex min-h-[44px] items-center px-[13px] py-4 text-md font-semibold no-underline ' +
  'text-fg-secondary hover:text-fg'
const ACTIVE = 'bg-surface-4 font-bold text-fg'

export function JuntaNav() {
  const { t } = useTranslation()
  const { data: profile } = useMyProfile()

  return (
    <nav
      aria-label={t('junta.title')}
      className="sticky top-0 z-30 hidden min-h-[62px] items-center gap-[34px] border-b border-surface-5 bg-surface-1 px-14 pt-[var(--ds-safe-top-min)] lg:flex"
    >
      <NavLink
        to="/"
        className="flex min-h-[44px] flex-none items-center no-underline"
        aria-label={t('nav.home')}
      >
        <Wordmark size={48} fallbackSize={19} />
      </NavLink>

      <ul className="flex items-center gap-1">
        {/* /junta és ara la rebedor, i tota la resta d'aquesta barra s'hi arriba des
            d'allà, així que té el nom del que és, i les files de configuració hi
            viuen en lloc de ser una cinquena entrada. */}
        <Item to="/junta" end label={t('junta.title')} />
        <Item to="/junta/invitacions" label={t('junta.invites.title')} />
        <Item to="/junta/pagaments" label={t('junta.payments.title')} />
        <Item to="/junta/socis" label={t('junta.members.title')} />
        <Item to="/junta/tauler" label={t('junta.dashboard.title')} />
        <Item to="/ranquing" label={t('nav.ranking')} />
      </ul>

      <span className="flex-1" />

      <NavLink
        to="/perfil"
        className="flex min-h-[44px] items-center gap-4 text-sm font-semibold text-fg-secondary no-underline"
      >
        {profile?.nombre ?? ''}
      </NavLink>
    </nav>
  )
}

function Item({
  to,
  label,
  end = false,
}: {
  readonly to: string
  readonly label: string
  readonly end?: boolean
}) {
  return (
    <li>
      <NavLink to={to} end={end} className={({ isActive }) => `${LINK} ${isActive ? ACTIVE : ''}`}>
        {label}
      </NavLink>
    </li>
  )
}
