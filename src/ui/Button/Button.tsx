import type { AnchorHTMLAttributes, ButtonHTMLAttributes, Ref } from 'react'
import { Link } from 'react-router'

/**
 * L'acció principal.
 *
 * Dues regles del briefing estan codificades aquí en lloc de confiar en la
 * disciplina:
 *
 * 1. Els CTA són QUADRATS. `--ds-radius-cta` és 0. Els botons sí/potser/no i els
 *    de motiu del punt no tenen cap arrodoniment al prototip, i això és l'aspecte,
 *    no un descuit.
 *
 * 2. Els CTA CRESSEN, mai no es retallen. El català és un 15-20% més llarg que
 *    l'anglès, i el castellà pot ser encara més llarg, així que no hi ha cap
 *    `height`, cap `nowrap` ni cap punts suspensius en tot el que hi ha a sota
 *    —només `min-height`. «Confirma l'assistència» ha de fer salt de línia en
 *    dues línies i fer el botó més alt.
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
  'motion-safe:active:scale-[0.96] disabled:cursor-default motion-safe:disabled:active:scale-100'

const SIZES: Record<ButtonSize, string> = {
  md: 'min-h-[var(--ds-btn-min-h)] font-body text-xl font-bold',
  lg: 'min-h-[var(--ds-btn-min-h-lg)] font-body text-xl font-bold',
  // El botó de la decisió única de la pantalla: ENTRA, a la pantalla d'invitació,
  // és la cara de visualització, cridada. Encara min-height i equilibrat, així
  // que una paraula més llarga en castellà fa créixer el botó en lloc de
  // retallar-lo.
  hero: 'min-h-[60px] font-display text-d-sm uppercase',
}

const VARIANTS: Record<ButtonVariant, string> = {
  primary: 'bg-brand-cta text-on-brand hover:bg-[var(--ds-brand-hover)]',
  secondary: 'bg-transparent text-fg shadow-[inset_0_0_0_2px_currentColor] disabled:opacity-45',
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
 * Una fila de CTA, per exemple sí / potser / no.
 *
 * Grid amb `items-stretch` perquè tots coincideixin amb el més alt. Sense això,
 * un «potser» de dues línies deixa la fila desigual, i és així com «creix, no
 * retallis» sol fallar a la pràctica.
 */
export function ButtonGroup({ children }: { readonly children: React.ReactNode }) {
  return <div className="grid grid-flow-col auto-cols-fr items-stretch gap-[6px]">{children}</div>
}
