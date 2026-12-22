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
  /**
   * La vora en ambre quan el que hi ha escrit no val. Ambre i no vermell: el
   * vermell és el color de l'associació i no pot voler dir «malament» enlloc.
   *
   * Va a la CAIXA i no només al text de sota perquè és el que ja fan les
   * pantalles de junta d'aquest mateix lot i el camp del telèfon de l'alta: el
   * refús es veu on és el problema, i la frase de sota diu per què. Amb el
   * color només al text, l'ull que torna al formulari no sap quin camp mirar.
   */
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
 * `outline-none` a l'`<input>`, i què el substitueix. La regla global de
 * `base.css` dibuixa 2px de marca a `:focus-visible`, i aquesta classe l'apaga:
 * el focus d'un camp de text es marca amb la VORA de la caixa (`FieldShell`,
 * amb `focus-within`) en el color de marca, i el cursor també hi és.
 *
 * Vora i no contorn perquè `:focus-visible` casa també quan un camp de text es
 * toca amb el dit —és així per definició, perquè s'hi espera teclat—, i un
 * contorn de 2px amb separació a tot camp de l'app canviaria com es veu al
 * mòbil cada formulari. La vora ja hi és i només canvia de color. `focus-within` i no
 * `:has(:focus-visible)` perquè és el que entenen tots els iOS que es donen
 * suport. La mateixa vora (`focus:border-brand-strong`) la porten `INPUT` de
 * la junta i els camps inlinats: una sola regla per als camps de text.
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
