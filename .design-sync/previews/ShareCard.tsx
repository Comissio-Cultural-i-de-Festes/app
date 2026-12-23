import { ShareCard } from 'app-comi'

/** No es dibuixa res fins que es prem: a la previsualització només es veu el botó. */
const card = () =>
  Promise.resolve({
    kind: 'checkin',
    photo: null,
    when: 'Divendres 12 de setembre · 23:41',
    headline: 'Ja sóc dins',
    what: 'Benvinguda 25/26 · Nau 3',
    count: '28 de 30 ja hi som',
  } as never)

/** Sòlid: l'acció principal a les pantalles de fitxada i de resum. */
export function Solid() {
  return (
    <div className="w-[358px]">
      <ShareCard card={card} name={['comi', 'benvinguda', 'fitxatge']} text="Ja sóc dins" />
    </div>
  )
}

/**
 * Discret: el mateix control on la pantalla ja té un botó més cridaner, p. ex.
 * sota el díptic.
 */
export function Quiet() {
  return (
    <div className="w-[358px]">
      <ShareCard card={card} name={['comi', 'la-meva-nit']} text="La meva nit" variant="quiet" />
    </div>
  )
}

/** Els dos, perquè els dos pesos es puguin comparar a l'amplada en què s'usen. */
export function BothVariants() {
  return (
    <div className="flex w-[358px] flex-col gap-9">
      <ShareCard card={card} name={['comi', 'fitxatge']} text="Ja sóc dins" />
      <ShareCard card={card} name={['comi', 'ranquing']} text="Rànquing" variant="quiet" />
    </div>
  )
}
