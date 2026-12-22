import { createContext, useCallback, useContext, useLayoutEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { useModalFocus } from '@/ui/Modal/useModalFocus'
import { exitSheet } from '@/ui/motion'

/**
 * Un full que puja de baix.
 *
 * El primer d'aquesta app, i el va demanar la fase 3 per duplicat: el detall
 * d'una insígnia i la denúncia d'una foto són el mateix gest —una cosa que
 * s'obre sobre el que estaves mirant, sense marxar-ne— i fer-los dos cops seria
 * fer dues vegades la part difícil, que no és el dibuix.
 *
 * La part difícil —Escape, la trampa del tabulador, el fons bloquejat i el
 * focus que torna— viu a `useModalFocus`, perquè el visor de fotos és l'altre
 * diàleg d'aquesta app i la tenia a mitges.
 *
 * NO ÉS UN `<dialog>`. L'element natiu porta tot això de sèrie, però el seu
 * `::backdrop` i el seu top-layer es pinten per sobre de tot i no hi ha manera
 * d'ancorar-lo a la columna de 430 px de l'app: en una finestra ampla, el full
 * sortiria a mitja pantalla en comptes de sota el telèfon dibuixat.
 *
 * EL MOVIMENT. Puja des de sota la pantalla i el vel s'enfosqueix (CSS, en
 * néixer), i en tancar-se torna a baixar abans de desaparèixer. La sortida és
 * l'única animació de l'app que fa esperar res, un cinquè de segon, i només el tancament
 * d'una capa que ja no mires: el que el full confirma (una denúncia enviada, un
 * codi bescanviat) ja ha passat quan comença. Per això el tancament passa per
 * aquí i no directament pel pare: Escape, el vel i la creu de `SheetClose`
 * criden `close`, que anima i després crida `onClose`. Si el pare tanca el full
 * pel seu compte (un `onSuccess`), desapareix de cop, i és el que toca.
 */

/** El tancament animat del full on es troba, per a `SheetClose`. */
const CloseContext = createContext<(() => void) | null>(null)

export function Sheet({
  label,
  onClose,
  skin = 'paper',
  children,
}: {
  /** Què és, per a qui no el veu. */
  readonly label: string
  /** `bare` per al que porta el seu propi paper i la seva vora: el resguard. */
  readonly skin?: 'paper' | 'bare'
  readonly onClose: () => void
  readonly children: React.ReactNode
}) {
  const { t } = useTranslation()
  const panel = useRef<HTMLDivElement>(null)
  const scrim = useRef<HTMLButtonElement>(null)
  // Estable perquè `useModalFocus` no torni a muntar la trampa (i a moure el
  // focus) cada cop que el pare passa una funció nova, i amb el darrer
  // `onClose` perquè no en cridi un de vell.
  const latest = useRef(onClose)
  useLayoutEffect(() => {
    latest.current = onClose
  }, [onClose])
  const closing = useRef(false)
  const close = useCallback(() => {
    if (closing.current) return
    closing.current = true
    exitSheet(panel.current, scrim.current, () => latest.current())
  }, [])

  useModalFocus(panel, close)

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={label}
      className="fixed inset-0 z-50 mx-auto flex max-w-[var(--ds-shell-max-w)] flex-col justify-end"
    >
      {/* El vel. És un botó perquè tocar fora tanqui, i té text perquè un lector
          de pantalla pugui dir què fa en comptes de trobar-se un div que menja
          tocs. */}
      <button
        ref={scrim}
        type="button"
        onClick={close}
        aria-label={t('actions.close')}
        className="motion-scrim absolute inset-0 bg-[var(--ds-veil)]"
      />
      <div
        ref={panel}
        tabIndex={-1}
        className={
          'relative max-h-[92dvh] overflow-y-auto ' +
          (skin === 'bare'
            ? 'motion-slip'
            : 'motion-sheet border-t-[3px] border-fg bg-app px-10 pt-9 pb-[calc(var(--ds-safe-bottom)+28px)]')
        }
      >
        <CloseContext value={close}>{children}</CloseContext>
      </div>
    </div>
  )
}

/**
 * El botó de tancar de la cantonada, 44 px com tots els de l'app. Dins d'un
 * `Sheet` tanca amb l'animació del full; `onClose` és el que s'acaba cridant.
 */
export function SheetClose({
  onClose,
  className,
  children,
}: {
  readonly onClose: () => void
  /** Per a qui el vol amb paraules i no amb una creu. */
  readonly className?: string
  readonly children?: React.ReactNode
}) {
  const { t } = useTranslation()
  const close = useContext(CloseContext) ?? onClose
  if (children !== undefined) {
    return (
      <button type="button" onClick={close} className={className}>
        {children}
      </button>
    )
  }
  return (
    <button
      type="button"
      onClick={close}
      aria-label={t('actions.close')}
      className="grid size-[44px] place-items-center text-xl text-fg-muted"
    >
      ✕
    </button>
  )
}
