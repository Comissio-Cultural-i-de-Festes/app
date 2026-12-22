import type { ReactNode } from 'react'

/**
 * Una nota enganxada amb celo: el que la paret diu quan no hi ha res penjat.
 *
 * PER ALS BUITS I PER ALS ERRORS, que fins ara eren una línia de text sobre el
 * fons, cada pantalla a la seva manera. Una pantalla buida no és una pantalla
 * trencada, i ha de semblar que algú hi ha pensat: diu què passa, què s'hi pot
 * fer, i ho diu amb la mateixa veu a tot arreu.
 *
 * El títol d'un error va en tinta i no en vermell. El vermell és l'associació i no
 * pot voler dir «malament»; el que el fa un error és el que diu i el botó.
 */
export function Nota({
  titol,
  as: As = 'p',
  children,
  accio,
  alerta = false,
  className = '',
}: {
  readonly titol: string
  readonly as?: 'p' | 'h1' | 'h2'
  readonly children?: ReactNode
  readonly accio?: ReactNode
  /** Ha fallat mentre algú mirava: s'anuncia. */
  readonly alerta?: boolean
  readonly className?: string
}) {
  return (
    <div {...(alerta ? { role: 'alert' as const } : {})} className={`nota-celo ${className}`}>
      <As className="display text-d-sm [overflow-wrap:anywhere] [text-wrap:balance]">{titol}</As>
      {children === undefined ? null : (
        <div className="mt-4 text-base leading-[1.45] text-fg-secondary [text-wrap:pretty]">
          {children}
        </div>
      )}
      {accio === undefined ? null : <div className="mt-7">{accio}</div>}
    </div>
  )
}
