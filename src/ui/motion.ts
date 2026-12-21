/**
 * Movement that has to be started from script.
 *
 * Most of the app's motion is CSS: an element is born with a class and its
 * keyframes play once. Two things cannot work that way. A screen change keeps
 * the same container and only swaps what is inside it, so nothing is born; and
 * a sheet closing has to play its exit before React removes it. Both use the
 * Web Animations API, reading their timing from the same `--ds-*` tokens the
 * CSS uses so there is one place to tune them.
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

function canAnimate(node: Element | null): node is Element {
  return node !== null && typeof node.animate === 'function' && motionAllowed()
}

/**
 * The new screen rises into place. Opacity starts above zero so the first
 * frame is never blank: on a slow phone a screen that fades in from nothing
 * reads as a screen that has not loaded.
 */
export function enterScreen(node: Element | null): void {
  if (!canAnimate(node)) return
  node.animate(
    [
      { opacity: 0.35, transform: `translateY(${token('--ds-screen-rise', '10px')})` },
      { opacity: 1, transform: 'none' },
    ],
    {
      duration: tokenMs('--ds-dur-screen', 220),
      easing: token('--ds-ease-enter', 'ease-out'),
    },
  )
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
  const timing = {
    duration: tokenMs('--ds-dur-sheet-out', 180),
    easing: token('--ds-ease-exit', 'ease-in'),
    fill: 'forwards' as const,
  }
  scrim?.animate([{ opacity: 1 }, { opacity: 0 }], timing)
  const slide = panel.animate([{ transform: 'none' }, { transform: 'translateY(100%)' }], timing)
  let called = false
  const finish = () => {
    if (called) return
    called = true
    done()
  }
  slide.addEventListener('finish', finish)
  slide.addEventListener('cancel', finish)
}
