import { ShareCard } from 'app-comi'

/**
 * El botó no dibuixa res fins que es prem (un llenç de 1080×1920 i una càrrega de
 * tipografia no és quelcom per fer per si de cas), així que el thunk `card` de
 * sota mai no es crida en una previsualització. El que mostren les targetes és
 * l'estat de repòs del botó, que és tot el component fins que algú el toca.
 *
 * L'etiqueta diu la veritat sobre quina de les dues coses pot fer el telèfon: en
 * un que no pot compartir fitxers diu «desa-ho al rul·lo de fotos» des del
 * principi, en lloc de prometre un full de compartir i produir una descàrrega.
 * El chromium sense interfície és un d'aquests, així que aquesta és l'etiqueta
 * que capturen aquestes targetes.
 */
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
