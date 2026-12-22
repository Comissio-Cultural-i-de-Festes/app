import { Button } from 'app-comi'

/**
 * El per defecte: una decisió, amplada completa, vermell de marca i cantonades
 * quadrades.
 */
export function Primary() {
  return <Button>Confirma l&apos;assistència</Button>
}

/** Les quatre variants, en l'ordre en què van escalant. */
export function Variants() {
  return (
    <div className="flex flex-col gap-4">
      <Button variant="primary">Confirma l&apos;assistència</Button>
      <Button variant="secondary">Canvia la resposta</Button>
      <Button variant="ghost">Ara no</Button>
      <Button variant="destructive">Retiro el cotxe</Button>
    </div>
  )
}

/** md i lg són la tipografia del cos; hero és la de display, cridada. */
export function Sizes() {
  return (
    <div className="flex flex-col gap-4">
      <Button size="md">Puja a un cotxe</Button>
      <Button size="lg">Ofereix el meu cotxe</Button>
      <Button size="hero">Entra</Button>
    </div>
  )
}

/**
 * La norma que el component existeix per fer complir: els CTA creixen, mai no es
 * retallen. El català és un 15–20% més llarg que l'anglès, així que l'etiqueta fa
 * salt de línia i el botó es fa més alt. No hi ha alçada fixa, ni nowrap, ni
 * punts suspensius en cap lloc.
 */
export function LongLabelWraps() {
  return (
    <div className="w-[240px]">
      <Button>Condueixo jo i ofereixo places</Button>
    </div>
  )
}

/** Desactivat baixa al 45% i atura l'animació de pressió. */
export function Disabled() {
  return (
    <div className="flex flex-col gap-4">
      <Button disabled>Confirma l&apos;assistència</Button>
      <Button variant="secondary" disabled>
        Canvia la resposta
      </Button>
    </div>
  )
}
