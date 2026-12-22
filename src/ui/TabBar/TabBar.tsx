import { Fragment, type ReactNode, type Ref } from 'react'

import { QrIcon } from './icons'

/**
 * The bottom tab bar.
 *
 * A PWA gets no native chrome, so this is the app's only persistent
 * navigation. Five slots, with My QR in the centre as a brand-coloured action
 * rather than a tab, because it is the one thing people open the app to do
 * while standing at a door.
 *
 * Content clears the bar with the `.with-tabbar` class from base.css, which
 * screens that have one opt into. The offset token is derived from the same
 * padding values used here, so the two cannot drift — and the screens without
 * a tab bar, like the door and the install steps, do not get a dead band at
 * the bottom.
 *
 * It is a `<nav>` of links, not `role="tablist"`: ARIA tabs imply same-page
 * panels and hijack the arrow keys. Callers pass `href` and `current`
 * themselves, and `renderLink` if those hrefs should be handled by a router
 * rather than by the browser — the bar itself knows nothing about routing, so
 * it can be rendered in a test or a gallery without one.
 */

export type TabId = 'home' | 'ranking' | 'qr' | 'proposals' | 'profile'

export interface TabLinkProps {
  readonly href: string
  readonly className: string
  /**
   * The tab's name, said out loud rather than left to the visible text. Every
   * icon in here is `aria-hidden`, so a tab whose label is not rendered — five
   * of them at this width is close — would otherwise be an unnamed link.
   */
  readonly 'aria-label': string
  readonly 'aria-current': 'page' | undefined
  readonly children: ReactNode
}

export interface TabBarProps {
  readonly ref?: Ref<HTMLElement>
  /** Which tab is the current page. */
  readonly current: TabId
  /** `href` per tab. A tab with no href renders disabled. */
  readonly hrefs: Partial<Record<TabId, string>>
  /** Localised labels, keyed by tab. Never hardcode copy in here. */
  readonly labels: Record<TabId, string>
  /** Localised name for the landmark, e.g. "Navegació principal". */
  readonly navLabel: string
  /** Localised suffix announced on a tab that has not shipped yet. */
  readonly comingSoonLabel: string
  /**
   * How to render a link. Defaults to a plain `<a>`, which reloads the page —
   * fine in isolation, wrong inside the app, where the shell passes a router
   * link instead.
   */
  readonly renderLink?: (props: TabLinkProps) => ReactNode
}

const defaultLink = ({ href, className, children, ...rest }: TabLinkProps): ReactNode => (
  <a href={href} className={className} aria-current={rest['aria-current']}>
    {children}
  </a>
)

// Ideas second, and the QR square in the middle. Ideas is the reason to open
// the app on the days nothing is on, so it sits where a thumb lands.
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

          // A tab whose screen has not shipped yet. `disabled` rather than
          // `opacity` alone: a dimmed link is still focusable and still goes
          // nowhere, and `pointer-events: none` would hide it from a screen
          // reader instead of explaining it.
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
                // The QR has no visible word, so its name has to be said here;
                // the others say it too, so all five are announced the same way.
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
