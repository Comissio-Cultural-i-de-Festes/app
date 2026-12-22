import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { brand } from '@/config/brand'
import { badgeKeys } from '@/features/badges/api'
import { NewBadgeCard } from '@/features/badges/NewBadgeCard'
import { homeKeys } from '@/features/home/api'
import { insideKeys } from '@/features/event/insideApi'
import { photoKeys } from '@/features/photos/api'
import { formatTime } from '@/i18n/format'
import { toLocale } from '@/i18n/locales'
import { isPermanent } from '@/lib/db'
import { errorKey } from '@/lib/errors'
import { NotSaved } from '@/lib/queue'
import type { EventRow } from '@/lib/schema'
import { Tires } from '@/ui/Cartell/Tires'
import { tintaDe } from '@/ui/Cartell/tinta'

import { FailedNotice } from './FailedNotice'
import { type Verdict, PositionFailure, checkInHere, getFix, queuedCheckins } from './api'
import { checkinQueueKeys } from './useCheckinPending'
import { ButtonLink } from '@/ui/Button/Button'
import { useFailedCheckin } from './useFailedCheckin'

/**
 * «Soc aquí».
 *
 * Substitueix la pregunta de «hi vens?» mentre la festa passa: quan ja hi ets,
 * dir si vindràs no és la pregunta.
 *
 * Un sol botó i un veredicte. Res es decideix aquí — la distància la calcula
 * el servidor, que és l'únic que sap on és l'esdeveniment — i cada resposta
 * porta a un consell diferent, perquè «no s'ha pogut» no és cap consell.
 */

const GUTTER = 'px-[var(--ds-gutter)]'

/** Quant es queda «Ja hi ets» al peu de la pantalla abans de baixar al seu lloc. */
const LLEGIR_MS = 8_000

type State =
  | { readonly kind: 'idle' }
  | { readonly kind: 'locating' }
  | { readonly kind: 'sending' }
  | { readonly kind: 'verdict'; readonly verdict: Verdict }
  | { readonly kind: 'nofix'; readonly why: PositionFailure['kind'] }
  /** Sense cobertura: apuntat a la cua i s'enviarà sol. */
  | { readonly kind: 'queued' }
  /** No s'ha pogut apuntar enlloc, o el servidor ha dit que no: s'ha de tornar a prémer. */
  | { readonly kind: 'refused'; readonly error: unknown }

export function CheckinBlock({
  event,
  onDone,
}: {
  readonly event: EventRow
  /**
   * Avisa que ja s'ha fitxat.
   *
   * Cal perquè fitxar canvia `mine` a `asistio`, i el detall decideix amb això
   * si aquest bloc hi va. Sense l'avís, el bloc es desmunta amb el veredicte a
   * dins: prems, funciona, i desapareix abans que puguis llegir-lo o fer-te la
   * foto.
   */
  readonly onDone: () => void
}) {
  const { t, i18n } = useTranslation()
  const locale = toLocale(i18n.language)
  const queryClient = useQueryClient()
  const [state, setState] = useState<State>({ kind: 'idle' })

  const go = useMutation({
    // Sense això no s'executa gens sense cobertura, i és justament el cas
    // per al qual existeix. React Query, per defecte, posa les mutacions en
    // pausa quan `navigator.onLine` diu que no: no falla, no llança, no
    // crida `mutationFn` — no fa res. La cua d'IndexedDB viu a dins, o sigui
    // que la pausa se l'empassa sencera.
    networkMode: 'always',
    mutationFn: async () => {
      setState({ kind: 'locating' })
      const fix = await getFix()
      setState({ kind: 'sending' })
      return checkInHere(event.id, fix)
    },
    onSuccess: async (verdict) => {
      setState({ kind: 'verdict', verdict })
      if (verdict.estat === 'fet' || verdict.estat === 'ja_hi_ets') {
        onDone()
        // La llista de qui hi ha dins, el recompte del detall i les nits del
        // perfil canvien totes tres amb això.
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: insideKeys.list(event.id) }),
          queryClient.invalidateQueries({ queryKey: homeKeys.summariesFor([event.id]) }),
          queryClient.invalidateQueries({ queryKey: photoKeys.nights() }),
          // Fitxar pot haver-ne guanyat una —la primera, la cinquena, la de
          // fitxar dels cinc primers— i és `my_badges()` qui la reparteix. Sense
          // aquesta línia la targeta de sota surt de la cau i no ensenya res.
          queryClient.invalidateQueries({ queryKey: badgeKeys.all() }),
        ])
      }
    },
    onError: (cause) => {
      if (cause instanceof PositionFailure) {
        setState({ kind: 'nofix', why: cause.kind })
        return
      }
      // Un refús del servidor no és falta de cobertura, i dir que sortirà sol seria fals.
      if (cause instanceof NotSaved || isPermanent(cause)) {
        setState({ kind: 'refused', error: cause })
        return
      }
      // Qualsevol altra cosa vol dir que no hi ha arribat: el fitxatge ja és a
      // la cua i sortirà sol quan torni la xarxa.
      setState({ kind: 'queued' })
    },
    // Els tres camins mouen el comptador de la cua: `checkInHere` hi escriu
    // sempre i n'esborra la fila només si el servidor contesta. Fitxar bé el
    // baixa, quedar-se sense cobertura el puja, i un «lluny» el baixa deixant
    // un refús. Per això va a `onSettled` i no repartit entre les dues
    // branques — el rètol de l'Inici es quedava congelat fins que el drenatge
    // de l'arrel enviava alguna cosa.
    onSettled: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: checkinQueueKeys.pending() }),
        queryClient.invalidateQueries({ queryKey: checkinQueueKeys.failed() }),
      ])
    },
  })

  const busy = state.kind === 'locating' || state.kind === 'sending'

  const verdict = state.kind === 'verdict' ? state.verdict : null
  const done = verdict?.estat === 'fet' || verdict?.estat === 'ja_hi_ets' ? verdict : null

  // Sortirà sol: mentre és a la cua la tira penja, i no convida a tornar-ho a fer.
  const cua = useQuery({
    queryKey: [...checkinQueueKeys.pending(), event.id],
    queryFn: async () => (await queuedCheckins()).some((q) => q.eventId === event.id),
    networkMode: 'always',
  })
  const enCua = done === null && !busy && cua.data === true
  // El que ha dit el servidor d'un que era a la cua, quan ja n'ha sortit.
  const refusat = useFailedCheckin()?.eventId === event.id

  const [llegit, setLlegit] = useState(false)
  const fet = done !== null
  useEffect(() => {
    if (!fet) return
    const id = window.setTimeout(() => {
      setLlegit(true)
    }, LLEGIR_MS)
    return () => {
      window.clearTimeout(id)
    }
  }, [fet])

  const avis =
    state.kind === 'queued'
      ? cua.data === false
        ? null
        : t('checkin.queued')
      : state.kind === 'refused'
        ? t(errorKey(state.error))
        : state.kind === 'nofix'
          ? t(`checkin.nofix.${state.why}`, { app: brand.shortName })
          : verdict?.estat === 'lluny'
            ? t('checkin.far', { metres: verdict.metres })
            : verdict?.estat === 'tancat'
              ? t('checkin.closed')
              : verdict?.estat === 'sense_lloc'
                ? t('checkin.noPlace')
                : verdict?.estat === 'no_hi_es'
                  ? t('checkin.gone')
                  : null

  return (
    // L'ancoratge que l'Inici fa servir per portar aquí en un toc. La tira penja
    // del cartell de sobre, i per això no hi ha cap títol al mig: el que es
    // pregunta ho diu ella.
    <section id="soc-aqui">
      {/* Al peu de la pantalla mentre és la cosa a fer, com les tres respostes, i el
          resultat a sobre: al flux quedava fora de la vista. */}
      <div className={llegit ? '' : 'peu-tires'}>
        <Tires
          nom={t('checkin.title')}
          tinta={tintaDe(event.tipo)}
          tires={[
            {
              id: 'aqui',
              text: t('checkin.here'),
              pista: t('checkin.title'),
              feta: t('paret.in'),
              nota:
                done === null
                  ? undefined
                  : done.estat === 'ja_hi_ets'
                    ? t('checkin.already', { hora: formatTime(new Date(done.quan), locale) })
                    : done.punts > 0
                      ? t('checkin.done', { count: done.punts })
                      : t('checkin.doneNoPoints'),
            },
          ]}
          feta={done === null ? null : 'aqui'}
          enviant={busy || enCua ? 'aqui' : null}
          espera={
            enCua
              ? t('checkin.pending', { count: 1 })
              : t(state.kind === 'sending' ? 'checkin.sending' : 'checkin.locating')
          }
          onTria={() => {
            go.mutate()
          }}
          // La barra de pestanyes no hi és mentre hi ha tires, i a la porta també es pot
          // ensenyar el codi.
          costat={
            fet ? undefined : (
              <Link to="/qr" className="tira-forat no-underline">
                <span className="tira">{t('nav.qr')}</span>
              </Link>
            )
          }
          avis={
            avis !== null ? (
              <div role={state.kind === 'refused' ? 'alert' : 'status'}>
                <p className="[text-wrap:pretty]">{avis}</p>
                <button
                  type="button"
                  onClick={() => {
                    document.querySelector<HTMLElement>('#soc-aqui button.tira-forat')?.focus()
                    setState({ kind: 'idle' })
                  }}
                  className="min-h-[44px] font-bold underline decoration-2 underline-offset-4"
                >
                  {t('checkin.failed.ok')}
                </button>
              </div>
            ) : refusat && !busy && !enCua && !fet ? (
              <FailedNotice />
            ) : null
          }
        />
      </div>
      <p role="status" className="sr-only">
        {done === null ? '' : t('paret.in')}
      </p>

      <div className={GUTTER}>
        {done?.estat === 'fet' ? (
          <Done event={event} />
        ) : done !== null ? null : (
          <p className="pt-6 text-base leading-[1.4] text-fg-secondary [text-wrap:pretty]">
            {t('checkin.lede')}
          </p>
        )}
      </div>
    </section>
  )
}

/** Fitxat: la insígnia, si n'hi ha, i la foto, que s'ofereix sense obligar. */
function Done({ event }: { readonly event: EventRow }) {
  const { t } = useTranslation()
  return (
    <>
      <NewBadgeCard />
      <ButtonLink
        variant="secondary"
        className="mt-6"
        to={`/perfil/nits/${event.id}/camera?half=entrada`}
      >
        {t('checkin.takePhoto')}
      </ButtonLink>
      <p className="mt-5 text-sm-lo text-fg-muted [text-wrap:pretty]">{t('checkin.photoNote')}</p>
    </>
  )
}
