/**
 * L'avís en caixa. El que passa ho diu el text; una línia que només confirma va
 * amb `DoneLine`.
 */

export function Notice({
  size = 'default',
  as: As = 'p',
  live = false,
  className = '',
  children,
}: {
  /** `tight` per als avisos que ja viuen dins d'un bloc amb coixí propi. */
  readonly size?: 'default' | 'tight'
  /**
   * El paràgraf porta tipografia pròpia i la caixa la deixa als fills. `span` per no
   * posar un `div` dins d'un `span`.
   */
  readonly as?: 'p' | 'div' | 'span'
  /**
   * `role="status"` només per al que apareix mentre es mira, no per al que ja hi era.
   */
  readonly live?: boolean
  /** Només per al marge i la posició. */
  readonly className?: string
  readonly children: React.ReactNode
}) {
  const paragraph = As === 'p'

  return (
    <As
      {...(live ? { role: 'status' as const } : {})}
      className={
        'bg-surface-3 ' +
        (size === 'tight' ? 'px-7 py-6 ' : 'px-[18px] py-[15px] ') +
        (paragraph ? 'text-md text-fg [text-wrap:pretty] ' : '') +
        (As === 'span' ? 'block ' : '') +
        className
      }
    >
      {children}
    </As>
  )
}
