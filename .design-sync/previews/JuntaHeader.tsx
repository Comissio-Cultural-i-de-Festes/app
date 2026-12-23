import { JuntaHeader } from 'app-comi'

/**
 * Les pantalles de la junta no tenen barra de pestanyes (hi entres i en surts),
 * així que cadascuna dibuixa la seva manera de sortir. Cada cel·la és d'amplada de
 * mòbil perquè la capçalera té padding i ocupa tota la pantalla.
 */

/**
 * Enllaç de tornada i títol: la forma de gairebé totes les pantalles de la junta.
 */
export function WithATitle() {
  return (
    <div className="w-[390px]">
      <JuntaHeader to="/junta" label="Junta" title="Portes" />
    </div>
  )
}

/**
 * Només la sortida, per a una pantalla el títol de la qual el dibuixa el seu
 * propi contingut.
 */
export function LinkOnly() {
  return (
    <div className="w-[390px]">
      <JuntaHeader to="/junta" label="Junta" />
    </div>
  )
}

/**
 * `aside` ocupa la dreta de la fila d'enllaços: normalment l'única acció de la
 * pantalla.
 */
export function WithAnAction() {
  return (
    <div className="w-[390px]">
      <JuntaHeader
        to="/junta"
        label="Junta"
        title="Esdeveniments"
        aside={
          <span className="min-h-[44px] px-4 py-4 text-md font-bold text-brand-accent">Nou</span>
        }
      />
    </div>
  )
}

/** Un títol llarg fa salt de línia i la capçalera creix; res no es retalla. */
export function ALongTitle() {
  return (
    <div className="w-[390px]">
      <JuntaHeader to="/junta" label="Junta" title="Graus i períodes de rànquing" />
    </div>
  )
}
