import { type RefObject, useEffect, useLayoutEffect, useRef, useState } from 'react'

/** Tan a prop com això de la finestra ja es demana: mitja pantalla de dit. */
const MARGE = '350px 0px'

/** Una foto de dalt que no contesta no pot deixar les altres sense demanar. */
const TERMINI_MS = 5_000

/** Quantes fotos de les que manen encara s'estan baixant, i qui n'espera el final. */
let primeres = 0
const esperen = new Set<() => void>()

/**
 * Quan s'ha de demanar una foto de la paret.
 *
 * PRIMER LA DE DALT, I LES ALTRES QUAN S'HI ARRIBI. `loading="lazy"` no serveix per a
 * això: amb una connexió lenta el navegador obre el marge fins a 2.500 píxels, que és
 * tota la paret i més, i les fotos de sota li prenien l'amplada de banda a l'única que
 * es veu. Amb 1,6 Mbps la primera trigava deu segons en lloc de cinc.
 *
 * Una foto surt quan és a punt de veure's i ja no se n'està baixant cap de prioritària.
 * Un cop posada es queda: tornar amunt no treu res.
 */
export function useFoto<T extends Element>(
  foto: string | null,
  prioritat = false,
  /** Encara no se sap si la de dalt en té: no és l'hora de demanar aquesta. */
  espera = false,
): {
  readonly ref: RefObject<T | null>
  readonly src: string | undefined
  /** Al `onLoad` i a l'`onError` de la imatge. */
  readonly fet: () => void
} {
  const ref = useRef<T>(null)
  const acaba = useRef<(() => void) | null>(null)
  const [vist, setVist] = useState(prioritat || typeof IntersectionObserver === 'undefined')
  const [torn, setTorn] = useState(prioritat)

  useLayoutEffect(() => {
    if (!prioritat || foto === null) return
    primeres++
    let viva = true
    const fi = () => {
      if (!viva) return
      viva = false
      primeres--
      if (primeres === 0) for (const avisa of [...esperen]) avisa()
    }
    acaba.current = fi
    const termini = window.setTimeout(fi, TERMINI_MS)
    return () => {
      window.clearTimeout(termini)
      fi()
    }
  }, [prioritat, foto])

  useEffect(() => {
    if (torn || foto === null || espera) return
    const ara = () => {
      setTorn(true)
    }
    if (primeres === 0) {
      queueMicrotask(ara)
      return
    }
    esperen.add(ara)
    return () => {
      esperen.delete(ara)
    }
  }, [torn, foto, espera])

  useEffect(() => {
    const node = ref.current
    if (vist || node === null) return
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) setVist(true)
      },
      { rootMargin: MARGE },
    )
    observer.observe(node)
    return () => {
      observer.disconnect()
    }
    // `foto` també: qui no pinta cap `<img>` fins que n'hi ha una, no té res a mirar
    // fins aleshores.
  }, [vist, foto])

  return {
    ref,
    src: foto !== null && vist && torn ? foto : undefined,
    fet: () => acaba.current?.(),
  }
}
