import { Fragment, type ReactNode, type Ref } from 'react'

import { QrIcon } from './icons'

/** Els enllaços i no `role="tablist"`. L'espai el reserva `.with-tabbar`. */

export type TabId = 'home' | 'ranking' | 'qr' | 'proposals' | 'profile'

export interface TabLinkProps {
  readonly href: string
  readonly className: string
  /**
   * El nom de la pestanya, dit en veu alta en lloc de deixar-lo al text visible.
   * Totes les icones aquí són `aria-hidden`, així que una pestanya l'etiqueta de la
   * qual no es renderitza —cinc d'elles a aquesta amplada és molt a prop— seria un
   * enllaç sense nom.
   */
  readonly 'aria-label': string
  readonly 'aria-current': 'page' | undefined
  readonly children: ReactNode
}

export interface TabBarProps {
  readonly ref?: Ref<HTMLElement>
  /** Quina pestanya és la pàgina actual. */
  readonly current: TabId
  /** `href` per pestanya. Una pestanya sense href es mostra desactivada. */
  readonly hrefs: Partial<Record<TabId, string>>
  /** Etiquetes localitzades, per clau de pestanya. Mai no posis text codificat aquí. */
  readonly labels: Record<TabId, string>
  /** Nom localitzat del punt de referència, per exemple «Navegació principal». */
  readonly navLabel: string
  /** Sufix localitzat que s'anuncia en una pestanya que encara no s'ha publicat. */
  readonly comingSoonLabel: string
  /**
   * Com renderitzar un enllaç. Per defecte és un `<a>` simple, que recarrega la
   * pàgina —bé aïllat, però incorrecte dins de l'app, on la carcassa passa un
   * enllaç de router en lloc d'això.
   */
  readonly renderLink?: (props: TabLinkProps) => ReactNode
}

const defaultLink = ({ href, className, children, ...rest }: TabLinkProps): ReactNode => (
  <a href={href} className={className} aria-current={rest['aria-current']}>
    {children}
  </a>
)

// Les idees en segon lloc, i el quadrat del QR al mig. Les idees són la raó per
// obrir l'app els dies que no hi ha res, així que es troben on cau el polze.
const ORDER: readonly TabId[] = ['home', 'proposals', 'qr', 'ranking', 'profile']

const ITEM =
  'flex min-w-0 min-h-[var(--ds-tabbar-item-h)] items-center justify-center bg-transparent p-0 ' +
  '[touch-action:manipulation] [-webkit-tap-highlight-color:transparent]'

/** Paraules i no icones; només el QR porta dibuix. */
export function TabBar({
  ref,
  current,
  hrefs,
  labels,
  navLabel,
  comingSoonLabel,
  renderLink = defaultLink,
}: TabBarProps) {
  const at = ORDER.indexOf(current)

  return (
    <nav
      ref={ref}
      data-barra
      aria-label={navLabel}
      className={
        'fixed bottom-0 left-1/2 z-40 w-full max-w-[var(--ds-shell-max-w)] -translate-x-1/2 ' +
        'border-t-[3px] border-fg bg-[var(--ds-bg-bar-solid)] pb-[var(--ds-safe-bottom)]'
      }
    >
      <div className="relative grid grid-cols-[1fr_1fr_64px_1fr_1fr] items-center">
        <span
          aria-hidden="true"
          className={
            'absolute -top-[3px] left-0 h-[8px] w-[calc((100%-64px)/4)] bg-brand-cta ' +
            'transition-transform duration-[var(--ds-dur-func)] ease-[var(--ds-ease-enter)] ' +
            (current === 'qr' ? 'opacity-0' : '')
          }
          style={{
            transform: `translateX(calc(${String(at > 2 ? at - 1 : at)} * 100% + ${at > 2 ? '64px' : '0px'}))`,
          }}
        />
        {ORDER.map((id) => {
          const href = hrefs[id]
          const isCurrent = current === id

          const inner =
            id === 'qr' ? (
              <span
                className={
                  'grid h-[64px] w-full place-items-center ' +
                  (isCurrent ? 'bg-brand-cta text-on-brand' : 'bg-fg text-inverse')
                }
              >
                <QrIcon className="size-[34px]" />
              </span>
            ) : (
              <span
                className={
                  'display max-w-full truncate px-1 text-[clamp(16px,4.9vw,20px)] ' +
                  (isCurrent ? 'text-brand-icon' : 'text-fg')
                }
              >
                {labels[id]}
              </span>
            )

          // Una pestanya la pantalla de la qual encara no s'ha publicat. `disabled` i no
          // només `opacity`: un enllaç atenuat encara és enfocable i encara no porta
          // enlloc, i `pointer-events: none` l'amagaria d'un lector de pantalla en
          // lloc d'explicar-ho.
          if (href === undefined) {
            return (
              <button
                key={id}
                type="button"
                disabled
                aria-label={`${labels[id]}, ${comingSoonLabel}`}
                className={`${ITEM} cursor-default border-0 opacity-45`}
              >
                {inner}
              </button>
            )
          }

          return (
            <Fragment key={id}>
              {renderLink({
                href,
                className: `${ITEM} no-underline`,
                // El QR no té cap paraula visible, així que el seu nom s'ha de dir aquí; les
                // altres també ho diuen, així que les cinc s'anuncien igual.
                'aria-label': labels[id],
                'aria-current': isCurrent ? 'page' : undefined,
                children: inner,
              })}
            </Fragment>
          )
        })}
      </div>
    </nav>
  )
}
