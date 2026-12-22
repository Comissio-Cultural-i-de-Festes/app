import { Places } from 'app-comi'

/**
 * El número és la raó per la qual algú obre una pantalla d'esdeveniment dues
 * vegades en una nit, així que té la tipografia de display a la seva mida més
 * gran i els seus propis estats.
 *
 * Totes les cel·les són d'amplada de mòbil perquè el bloc té padding i pertany a
 * una pantalla completa, no a una targeta.
 */
function Screen({ children }: { readonly children: React.ReactNode }) {
  return <div className="w-[390px]">{children}</div>
}

/** Encara hi ha places: l'estat normal. */
export function Free() {
  return (
    <Screen>
      <Places total={30} puntos={12} left={8} going={22} isPast={false} waiting={0} />
    </Screen>
  )
}

/**
 * L'última plaça no és la vintena. Té ambre i una línia que diu que no durarà;
 * el prototip li dona un estat propi a propòsit.
 */
export function TheLastOne() {
  return (
    <Screen>
      <Places total={30} puntos={12} left={1} going={29} isPast={false} waiting={0} />
    </Screen>
  )
}

/** Ple, sense ningú en espera encara. */
export function FullNoQueue() {
  return (
    <Screen>
      <Places total={30} puntos={12} left={0} going={30} isPast={false} waiting={0} />
    </Screen>
  )
}

/** Ple, amb cua: la gent es fa enrere, i el text ho diu. */
export function FullWithAQueue() {
  return (
    <Screen>
      <Places total={30} puntos={12} left={0} going={30} isPast={false} waiting={4} />
    </Screen>
  )
}

/** Després, deixa de comptar places i compta qui va venir, i els punts. */
export function AfterTheEvent() {
  return (
    <Screen>
      <Places total={30} puntos={12} left={null} going={27} isPast waiting={0} />
    </Screen>
  )
}
