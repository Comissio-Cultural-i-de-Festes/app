import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useParams } from 'react-router'

import { eventKeys, fetchEvent } from '@/features/event/api'
import { formatDateTime, formatTime } from '@/i18n/format'
import { toLocale } from '@/i18n/locales'
import { errorKey } from '@/lib/errors'
import { matchesName } from '@/lib/nom'
import { useAvailability } from '@/lib/useAvailability'
import { Avatar } from '@/ui/Avatar/Avatar'
import { Confirm } from '@/ui/Confirm/Confirm'
import { Skeleton, SkeletonBar } from '@/ui/Skeleton/Skeleton'

import { CercaNom } from './CercaNom'
import { JuntaHeader } from './JuntaHeader'
import { type CheckinRow, checkinKeys, fetchCheckins, undoCheckin } from './checkinsApi'

/**
 * Els punts ja hi són; aquí només es desfà, ordenat per distància. Confirmació i no
 * «Desfés» ajornat: cap RPC recrea un fitxatge vell.
 */

const GUTTER = 'px-[var(--ds-gutter)]'

export function CheckinsScreen() {
  const { t, i18n } = useTranslation()
  const locale = toLocale(i18n.language)
  const { id } = useParams()
  const eventId = id ?? ''
  const client = useQueryClient()

  const event = useQuery({
    queryKey: eventKeys.one(eventId),
    queryFn: () => fetchEvent(eventId),
    enabled: eventId !== '',
  })
  const rows = useQuery({
    queryKey: checkinKeys.list(eventId),
    queryFn: () => fetchCheckins(eventId),
    enabled: eventId !== '',
  })

  const [confirming, setConfirming] = useState<string | null>(null)
  const [query, setQuery] = useState('')

  // `networkMode: 'always'` perquè sense cobertura React Query no cridaria res
  // i la confirmació es quedaria amb els dos botons morts i cap frase. Així la
  // crida surt, falla i la pantalla diu que no s'ha pogut.
  const undo = useMutation({
    networkMode: 'always',
    mutationFn: (userId: string) => undoCheckin(eventId, userId),
    onSuccess: async () => {
      setConfirming(null)
      await client.invalidateQueries({ queryKey: checkinKeys.list(eventId) })
    },
  })

  const view = useAvailability(rows)
  const list = rows.data ?? []
  const shown = list.filter((r) => matchesName(r.nombre, query.trim()))

  return (
    <main className="min-h-dvh bg-app lg:mx-auto lg:max-w-[960px]">
      <JuntaHeader
        viaHistory
        to={`/junta/esdeveniment/${eventId}`}
        label={event.data?.titulo ?? t('actions.back')}
        title={t('junta.checkins.title')}
        senseTornar
      />

      <p className={`pt-7 text-sm text-fg-secondary [text-wrap:pretty] ${GUTTER}`}>
        {t('junta.checkins.lede')}
      </p>

      {view.loading ? (
        <CheckinsSkeleton />
      ) : view.unavailable ? (
        <p
          role="alert"
          className={`pt-10 text-md font-bold text-error [text-wrap:pretty] ${GUTTER}`}
        >
          {t(view.messageKey)}
        </p>
      ) : list.length === 0 ? (
        <p className={`pt-10 text-md text-fg-muted [text-wrap:pretty] ${GUTTER}`}>
          {t('junta.checkins.nobody')}
        </p>
      ) : (
        <>
          <div className={`pt-3 ${GUTTER}`}>
            <CercaNom value={query} onChange={setQuery} />
          </div>
          {shown.length === 0 ? (
            <p className={`pt-8 text-md text-fg-muted ${GUTTER}`}>{t('junta.members.noMatch')}</p>
          ) : null}
          <ul className="pt-4">
            {shown.map((r) => (
              <li
                key={r.user_id}
                className={`flex flex-wrap items-center gap-5 border-b border-surface-4 py-6 ${GUTTER}`}
              >
                <Avatar src={r.avatar_url} size={36} />
                <span className="min-w-0 flex-1">
                  <span id={r.user_id} className="block truncate text-base font-semibold text-fg">
                    {r.nombre}
                  </span>
                  <span className="mt-2 block text-sm-lo text-fg-muted">{facts(r, locale, t)}</span>
                </span>
                <button
                  type="button"
                  aria-describedby={r.user_id}
                  disabled={undo.isPending}
                  onClick={() => {
                    undo.reset()
                    setConfirming(r.user_id)
                  }}
                  className="min-h-[44px] flex-none px-3 text-sm font-bold text-fg underline underline-offset-2 disabled:opacity-50"
                >
                  {t('junta.checkins.undo')}
                </button>
                {confirming === r.user_id ? (
                  <Confirm
                    className="basis-full"
                    cta={t('junta.checkins.undoConfirm')}
                    cancel={t('actions.cancel')}
                    busy={undo.isPending}
                    onConfirm={() => {
                      undo.mutate(r.user_id)
                    }}
                    onCancel={() => {
                      setConfirming(null)
                    }}
                  >
                    <p className="text-sm-lo text-[var(--ds-text-muted-lo)] [text-wrap:pretty]">
                      {t('junta.checkins.undoSure', { nombre: r.nombre })}
                    </p>
                  </Confirm>
                ) : null}
              </li>
            ))}
          </ul>
        </>
      )}

      {undo.isError ? (
        <p
          role="alert"
          className={`pt-7 text-md font-bold text-error [text-wrap:pretty] ${GUTTER}`}
        >
          {t(errorKey(undo.error))}
        </p>
      ) : null}
    </main>
  )
}

type T = ReturnType<typeof useTranslation>['t']

/** Els metres només per ubicació: amb QR no es comprova la distància. */
function facts(r: CheckinRow, locale: ReturnType<typeof toLocale>, t: T): string {
  const parts = [
    r.checked_in_at === null ? null : formatTime(new Date(r.checked_in_at), locale),
    r.checkin_via === null ? null : t(`junta.checkins.via.${r.checkin_via}`),
    r.checkin_via === 'ubicacio' && r.checkin_dist_m !== null
      ? t('junta.checkins.metres', { count: Math.round(r.checkin_dist_m) })
      : null,
    r.was_registered === false ? t('junta.checkins.walkin') : null,
    vaArribarTard(r)
      ? t('junta.checkins.late', { quan: formatDateTime(new Date(r.arribat_at ?? ''), locale) })
      : null,
  ]
  return parts.filter((p): p is string => p !== null).join(' · ')
}

/** Entre l'hora del mòbil i la del servidor. Sense cobertura és normal que passi. */
const TARD_MS = 15 * 60_000

function vaArribarTard(r: CheckinRow): boolean {
  if (r.arribat_at == null || r.checked_in_at === null) return false
  return Date.parse(r.arribat_at) - Date.parse(r.checked_in_at) > TARD_MS
}

/** Cara, nom, i la línia de l'hora i la porta; i el «desfés» a la dreta. */
function CheckinsSkeleton() {
  return (
    <Skeleton className="pt-7">
      {[0, 1, 2, 3, 4].map((i) => (
        <div key={i} className={`flex items-center gap-5 border-b border-surface-4 py-6 ${GUTTER}`}>
          <SkeletonBar w="w-[36px]" h="h-[36px]" className="flex-none rounded-round" />
          <div className="min-w-0 flex-1">
            <SkeletonBar w="w-[55%]" h="h-[14px]" />
            <SkeletonBar w="w-[75%]" h="h-[10px]" className="mt-3" />
          </div>
          <SkeletonBar w="w-[46px]" h="h-[13px]" className="flex-none" />
        </div>
      ))}
    </Skeleton>
  )
}
