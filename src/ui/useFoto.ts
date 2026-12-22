import { type RefObject, useEffect, useLayoutEffect, useRef, useState } from 'react'

/** Tan a prop com això de la finestra ja es demana: mitja pantalla de dit. */
const MARGE = '350px 0px'

/** Una foto de dalt que no contesta no pot deixar les altres sense demanar. */
const TERMINI_MS = 5_000

/** Quantes fotos de les que manen encara s'estan baixant, i qui n'espera el final. */
let primeres = 0
const esperen = new Set<() => void>()

/**
 * `loading="lazy"` no serveix: demana massa lluny. Primer la prioritària i la resta en
 * acostar-s'hi.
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
