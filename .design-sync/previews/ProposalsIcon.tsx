import { ProposalsIcon } from 'app-comi'

/** La pestanya d'idees. El color i la mida els posen les classes del pare. */
export function States() {
  return (
    <div className="flex items-center gap-9">
      <span className="text-fg-dim">
        <ProposalsIcon />
      </span>
      <span className="text-brand-icon">
        <ProposalsIcon />
      </span>
      <ProposalsIcon className="h-[34px] w-[34px] text-fg" />
    </div>
  )
}

/**
 * Atenuada al 45%, que és com la barra dibuixa una pestanya la pantalla de la qual
 * encara no s'ha publicat: la ranura es queda, i el motiu és a l'etiqueta i no
 * només al color.
 */
export function NotShippedYet() {
  return (
    <div className="flex w-[78px] flex-col items-center gap-2 opacity-45">
      <ProposalsIcon className="h-[21px] w-[21px] text-fg-dim" />
      <span className="text-3xs leading-none font-medium text-fg-muted-lo">Idees</span>
    </div>
  )
}
