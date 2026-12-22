import { useLayoutEffect, useRef } from 'react'
import { NavigationType, useLocation, useNavigationType } from 'react-router'

import { motionAllowed, move } from '@/ui/motion'

import { CartellFitxa } from './CartellFitxa'
import { type Vol, actual, desfaLaParet, posa, useVol } from './vol'

/** Com més s'espera que la fitxa sigui a sota abans de treure la còpia igualment. */
const MAX_ESPERA_MS = 6_000

const camiDe = (id: string) => `/esdeveniment/${id}`

/**
 * El cartell petit de la paret es fa gran fins a ser la fitxa, i torna.
 *
 * COM. En tocar-lo es navega de seguida, com qualsevol enllaç, i per sobre de la
 * pantalla nova hi vola una còpia del cartell des d'on era fins a dalt de tot, que
 * és on la fitxa hi té el seu. Quan arriba, la còpia marxa i el que queda és la
 * fitxa. No s'ha esperat res: a sota la pantalla ja carregava.
 *
 * I ES GIRA A MIG CAMÍ. Tornar enrere abans que arribi no salta al final ni espera
 * que acabi: la còpia surt d'on és en aquell instant cap al seu lloc a la paret.
 * Per això no és una View Transition, que a mitges només es pot saltar.
 *
 * QUAN NO. Amb moviment reduït; si la fitxa estava desplaçada i el seu cartell ja
 * no es veia; i en el gest d'enrere de l'iPhone, que ja porta la seva animació i
 * dues alhora es trepitgen (`hasUAVisualTransition`).
 */

export function CapaDeVol() {
  const vol = useVol()
  const { pathname } = useLocation()
  const tipus = useNavigationType()
  const capa = useRef<HTMLDivElement>(null)
  const abans = useRef(pathname)
  /** El darrer que ha volat: enrere, hi torna el mateix. */
  const darrer = useRef<Vol | null>(null)
  const scroll = useRef(0)
  const delSistema = useRef(false)
  const animacio = useRef<Animation | null>(null)

  useLayoutEffect(() => {
    const track = () => {
      scroll.current = window.scrollY
    }
    const pop = (e: PopStateEvent) => {
      delSistema.current = 'hasUAVisualTransition' in e && e.hasUAVisualTransition === true
    }
    window.addEventListener('scroll', track, { passive: true })
    window.addEventListener('popstate', pop)
    return () => {
      window.removeEventListener('scroll', track)
      window.removeEventListener('popstate', pop)
    }
  }, [])

  // L'enlairament: la còpia acaba de néixer, a la mida de la fitxa.
  useLayoutEffect(() => {
    const node = capa.current
    if (vol === null || node === null || darrer.current === vol) return
    darrer.current = vol
    // La capa és la mateixa: una tornada a mitges hi deixaria la seva posició a sobre.
    animacio.current?.cancel()
    animacio.current = move(node, [desDe(node, vol.from), QUIET], {
      length: 'space',
      ease: 'space',
    })
    if (animacio.current === null) {
      posa(null)
      return
    }
    const since = Date.now()
    let frame = 0
    const aterra = () => {
      const arribat = animacio.current?.playState === 'finished'
      const hiEs = document.querySelector(`[data-fitxa="${vol.event.id}"]`) !== null
      if ((arribat && hiEs) || Date.now() - since > MAX_ESPERA_MS) {
        if (actual() === vol) posa(null)
        return
      }
      frame = requestAnimationFrame(aterra)
    }
    frame = requestAnimationFrame(aterra)
    return () => {
      cancelAnimationFrame(frame)
    }
  }, [vol])

  // La tornada, quan la paret torna a ser a la pantalla.
  useLayoutEffect(() => {
    const venia = abans.current
    abans.current = pathname
    const alAire = actual()
    if (alAire !== null && pathname !== '/' && pathname !== camiDe(alAire.event.id)) {
      darrer.current = null
      posa(null)
      return
    }
    const pla = darrer.current
    if (pla === null || venia !== camiDe(pla.event.id) || pathname !== '/') return
    const enlaire = actual() === pla
    const veia = enlaire || scroll.current < 80
    if (tipus !== NavigationType.Pop || delSistema.current || !veia || !motionAllowed()) {
      delSistema.current = false
      darrer.current = null
      posa(null)
      return
    }
    // El de la paret, i no la còpia que vola, que també en porta un.
    const desti = [
      ...document.querySelectorAll<HTMLElement>(`[data-cartell="${pla.event.id}"]`),
    ].find((node) => node.closest('[data-vol]') === null)
    if (desti === undefined) {
      darrer.current = null
      posa(null)
      return
    }
    if (!enlaire) posa(pla)
    // En la mateixa tasca que el canvi de pantalla: la còpia hi és des del primer
    // fotograma, i el de sota s'amaga fins que arriba.
    desti.style.visibility = 'hidden'
    const torna = () => {
      const node = capa.current
      const fi = () => {
        desti.style.visibility = ''
        if (darrer.current === pla) darrer.current = null
        // Mentre tornava se'n pot haver tocat un altre: aquell ja no és d'aquesta animació.
        if (actual() === pla) posa(null)
      }
      if (node === null) {
        fi()
        return
      }
      const style = getComputedStyle(node)
      const ara: Keyframe = enlaire
        ? { transform: style.transform, clipPath: style.clipPath }
        : QUIET
      animacio.current?.cancel()
      const a = node.animate([ara, desDe(node, desti.getBoundingClientRect())], {
        duration: 260,
        easing: 'cubic-bezier(0.32, 0.72, 0, 1)',
        fill: 'both',
      })
      animacio.current = a
      a.addEventListener('finish', fi)
      a.addEventListener('cancel', fi)
    }
    const frame = requestAnimationFrame(torna)
    return () => {
      cancelAnimationFrame(frame)
      desti.style.visibility = ''
    }
  }, [pathname, tipus])

  if (vol === null) return null
  return (
    <>
      <Fons vol={vol} />
      <div
        ref={capa}
        data-vol
        aria-hidden="true"
        className="pointer-events-none fixed top-0 left-1/2 z-30 w-full max-w-[var(--ds-shell-max-w)] -ml-[min(50vw,calc(var(--ds-shell-max-w)/2))] origin-top-left"
      >
        <CartellFitxa
          event={vol.event}
          foto={vol.foto}
          mine={vol.mine}
          left={vol.left}
          now={vol.now}
        />
      </div>
    </>
  )
}

/**
 * La paret d'on surt el cartell, que s'esvaeix a sota mentre ell creix.
 *
 * En navegar, la paret de debò desapareix en el mateix fotograma, i el cartell
 * creixia sobre un buit. Aquesta és una còpia sense vida: ni es toca ni s'escolta.
 */
function Fons({ vol }: { readonly vol: Vol }) {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (ref.current !== null) desfaLaParet(vol, ref.current)
  }, [vol])
  return (
    <div
      ref={ref}
      data-vol
      aria-hidden="true"
      inert
      className="pointer-events-none fixed inset-0 left-1/2 z-30 w-full max-w-[var(--ds-shell-max-w)] -translate-x-1/2 overflow-hidden"
    />
  )
}

const QUIET: Keyframe = { transform: 'none', clipPath: 'inset(0 0 0 0)' }

/** El cartell gran, encongit i retallat fins a tapar exactament el petit. */
function desDe(node: HTMLElement, petit: DOMRect): Keyframe {
  const gran = node.getBoundingClientRect()
  // Sense la transformació que pugui portar ara: l'amplada de debò és la del CSS.
  const ample = node.offsetWidth
  const alt = node.offsetHeight
  const esquerra = node.offsetLeft
  const s = petit.width / ample
  return {
    transform: `translate(${String(petit.left - esquerra)}px, ${String(petit.top)}px) scale(${String(s)})`,
    clipPath: `inset(0 0 ${String(Math.max(0, alt - petit.height / s))}px 0)`,
    ...(gran.width === 0 ? { opacity: 0 } : {}),
  }
}
