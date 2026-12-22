import type { InputHTMLAttributes, ReactNode, Ref } from 'react'

/**
 * Un camp: l'etiqueta a sobre i la caixa a sota, com a la resta de formularis.
 * La carcassa va a part de l'entrada perquè el codi d'invitació només es llegeix.
 */

interface FieldShellProps {
  readonly label: string
  readonly children: ReactNode
  /** Costat dret de la fila de l'etiqueta, per exemple una caducitat. */
  readonly aside?: ReactNode
  readonly htmlFor?: string
  /**
   * Discontinu per a un bloc que representa una cosa que no hi és —el panell de
   * «sense invitació» a la porta, que té la forma del bloc d'invitació precisament
   * perquè la cosa que falta es llegeixi com a absent.
   */
  readonly variant?: 'solid' | 'dashed'
  /** Ambre i no vermell, a la caixa i no només al text. */
  readonly invalid?: boolean
}

const LABEL = 'eyebrow mb-2 block text-fg'

export function FieldShell({
  label,
  children,
  aside,
  htmlFor,
  variant = 'solid',
  invalid = false,
}: FieldShellProps) {
  const solid = invalid
    ? 'border-warning'
    : 'border-[var(--ds-border-input)] focus-within:border-brand-strong'
  const edge = variant === 'dashed' ? 'border-dashed border-[var(--ds-border-input)]' : solid

  return (
    <div>
      {htmlFor ? (
        <label className={LABEL} htmlFor={htmlFor}>
          {label}
        </label>
      ) : (
        <div className={LABEL}>{label}</div>
      )}
      <div
        className={`flex min-h-[53px] items-center justify-between gap-3 border ${edge} bg-surface-1 px-[14px] py-3`}
      >
        <div className="min-w-0 flex-1">{children}</div>
        {aside}
      </div>
    </div>
  )
}

interface TextFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'className'> {
  readonly id: string
  readonly label: string
  readonly ref?: Ref<HTMLInputElement>
  /**
   * Un signe dibuixat davant del que s'escriu, com el `+34` del telèfon a
   * l'alta. Decoratiu i `aria-hidden`: no forma part del valor, i el camp
   * d'Instagram el fa servir precisament perquè l'`@` NO es desa.
   */
  readonly prefix?: string
}

/**
 * S'apaga el contorn global: el focus es marca amb la vora de `FieldShell`, perquè
 * `:focus-visible` també salta en tocar.
 */
export function TextField({ id, label, ref, prefix, ...rest }: TextFieldProps) {
  // Es llegeix d'`aria-invalid` i no d'un prop nou: el camp ja l'ha de portar
  // per al lector de pantalla, i dos interruptors per al mateix estat és com
  // s'arriba a una vora en ambre amb un camp que es diu vàlid.
  const invalid = rest['aria-invalid'] === true || rest['aria-invalid'] === 'true'

  const input = (
    <input
      {...rest}
      id={id}
      ref={ref}
      className={
        'min-h-[27px] w-full border-0 bg-transparent p-0 text-lg font-semibold ' +
        'text-fg caret-[var(--ds-brand-strong)] outline-none ' +
        'placeholder:text-[var(--ds-text-faint)] placeholder:font-normal'
      }
    />
  )

  return (
    <FieldShell label={label} htmlFor={id} invalid={invalid}>
      {prefix === undefined ? (
        input
      ) : (
        <div className="flex items-baseline gap-[3px]">
          <span aria-hidden="true" className="flex-none text-lg font-semibold text-fg-faint">
            {prefix}
          </span>
          {input}
        </div>
      )}
    </FieldShell>
  )
}
