import { QrIcon } from 'app-comi'

/**
 * La ranura central és una acció, no una pestanya, així que aquesta icona és
 * l'única que normalment va sobre la marca i no al costat.
 */
export function OnTheBrandSquare() {
  return (
    <span className="grid size-[44px] place-items-center rounded-card bg-brand text-on-brand shadow-brand">
      <QrIcon />
    </span>
  )
}

/** Sola, guiada pel color del pare com qualsevol altra icona. */
export function States() {
  return (
    <div className="flex items-center gap-9">
      <span className="text-fg-dim">
        <QrIcon />
      </span>
      <span className="text-brand-icon">
        <QrIcon />
      </span>
      <QrIcon className="h-[34px] w-[34px] text-fg" />
    </div>
  )
}

/** A la seva ranura: el quadrat, i l'etiqueta a sota. */
export function InATabSlot() {
  return (
    <div className="flex w-[78px] flex-col items-center gap-2">
      <span className="grid size-[44px] place-items-center rounded-card bg-brand text-on-brand shadow-brand">
        <QrIcon />
      </span>
      <span className="text-3xs leading-none font-medium text-fg-muted-lo">El meu QR</span>
    </div>
  )
}
