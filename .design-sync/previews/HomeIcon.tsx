import { HomeIcon } from 'app-comi'

/**
 * Quatre quadrats, no una casa: la pestanya d'inici és la graella del que hi ha,
 * i una icona de teulada i porta prometria un habitatge.
 *
 * Totes les icones aquí són `fill: currentColor`, sense mida pròpia més enllà del
 * 21px per defecte, de manera que el color i la mida els posa la classe que hi
 * posa el pare. Aquesta és tota l'API.
 */
export function States() {
  return (
    <div className="flex items-center gap-9">
      <span className="text-fg-dim">
        <HomeIcon />
      </span>
      <span className="text-brand-icon">
        <HomeIcon />
      </span>
      <HomeIcon className="h-[34px] w-[34px] text-fg" />
    </div>
  )
}

/** A la seva ranura: glif sobre una etiqueta, com ho compon la barra de pestanyes. */
export function InATabSlot() {
  return (
    <div className="flex w-[78px] flex-col items-center gap-2">
      <HomeIcon className="h-[21px] w-[21px] text-brand-icon" />
      <span className="text-3xs leading-none font-bold text-brand-label">Inici</span>
    </div>
  )
}
