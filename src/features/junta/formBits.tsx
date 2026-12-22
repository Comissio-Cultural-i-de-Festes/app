import {
  Children,
  cloneElement,
  isValidElement,
  type ReactElement,
  type ReactNode,
  useId,
} from 'react'

/**
 * El camp sense amplada, per al que en vol una de fixa. Afegir `w-[96px]` a
 * `INPUT` no fa res: `.w-full` va després de les amplades arbitràries al full
 * d'estils i guanya sigui quin sigui l'ordre del `className`.
 */
export const INPUT_BOX =
  'mt-4 min-h-[50px] border-[1.5px] border-[var(--ds-border-input)] bg-surface-1 px-[14px] py-[13px] ' +
  'text-lg font-semibold text-fg outline-none caret-[var(--ds-brand-strong)] ' +
  'focus:border-brand-strong ' +
  'placeholder:font-medium placeholder:text-fg-faint'

export const INPUT = `${INPUT_BOX} w-full`

const CONTROLS = new Set(['input', 'textarea', 'select'])

/**
 * Un control de formulari que encara no té nom propi. Un `placeholder` no
 * compta: no és un nom accessible i desapareix en escriure.
 */
function isUnnamedControl(node: ReactNode): node is ReactElement<Record<string, unknown>> {
  if (!isValidElement<Record<string, unknown>>(node)) return false
  if (typeof node.type !== 'string' || !CONTROLS.has(node.type)) return false
  // Un `id` no compta: sense un `<label htmlFor>` que hi apunti no dóna cap
  // nom, i els camps d'aquí no en duen.
  return node.props['aria-label'] === undefined && node.props['aria-labelledby'] === undefined
}

export function Field({
  label,
  hint,
  hintId,
  children,
}: {
  readonly label: string
  readonly hint?: string
  /**
   * Perquè el camp pugui apuntar a la pista amb `aria-describedby`; si no, el lector de
   * pantalla no la diu.
   */
  readonly hintId?: string
  readonly children: ReactNode
}) {
  // `Field` posa el nom al control fill directe que no en tingui. Un control
  // embolcallat ha de portar el seu. No és `<label htmlFor>` perquè l'id aniria al
  // `div`.
  const id = useId()
  const named = Children.map(children, (child) =>
    isUnnamedControl(child) ? cloneElement(child, { 'aria-labelledby': id }) : child,
  )
  return (
    <div className="pb-9">
      <span id={id} className="block eyebrow text-fg">
        {label}
      </span>
      <div role="group" aria-labelledby={id} className="mt-3">
        {named}
      </div>
      {hint === undefined ? null : (
        <p
          id={hintId}
          className="mt-4 text-sm-lo text-[var(--ds-text-muted-lo)] [text-wrap:pretty]"
        >
          {hint}
        </p>
      )}
    </div>
  )
}
