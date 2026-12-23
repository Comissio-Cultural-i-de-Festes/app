import type { AnchorHTMLAttributes, ButtonHTMLAttributes, Ref } from 'react'
import { Link } from 'react-router'

/** Dues regles: els botons són quadrats i creixen amb el text (només `min-height`). */

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'destructive'
export type ButtonSize = 'md' | 'sm' | 'hero'

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  readonly variant?: ButtonVariant
  readonly size?: ButtonSize
  readonly ref?: Ref<HTMLButtonElement>
}

const BASE =
  'inline-flex items-center justify-center rounded-cta border-0 no-underline ' +
  'leading-[var(--ds-btn-leading)] text-center ' +
  '[text-wrap:balance] whitespace-normal [overflow-wrap:break-word] hyphens-auto ' +
  'cursor-pointer [touch-action:manipulation] [-webkit-tap-highlight-color:transparent] ' +
  'transition-[background-color,transform] duration-[var(--ds-dur-micro)] ease-[var(--ds-ease)] ' +
  'motion-safe:active:scale-[0.96] disabled:cursor-default motion-safe:disabled:active:scale-100'

const BOX = 'w-full px-[var(--ds-btn-pad-x)] py-[var(--ds-btn-pad-y)] '

const SIZES: Record<ButtonSize, string> = {
  md: BOX + 'min-h-[var(--ds-btn-min-h)] font-body text-xl font-bold',
  // Dins d'una fila, al costat del que acciona.
  sm: 'w-auto min-h-[44px] px-6 py-3 font-body text-md font-bold',
  // La decisió única de la pantalla. En Barlow majúscula, que és més estreta que
  // Inter i no parteix el text en dues ratlles.
  hero: BOX + 'min-h-[60px] font-display text-d-sm uppercase',
}

// Apagat: només el contorn gris, sigui quin sigui el botó.
const OFF =
  'disabled:bg-transparent disabled:text-fg-muted ' +
  'disabled:shadow-[inset_0_0_0_2px_var(--ds-surface-8)]'
const OUTLINE = 'bg-transparent text-fg shadow-[inset_0_0_0_2px_currentColor] ' + OFF

const VARIANTS: Record<ButtonVariant, string> = {
  primary: 'bg-brand-cta text-on-brand [&:not(:disabled)]:hover:bg-[var(--ds-brand-hover)] ' + OFF,
  secondary: OUTLINE,
  ghost: 'bg-transparent text-fg-muted',
  // El mateix contorn que el secundari: la confirmació ja explica què es perd.
  destructive: OUTLINE,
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
  readonly state?: unknown
  readonly variant?: ButtonVariant
  readonly size?: ButtonSize
}) {
  const { to, state, ...props } = rest
  const classes = [BASE, SIZES[size], VARIANTS[variant], className].filter(Boolean).join(' ')
  return to === undefined ? (
    <a {...props} className={classes} />
  ) : (
    <Link {...props} to={to} state={state} className={classes} />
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
