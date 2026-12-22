import type { AnchorHTMLAttributes, ButtonHTMLAttributes, Ref } from 'react'
import { Link } from 'react-router'

/**
 * The primary action.
 *
 * Two rules from the brief are encoded here rather than left to discipline:
 *
 * 1. CTAs are SQUARE. `--ds-radius-cta` is 0. The si/potser/no buttons and the
 *    point-reason buttons have no radius in the prototype and that is the
 *    look, not an oversight.
 *
 * 2. CTAs GROW, they never clip. Catalan runs 15-20% longer than English and
 *    Spanish can run longer still, so there is no `height`, no `nowrap` and no
 *    ellipsis anywhere below — only `min-height`. "Confirma l'assistència" has
 *    to wrap to two lines and make the button taller.
 */

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'destructive'
export type ButtonSize = 'md' | 'lg' | 'hero'

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  readonly variant?: ButtonVariant
  readonly size?: ButtonSize
  readonly ref?: Ref<HTMLButtonElement>
}

const BASE =
  'inline-flex w-full items-center justify-center rounded-cta border-0 ' +
  'px-[var(--ds-btn-pad-x)] py-[var(--ds-btn-pad-y)] ' +
  'leading-[var(--ds-btn-leading)] text-center ' +
  '[text-wrap:balance] whitespace-normal [overflow-wrap:break-word] hyphens-auto ' +
  'cursor-pointer [touch-action:manipulation] [-webkit-tap-highlight-color:transparent] ' +
  'transition-[background-color,transform] duration-[var(--ds-dur-micro)] ease-[var(--ds-ease)] ' +
  'motion-safe:active:scale-[0.96] disabled:cursor-default disabled:opacity-45 motion-safe:disabled:active:scale-100'

const SIZES: Record<ButtonSize, string> = {
  md: 'min-h-[var(--ds-btn-min-h)] font-body text-xl font-bold',
  lg: 'min-h-[var(--ds-btn-min-h-lg)] font-body text-xl font-bold',
  // The one-decision-on-the-screen button: ENTRA on the invitation screen is
  // the display face, shouted. Still min-height and still balanced, so a
  // longer word in Spanish grows the button instead of clipping.
  hero: 'min-h-[60px] font-display text-d-sm uppercase',
}

const VARIANTS: Record<ButtonVariant, string> = {
  primary: 'bg-brand-cta text-on-brand hover:bg-[var(--ds-brand-hover)]',
  secondary: 'bg-surface-2 text-fg shadow-[inset_0_0_0_1px_var(--ds-border-strong)]',
  ghost: 'bg-transparent text-fg-muted',
  // Amber, not red. Red is the association, not danger.
  //
  // El contorn hi ha arribat tard. `destructive` no l'havia fet servir ningú:
  // les cinc confirmacions del repositori s'havien escrit a mà i les cinc
  // s'havien dibuixat el mateix contorn ambre, perquè sense ell el botó que fa
  // la cosa i el de fugir són dos textos de color l'un al costat de l'altre i
  // no es distingeix quin és quin. `inset ring` i no `border`, com el
  // secundari: una vora de debò se sumaria a `min-height` i aquest botó ha de
  // fer la mateixa alçada que el seu company.
  destructive: 'bg-transparent text-warning shadow-[inset_0_0_0_1.5px_var(--ds-warning)]',
}

export function Button({ variant = 'primary', size = 'md', className, ...rest }: ButtonProps) {
  return (
    <button
      type="button"
      {...rest}
      className={[BASE, SIZES[size], VARIANTS[variant], className].filter(Boolean).join(' ')}
    />
  )
}

/**
 * El mateix botó quan la feina és anar a un enllaç, que no es pot fer amb un
 * `<button>`: un `intent://` o un `mailto:` són un `href` i prou.
 */
export function ButtonLink({
  variant = 'primary',
  size = 'md',
  className,
  ...rest
}: AnchorHTMLAttributes<HTMLAnchorElement> & {
  readonly to?: string
  readonly variant?: ButtonVariant
  readonly size?: ButtonSize
}) {
  const { to, ...props } = rest
  const classes = [BASE, SIZES[size], VARIANTS[variant], className].filter(Boolean).join(' ')
  return to === undefined ? (
    <a {...props} className={classes} />
  ) : (
    <Link {...props} to={to} className={classes} />
  )
}

/**
 * A row of CTAs, e.g. si / potser / no.
 *
 * Grid with `items-stretch` so all of them match the tallest. Without it a
 * two-line "potser" leaves the row ragged, which is how "grow, don't clip"
 * usually falls apart in practice.
 */
export function ButtonGroup({ children }: { readonly children: React.ReactNode }) {
  return <div className="grid grid-flow-col auto-cols-fr items-stretch gap-[6px]">{children}</div>
}
