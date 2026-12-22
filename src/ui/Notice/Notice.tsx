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
   * Un paràgraf, o una caixa amb coses a dins.
   *
   * I la diferència no és només l'etiqueta: **un avís que és un paràgraf porta
   * la seva pròpia tipografia; un que és una caixa la deixa als seus fills**,
   * que ja la porten. Posar-hi `text-md` i un color a la caixa canviaria el que
   * hereten un títol i un cos que ja s'havien decidit.
   *
   * `span` hi és perquè un dels avisos viu dins d'una cadena de `<span>` i un
   * `<div>` allà seria HTML invàlid.
   */
  readonly as?: 'p' | 'div' | 'span'
  /**
   * Si apareix mentre algú mira la pantalla, i per tant s'ha d'anunciar.
   *
   * Per defecte no. `role="status"` de sèrie volia dir que a l'Inici hi
   * podien coincidir quatre regions live i que obrir l'app eren tres anuncis
   * seguits abans de saber quin esdeveniment ve. El que ja hi és en carregar
   * no s'ha d'anunciar: només s'ha de poder llegir en ordre.
   *
   * El criteri és «entra sol o ja hi era», no «és important o no». L'avís d'un
   * fitxatge refusat és el cas que ho aclareix: no és el més greu de la
   * pantalla, però és l'únic que apareix mentre algú mira —el drenatge de la
   * cua li porta el veredicte— i per això sí que en porta.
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
