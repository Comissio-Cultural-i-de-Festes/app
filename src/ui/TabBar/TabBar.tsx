import { Fragment, type ReactNode, type Ref } from 'react'

import { QrIcon } from './icons'

/**
 * La barra de pestanyes inferior.
 *
 * Una PWA no té cap element de navegació nadiu, així que això és l'única
 * navegació persistent de l'app. Cinc espais, amb Les meves QR al mig com a acció
 * de color de la marca i no com a pestanya, perquè és l'única cosa que la gent
 * obre l'app per fer mentre està plantada a una porta.
 *
 * El contingut deixa lloc a la barra amb la classe `.with-tabbar` de base.css, a
 * la qual s'hi acullen les pantalles que en tenen una. El token del desplaçament
 * es deriva dels mateixos valors de marge que s'usen aquí, perquè no es puguin
 * desviar l'un de l'altre —i les pantalles sense barra, com la porta i els passos
 * d'instal·lació, no deixen una franja morta a baix.
 *
 * És un `<nav>` d'enllaços, no `role="tablist"`: les pestanyes ARIA impliquen
 * panells de la mateixa pàgina i segresten les tecles de fletxa. Qui crida passa
 * `href` i `current` ell mateix, i `renderLink` si aquests href els ha de gestionar
 * un router en lloc del navegador —la barra en si no sap res d'encaminament, així
 * que es pot renderitzar en un test o en una galeria sense cap router.
 */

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

/**
 * La barra: lletra de cartell, i el QR al mig.
 *
 * SENSE ICONES. Una quadrícula, un globus, unes barres i una silueta són els
 * quatre dibuixos que porten totes les apps, i aquí feien la lletra tan petita que
 * era el dibuix el que s'havia d'entendre. Cinc paraules es llegeixen a la
 * primera. El QR sí que en porta: és l'única cosa de la barra que no és un lloc
 * sinó una eina, i un codi dibuixat es reconeix amb la cua darrere i sense mirar.
 *
 * LA MARCA ES MOU D'UNA PESTANYA A L'ALTRA, i es pot canviar d'idea a mig camí: és
 * una transició, que surt d'on és ara. El QR no la porta, que tot ell ja és la
 * marca.
 */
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
