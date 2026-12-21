import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { checkinWindow, isOpen } from '@/features/checkin/window'
import { AnswerNote } from '@/features/event/AnswerNote'
import { eventKeys, fetchWaitlist } from '@/features/event/api'
import { InterestBlock } from '@/features/event/Teaser'
import { titleIsHidden } from '@/features/event/title'
import type { Access } from '@/features/session/access'
import { PendingNote } from '@/features/session/PendingNote'
import { formatOrdinal } from '@/i18n/format'
import { toLocale } from '@/i18n/locales'
import { Button, ButtonLink } from '@/ui/Button/Button'
import { Skeleton, SkeletonBar } from '@/ui/Skeleton/Skeleton'

import { type EventRow, placesLeft } from './api'
import { type AnswersState, homeCta } from './answer'
import { movementLine } from './movementLine'
import { type EventSummary, summaryOf } from './summary'
import { useAnswer } from './useHome'

const GUTTER = 'px-[var(--ds-gutter)]'

/**
 * Un teaser no porta el botó d'apuntar-se, porta «Avisa'm».
 *
 * Abans d'aquí hi hauria hagut el botó de sempre, desactivat, i un botó
 * desactivat en un esdeveniment que ningú no sap què és no explica res: la
 * gent el prem i no passa res. El bloc de l'interès es busca les seves pròpies
 * dades i entra en una línia.
 */
export function CallToAction({
  event,
  summaries,
  access,
  answers,
  onRetry,
}: {
  readonly event: EventRow
  readonly summaries: readonly EventSummary[]
  readonly access: Access
  readonly answers: AnswersState
  readonly onRetry: () => void
}) {
  const { t, i18n } = useTranslation()
  const answer = useAnswer(event.id)
  const summary = summaryOf(summaries, event.id)
  const { mine } = summary
  const full = placesLeft(event, summary.going) === 0
  const waitlist = useQuery({
    queryKey: eventKeys.waitlist(event.id),
    queryFn: () => fetchWaitlist(event.id),
    enabled: mine === 'espera',
  })
  const locale = toLocale(i18n.resolvedLanguage)

  const [now] = useState(() => new Date())

  // Fitxar era el flux més car de l'app: obrir, tocar el hero, recórrer avall
  // per cares, fets i places, i llavors «Sóc aquí». Mentre la finestra és
  // oberta i encara no consto dins, el CTA porta directe a l'àncora del bloc:
  // un toc, zero scroll. La finestra la decideix `checkin/window.ts`, la
  // mateixa regla que fa aparèixer el bloc a l'altra banda.
  // Només per a qui hi anava. Amb `mine !== 'asistio'` a seques, qui havia dit
  // que no —o no havia contestat— rebia com a acció principal de la nit un
  // botó per fitxar en un lloc on no pensava anar, i perdia el d'apuntar-s'hi.
  const cta = homeCta(
    mine,
    isOpen(checkinWindow(event.starts_at, event.ends_at), now.getTime()),
    answers,
  )

  // Un teaser no té res a què apuntar-se. El bloc de l'interès ocupa el lloc
  // del botó, i porta la seva pròpia explicació perquè el botó sol es
  // llegiria com «M'hi apunto» pel lloc on està.
  if (titleIsHidden(event.titulo)) {
    return (
      <section className={GUTTER}>
        {access.closed ? (
          <PendingNote className="pt-8" />
        ) : (
          <InterestBlock eventId={event.id} size="hero" />
        )}
      </section>
    )
  }

  // Ni un botó desactivat ni un d'actiu que contesta «això no ho pots fer
  // tu»: fins que la junta l'accepti no hi ha res a respondre, i la línia
  // diu per què i on es bescanvia un codi.
  if (access.closed) {
    // Una baixa no té res que bescanviar: sense línia, i sense secció buida.
    if (!access.pending) return null
    return (
      <section className={`pt-8 ${GUTTER}`}>
        <PendingNote />
      </section>
    )
  }

  return (
    <section className={`pt-8 ${GUTTER}`}>
      {cta === 'join' && event.tipo !== 'reunio' ? (
        <p className="mb-5 text-sm text-fg-muted [text-wrap:pretty]">
          {t(
            event.cal_confirmacio
              ? 'event.ask.requestWarning'
              : full
                ? 'event.ask.queueWarning'
                : 'event.ask.yesWarning',
          )}
        </p>
      ) : null}
      {answer.isPending ? (
        <Button disabled>{t('state.updating')}</Button>
      ) : cta === 'waiting' ? (
        // Del mateix alt que el botó que serà, i sense paraula: «M'hi apunto»
        // a qui ja hi va és mentir-li, i un botó apagat que diu «Carregant»
        // no diu res que l'esquelet no digui. Si les assistències no arriben
        // (sense xarxa, penjades) `waiting` es desfà sol i surt el botó.
        <Skeleton>
          <SkeletonBar w="w-full" h="h-[56px]" />
        </Skeleton>
      ) : cta === 'unknown' ? (
        // Un «Apunta-t'hi» aquí podria trepitjar una llista d'espera o una
        // sol·licitud que no veiem. Del mateix alt que el botó, perquè quan
        // arribin les assistències no salti res.
        <div
          role="status"
          className="flex min-h-[56px] items-center justify-between gap-3 rounded-cta border-[1.5px] border-surface-9 bg-surface-2 px-[18px] py-[10px]"
        >
          <p className="text-md-lo font-bold text-fg-secondary [text-wrap:pretty]">
            {t('home.cta.unknown')}
          </p>
          <button
            type="button"
            onClick={onRetry}
            className="-mr-3 min-h-[44px] flex-none px-3 text-sm font-bold text-brand-label"
          >
            {t('actions.retry')}
          </button>
        </div>
      ) : cta === 'checkin' ? (
        <ButtonLink to={`/esdeveniment/${event.id}#soc-aqui`}>{t('checkin.here')}</ButtonLink>
      ) : cta === 'going' ? (
        // Qui ja ha dit que sí és el públic que volem retenir, i aquest és
        // l'únic CTA que veu. Porta a l'esdeveniment, que és on hi ha el
        // sí/potser/no: secundari perquè la decisió ja està presa, però viu,
        // amb el xevró que diu que aquí es va a algun lloc.
        <ButtonLink to={`/esdeveniment/${event.id}`} variant="secondary" className="gap-3">
          {t('home.cta.going')}
          <span aria-hidden="true" className="flex-none text-[20px]">
            ›
          </span>
        </ButtonLink>
      ) : cta === 'queued' || cta === 'requested' ? (
        // L'estat de debò, i un enllaç a la fitxa: cap botó que convidi a
        // tornar-ho a demanar. La posició surt de la mateixa consulta que la
        // fitxa, només quan som a la llista.
        <ButtonLink to={`/esdeveniment/${event.id}`} variant="secondary" className="gap-3">
          {cta === 'requested'
            ? t('event.said.requested')
            : waitlist.data?.posicio == null
              ? t('event.queue.onList')
              : t('event.queue.position', {
                  position: formatOrdinal(waitlist.data.posicio, locale),
                })}
          <span aria-hidden="true" className="flex-none text-[20px]">
            ›
          </span>
        </ButtonLink>
      ) : (
        <Button
          onClick={() => {
            answer.mutate({
              eventId: event.id,
              estado: 'si',
              optimistic: false,
            })
          }}
        >
          {event.cal_confirmacio
            ? t('event.ask.request')
            : full
              ? t('event.ask.queue')
              : mine === 'potser'
                ? t('home.cta.confirm')
                : t('home.cta.join')}
        </Button>
      )}

      <AnswerNote answer={answer} className="mt-[10px]" />

      {cta === 'waiting' ? (
        <SkeletonBar w="w-[72%]" h="h-[20px]" className="mt-[10px]" />
      ) : cta === 'unknown' ? (
        <div aria-hidden="true" className="mt-[10px] h-[20px]" />
      ) : summary.recent_total > 0 ? (
        <p className="mt-[10px] flex items-center gap-[9px] text-md-lo text-fg-muted">
          <span aria-hidden="true" className="size-[9px] flex-none rounded-full bg-brand" />
          <span className="flex-1 [text-wrap:pretty]">
            {movementLine(summary.recent, summary.recent_total, t)}
          </span>
        </p>
      ) : null}
    </section>
  )
}
