import {
  type CSSProperties,
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'

import { useStalled } from '@/lib/useAvailability'
import { after, move, motionAllowed } from '@/ui/motion'

import { ample } from './lletra'
import type { Tinta } from './tinta'

/**
 * Les tires de sota del cartell: s'arrenca la teva.
 *
 * ÉS EL GEST DE L'APP, i per això porta les regles a dins i no a cada pantalla:
 *
 *   - Tocar és el mateix que estirar. Estirar és un extra per a qui ho prova;
 *     ningú no l'ha de descobrir per poder contestar.
 *   - MENTRE EL SERVIDOR NO CONTESTA, LA TIRA PENJA. No s'arrenca abans: mig
 *     arrencada vol dir «ho he demanat», i arrencada vol dir «ja és teva». Si la
 *     resposta és que no, o no arriba, torna al seu lloc.
 *   - Tot es pot girar a mig camí. Cap estat no espera que n'acabi un altre: són
 *     transicions de CSS, que surten d'on la tira és ara.
 *
 * EL DIT CAP AVALL ARRENCA, I NOMÉS A DALT DE TOT. Més avall, baixar el dit és com es
 * torna a pujar la pàgina, i les tires són on el polze comença a fer-ho: allà el gest és
 * del navegador. Es decideix amb els primers píxels del moviment.
 */

export interface Tira {
  readonly id: string
  /** El que hi ha imprès. */
  readonly text: string
  /** La línia petita de sobre, només a la gran. */
  readonly pista?: string | undefined
  /** El que es llegeix al forat quan ja l'has arrencada. */
  readonly feta: string
  readonly nota?: string | undefined
}

/** Quant s'ha d'estirar perquè s'arrenqui, en píxels de dit. */
const PROU = 42
/** Quant pot trigar el navegador a afegir el clic d'una estirada. */
const CLIC_MS = 400
/** Quan el servidor triga més que això, la tira diu que espera. */
const PACIENCIA_MS = 700

export function Tires({
  nom,
  tinta,
  tires,
  feta,
  enviant,
  espera,
  disabled = false,
  onTria,
  avis,
  costat,
  className = '',
}: {
  /** Què es pregunta, per a qui no veu el cartell de sobre. */
  readonly nom: string
  readonly tinta: Tinta
  /** La primera és la gran. */
  readonly tires: readonly Tira[]
  /** La que el servidor ha confirmat. */
  readonly feta: string | null
  /** La que s'està enviant ara. */
  readonly enviant: string | null
  /** El text de la tira que penja quan això s'allarga. */
  readonly espera: string
  readonly disabled?: boolean
  readonly onTria: (id: string) => void
  /** El que cal dir de l'última resposta, sobre la vora del cartell. */
  readonly avis?: ReactNode
  /** Una sortida al costat de les tires, amb la seva forma. */
  readonly costat?: ReactNode
  readonly className?: string
}) {
  const lenta = useStalled(enviant !== null, 0, PACIENCIA_MS)

  return (
    <div data-tinta={tinta} className={`tires-caixa ${className}`}>
      <div className="tires-avis">{avis}</div>
      <div
        role="group"
        aria-label={nom}
        aria-busy={enviant !== null}
        className="tires"
        data-tires={tires.length + (costat == null ? 0 : 1)}
      >
        {tires.map((tira, i) => (
          <UnaTira
            key={tira.id}
            tira={tira}
            tinta={tinta}
            gran={i === 0}
            feta={feta === tira.id}
            pendent={enviant === tira.id}
            lenta={enviant === tira.id && lenta}
            text={enviant === tira.id && lenta ? espera : tira.text}
            disabled={disabled || enviant !== null}
            onTria={onTria}
          />
        ))}
        {costat}
      </div>
    </div>
  )
}

function UnaTira({
  tira,
  tinta,
  gran,
  feta,
  pendent,
  lenta,
  text,
  disabled,
  onTria,
}: {
  readonly tira: Tira
  readonly tinta: Tinta
  readonly gran: boolean
  readonly feta: boolean
  readonly pendent: boolean
  /** Ja diu que s'està esperant, en lloc de la resposta. */
  readonly lenta: boolean
  readonly text: string
  readonly disabled: boolean
  readonly onTria: (id: string) => void
}) {
  const boto = useRef<HTMLButtonElement>(null)
  const paper = useRef<HTMLSpanElement>(null)
  const abans = useRef(feta)
  const tria = () => {
    if (!feta && !disabled) onTria(tira.id)
  }
  const [estirada, setEstirada] = useEstirar(boto, feta || disabled, tria)

  // El que canvia en confirmar-se: la tira cau, o la que havies arrencat torna.
  // En un `useLayoutEffect` perquè la còpia que cau surti d'on era el paper en
  // aquell mateix fotograma.
  useLayoutEffect(() => {
    if (abans.current === feta) return
    abans.current = feta
    if (feta) cau(paper.current, tinta)
    else {
      move(
        paper.current,
        [
          { opacity: 0, transform: 'translateY(60px) rotate(9deg)' },
          { opacity: 1, transform: 'none' },
        ],
        { length: 'space', ease: 'stamp' },
      )
    }
  }, [feta, tinta])

  return (
    <button
      ref={boto}
      type="button"
      aria-pressed={feta}
      // I no `disabled`: el focus se n'aniria a l'inici de la pàgina en contestar.
      aria-disabled={feta || disabled || undefined}
      data-gran={gran || undefined}
      data-feta={feta || undefined}
      data-pendent={pendent ? (lenta ? 'lenta' : 'si') : undefined}
      onClick={(e) => {
        // Un clic que tanca una estirada no és un clic. El del teclat (`detail` 0), sí.
        if (estirada && e.detail !== 0) setEstirada(false)
        else tria()
      }}
      className="tira-forat"
      style={gran ? ({ '--em': ample(text).toFixed(3) } as CSSProperties) : undefined}
    >
      {feta ? (
        <span className="tira-rastre">
          <span className="sr-only">{tira.text}. </span>
          <span>{tira.feta}</span>
          {tira.nota === undefined ? null : <small>{tira.nota}</small>}
        </span>
      ) : null}
      <span ref={paper} aria-hidden={feta || undefined} className="tira">
        {gran && tira.pista !== undefined && !pendent ? <small>{tira.pista}</small> : null}
        <span>{text}</span>
      </span>
    </button>
  )
}

/** Una còpia de la tira que cau i desapareix. La de debò ja és un forat. */
function cau(paper: HTMLElement | null, tinta: Tinta): void {
  if (paper === null || !motionAllowed() || typeof paper.animate !== 'function') return
  const caixa = paper.getBoundingClientRect()
  const copia = document.createElement('div')
  copia.dataset.tinta = tinta
  copia.setAttribute('aria-hidden', 'true')
  copia.className = 'tira-cau'
  // La mida i el retall de la gran pengen del botó, que no es copia.
  const forat = paper.closest<HTMLElement>('.tira-forat')
  if (forat?.dataset.gran !== undefined) copia.dataset.gran = forat.dataset.gran
  copia.style.setProperty('--em', forat?.style.getPropertyValue('--em') ?? '')
  Object.assign(copia.style, {
    left: `${String(caixa.left)}px`,
    top: `${String(caixa.top)}px`,
    width: `${String(caixa.width)}px`,
    height: `${String(caixa.height)}px`,
  } satisfies CSSProperties)
  const full = paper.cloneNode(true) as HTMLElement
  full.style.visibility = 'visible'
  copia.append(full)
  document.body.append(copia)
  after(
    move(
      copia,
      [
        { transform: 'translateY(7px) rotate(4.5deg)' },
        { transform: 'translateY(26px) rotate(8deg)', offset: 0.3 },
        {
          transform: `translate(10px, ${String(window.innerHeight * 0.5)}px) rotate(17deg)`,
        },
      ],
      { length: 'space', leaving: true },
    ),
    () => {
      copia.remove()
    },
  )
  if (typeof navigator.vibrate === 'function') navigator.vibrate(12)
}

/**
 * Seguir el dit mentre estira, i dir si n'hi ha hagut prou.
 *
 * La posició va directa a l'estil i no a l'estat de React: seguir un dit a
 * seixanta fotogrames per segon no ha de tornar a pintar cap component. En deixar
 * anar es treu, i la transició de CSS porta la tira on toqui.
 */
function useEstirar(
  boto: React.RefObject<HTMLButtonElement | null>,
  parada: boolean,
  arrenca: () => void,
): [boolean, (v: boolean) => void] {
  // Si l'últim gest va ser una estirada, el clic que el navegador hi afegeix no
  // compta. En estat i no en un ref perquè el llegeix el clic del render d'ara.
  const [estirada, setEstirada] = useState(false)
  // El clic ve de seguida o no ve: després, el següent ja és un altre.
  useEffect(() => {
    if (!estirada) return
    const id = window.setTimeout(() => {
      setEstirada(false)
    }, CLIC_MS)
    return () => {
      window.clearTimeout(id)
    }
  }, [estirada])
  const latest = useRef(arrenca)
  useEffect(() => {
    latest.current = arrenca
  })

  useEffect(() => {
    const node = boto.current
    if (node === null || parada) return
    const paper = node.querySelector<HTMLElement>('.tira')
    let x = 0
    let y = 0
    let dy = 0
    let gest: 'cap' | 'espera' | 'estira' | 'scroll' = 'cap'
    // Amb el ratolí, arrossegar no mou la pàgina i val sempre.
    let ambDit = false

    const segueix = (cx: number, cy: number) => {
      dy = Math.max(0, cy - y)
      const f = dy * 0.42
      const gir = Math.min(9, f * 0.22) + (cx - x) * 0.03
      paper?.style.setProperty('transition', 'none')
      paper?.style.setProperty(
        'transform',
        `translateY(${String(Math.min(f, 30))}px) rotate(${gir.toFixed(2)}deg)`,
      )
    }
    const comenca = (cx: number, cy: number) => {
      x = cx
      y = cy
      dy = 0
      gest = 'espera'
      setEstirada(false)
    }
    const mou = (cx: number, cy: number): boolean => {
      if (gest === 'espera') {
        const [ax, ay] = [Math.abs(cx - x), cy - y]
        if (Math.max(ax, Math.abs(ay)) < 5) return false
        gest = ay > ax && !(ambDit && window.scrollY > 0) ? 'estira' : 'scroll'
      }
      if (gest !== 'estira') return false
      segueix(cx, cy)
      return true
    }
    const acaba = (compta: boolean) => {
      const estirava = gest === 'estira'
      gest = 'cap'
      paper?.style.removeProperty('transition')
      paper?.style.removeProperty('transform')
      if (!estirava) return
      setEstirada(true)
      if (compta && dy > PROU) latest.current()
    }

    const touchstart = (e: TouchEvent) => {
      const t = e.touches[0]
      ambDit = true
      if (t !== undefined) comenca(t.clientX, t.clientY)
      if (e.touches.length > 1) gest = 'scroll'
    }
    const touchmove = (e: TouchEvent) => {
      const t = e.touches[0]
      if (t !== undefined && mou(t.clientX, t.clientY) && e.cancelable) e.preventDefault()
    }
    const touchend = () => {
      acaba(true)
    }
    const touchcancel = () => {
      acaba(false)
    }
    // El ratolí, a part: no té gest de scroll amb qui barallar-se, i sí que pot
    // deixar anar el botó fora de la tira.
    const mousemove = (e: MouseEvent) => {
      mou(e.clientX, e.clientY)
    }
    const mouseup = () => {
      window.removeEventListener('mousemove', mousemove)
      window.removeEventListener('mouseup', mouseup)
      acaba(true)
    }
    const mousedown = (e: MouseEvent) => {
      if (e.button !== 0) return
      ambDit = false
      comenca(e.clientX, e.clientY)
      window.addEventListener('mousemove', mousemove)
      window.addEventListener('mouseup', mouseup)
    }

    node.addEventListener('touchstart', touchstart, { passive: true })
    // `passive: false` és tota la gràcia: sense poder dir que no, el navegador es
    // queda el gest al primer píxel.
    node.addEventListener('touchmove', touchmove, { passive: false })
    node.addEventListener('touchend', touchend)
    node.addEventListener('touchcancel', touchcancel)
    node.addEventListener('mousedown', mousedown)
    return () => {
      node.removeEventListener('touchstart', touchstart)
      node.removeEventListener('touchmove', touchmove)
      node.removeEventListener('touchend', touchend)
      node.removeEventListener('touchcancel', touchcancel)
      node.removeEventListener('mousedown', mousedown)
      window.removeEventListener('mousemove', mousemove)
      window.removeEventListener('mouseup', mouseup)
      paper?.style.removeProperty('transition')
      paper?.style.removeProperty('transform')
    }
  }, [boto, parada])

  return [estirada, setEstirada]
}
