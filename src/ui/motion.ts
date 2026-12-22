/**
 * Movement that has to be started from script.
 *
 * Most of the app's motion is CSS: an element is born with a class and its
 * keyframes play once. Three things cannot work that way. A screen change keeps
 * the same container and only swaps what is inside it, so nothing is born; a
 * sheet closing has to play its exit before React removes it; and anything a
 * finger can turn around halfway has to start from wherever it is now, which a
 * keyframe written in advance does not know. All three use the Web Animations
 * API, reading their timing from the same `--ds-*` tokens the CSS uses so there
 * is one place to tune them.
 *
 * NO LIBRARY, AND NOT VIEW TRANSITIONS EITHER. A view transition that is
 * interrupted jumps to its end: it can be skipped, not reversed. Opening a
 * poster and pressing back before it has finished opening has to bring it back
 * to the wall from where it was.
 *
 * Reduced motion is checked here and not left to the stylesheet. The
 * stylesheet's override shortens CSS animations to nothing, but it cannot reach
 * an animation started from script, which would otherwise play in full for
 * someone who asked their phone to stop doing exactly that.
 *
 * Where `Element.animate` does not exist (jsdom, very old WebViews) every helper
 * behaves as if motion were off: the screen just appears and the sheet just
 * closes.
 */

export function motionAllowed(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false
  return window.matchMedia('(prefers-reduced-motion: no-preference)').matches
}

/** A `--ds-*` token as a number of milliseconds, or `fallback` if unreadable. */
export function tokenMs(name: string, fallback: number): number {
  const raw = getComputedStyle(document.documentElement).getPropertyValue(name).trim()
  const value = Number.parseFloat(raw)
  if (Number.isNaN(value)) return fallback
  return raw.endsWith('ms') ? value : raw.endsWith('s') ? value * 1000 : fallback
}

export function token(name: string, fallback: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback
}

/** The four lengths of `tokens.css`, with the value to use if it cannot be read. */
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
  /** On its way out: the same length, shortened by `--ds-dur-out`. */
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
 * Moves something, or does nothing and says so with `null`.
 *
 * `fill: 'both'` and then let go: during the movement the element is where the
 * frames say, and when it ends the last frame has to be what the page already
 * looks like. A movement that ends somewhere else is on its way out, and whoever
 * asked for it removes the element.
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

/** What `move` started, finished or abandoned. Runs at once when there was nothing. */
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

/** Where it is right now, to start the next movement from there and not from rest. */
export function placeOf(node: Element): string {
  return getComputedStyle(node).transform
}

/**
 * The new screen rises into place. Opacity starts above zero so the first
 * frame is never blank: on a slow phone a screen that fades in from nothing
 * reads as a screen that has not loaded.
 */
export function enterScreen(node: Element | null): void {
  move(node, [
    { opacity: 0.35, transform: `translateY(${token('--ds-screen-rise', '10px')})` },
    { opacity: 1, transform: 'none' },
  ])
}

/**
 * Slide the panel back down and fade the veil, then call `done`. With no
 * motion `done` runs synchronously, so a closed sheet is gone on the same tick.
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
