/**
 * Moviment que cal iniciar des de l'script.
 *
 * La major part del moviment de l'app és CSS: un element neix amb una classe i
 * els seus keyframes es reprodueixen una vegada. Hi ha tres coses que no poden
 * funcionar així. Un canvi de pantalla manté el mateix contenidor i només canvia
 * el que hi ha dins, així que no neix res; un full que es tanca ha de fer la
 * seva sortida abans que React l'elimini; i tot el que un dit pot girar a mig
 * camí ha de començar des d'on és ara, cosa que un keyframe escrit per endavant
 * no sap. Les tres usen la Web Animations API i llegeixen la temporització dels
 * mateixos tokens `--ds-*` que el CSS, així hi ha un sol lloc on ajustar-les.
 *
 * SENSE LLIBRERIA, I TAMPOC VIEW TRANSITIONS. Una view transition interrompuda
 * salta al seu final: es pot saltar, però no invertir. Si s'obre un cartell i
 * es prem enrere abans que hagi acabat d'obrir-se, ha de tornar a la paret des
 * d'on era.
 *
 * La reducció de moviment es comprova aquí i no es deixa al full d'estils. La
 * sobreescriptura del full d'estils escurça les animacions CSS a res, però no
 * arriba a una animació iniciada des de script, que sonaria sencera per a algú
 * que ha demanat al seu mòbil que pari exactament això.
 *
 * Quan `Element.animate` no existeix (jsdom, WebViews molt antics), cada helper
 * es comporta com si el moviment estigués desactivat: la pantalla simplement
 * apareix i el full simplement es tanca.
 */

export function motionAllowed(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false
  return window.matchMedia('(prefers-reduced-motion: no-preference)').matches
}

/** Un token `--ds-*` com a nombre de mil·lisegons, o `fallback` si no es pot llegir. */
export function tokenMs(name: string, fallback: number): number {
  const raw = getComputedStyle(document.documentElement).getPropertyValue(name).trim()
  const value = Number.parseFloat(raw)
  if (Number.isNaN(value)) return fallback
  return raw.endsWith('ms') ? value : raw.endsWith('s') ? value * 1000 : fallback
}

export function token(name: string, fallback: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback
}

/** Les quatre durades de `tokens.css`, amb el valor a usar si no es poden llegir. */
const LENGTHS = { micro: 120, func: 200, space: 300, expr: 480 } as const
const EASES = {
  enter: 'ease-out',
  exit: 'ease-in',
  space: 'cubic-bezier(0.32, 0.72, 0, 1)',
  stamp: 'ease-out',
} as const

export interface Movement {
  readonly length?: keyof typeof LENGTHS
  readonly ease?: keyof typeof EASES
  /** De sortida: la mateixa durada, escurçada per `--ds-dur-out`. */
  readonly leaving?: boolean
  readonly delay?: number
}

function timing({ length = 'func', ease, leaving = false, delay = 0 }: Movement) {
  const out = leaving ? Number.parseFloat(token('--ds-dur-out', '0.72')) || 1 : 1
  const curve = ease ?? (leaving ? 'exit' : 'enter')
  return {
    duration: tokenMs(`--ds-dur-${length}`, LENGTHS[length]) * out,
    easing: token(`--ds-ease-${curve}`, EASES[curve]),
    delay,
  }
}

function canAnimate(node: Element | null): node is Element {
  return node !== null && typeof node.animate === 'function' && motionAllowed()
}

/**
 * Mou alguna cosa, o no fa res i ho diu amb `null`.
 *
 * `fill: 'both'` i després deixar-ho anar: durant el moviment l'element és on
 * diuen els fotogrames, i en acabar el darrer fotograma ha de ser el que la
 * pàgina ja mostra. Un moviment que acaba en un altre lloc és de sortida, i qui
 * l'ha demanat elimina l'element.
 */
export function move(
  node: Element | null,
  frames: Keyframe[],
  movement: Movement = {},
): Animation | null {
  if (!canAnimate(node)) return null
  const animation = node.animate(frames, {
    ...timing(movement),
    fill: movement.leaving === true ? 'both' : 'backwards',
  })
  return animation
}

/**
 * El que `move` ha iniciat, acabat o abandonat.
 * Si no hi havia res, es resol a l'instant.
 */
export function after(animation: Animation | null, done: () => void): void {
  if (animation === null) {
    done()
    return
  }
  let called = false
  const once = () => {
    if (called) return
    called = true
    done()
  }
  animation.addEventListener('finish', once)
  animation.addEventListener('cancel', once)
}

/** On és ara mateix, per començar el següent moviment des d'allà i no des del repòs. */
export function placeOf(node: Element): string {
  return getComputedStyle(node).transform
}

/**
 * La pantalla nova puja al seu lloc. L'opacitat comença per sobre de zero perquè
 * el primer fotograma no sigui mai en blanc: en un mòbil lent, una pantalla que
 * apareix des del no-res sembla una pantalla que no s'ha carregat.
 */
export function enterScreen(node: Element | null): void {
  move(node, [
    { opacity: 0.35, transform: `translateY(${token('--ds-screen-rise', '10px')})` },
    { opacity: 1, transform: 'none' },
  ])
}

/**
 * Fa lliscar el panell cap avall i esvaeix el vel, i després crida `done`. Sense
 * moviment, `done` s'executa de manera síncrona, així que un full tancat
 * desapareix en el mateix tic.
 */
export function exitSheet(panel: Element | null, scrim: Element | null, done: () => void): void {
  if (!canAnimate(panel)) {
    done()
    return
  }
  const leaving = { length: 'space', leaving: true } as const
  move(scrim, [{ opacity: 1 }, { opacity: 0 }], leaving)
  after(move(panel, [{ transform: 'none' }, { transform: 'translateY(100%)' }], leaving), done)
}
