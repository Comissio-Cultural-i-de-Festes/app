import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useParams } from 'react-router'

import { eventKeys, fetchEvent } from '@/features/event/api'
import { type RosterRow, closeMeeting, fetchRoster, meetingKeys } from '@/features/event/meetingApi'
import { eventTitle } from '@/features/event/title'
import { formatDateTime } from '@/i18n/format'
import { toLocale } from '@/i18n/locales'
import { errorKey } from '@/lib/errors'
import { matchesName } from '@/lib/nom'
import { Avatar } from '@/ui/Avatar/Avatar'
import { Skeleton, SkeletonBar } from '@/ui/Skeleton/Skeleton'
import { useBack } from '@/lib/useBack'
import { useNow } from '@/lib/useNow'

import { JuntaHeader } from './JuntaHeader'
import { LecturaFallida } from './LecturaFallida'
import { noLlegida } from './noLlegida'
import { diuEnTornar } from './dit'
import { INPUT } from './formBits'
import { juntaHomeKeys } from './homeApi'
import { meetingListKeys } from './meetingsApi'
import { SortirSenseDesar } from './SortirSenseDesar'
import { Button, ButtonLink } from '@/ui/Button/Button'

/**
 * Els punts es donen en tancar, a qui hi era. La llista arrenca amb qui va dir que sí.
 * Es pot tornar a tancar sense pagar dos cops, i l'acta arrenca amb la desada (migració
 * 62).
 */

const GUTTER = 'px-[var(--ds-gutter)]'

function mateixos(a: ReadonlySet<string>, b: ReadonlySet<string>): boolean {
  return a.size === b.size && [...a].every((id) => b.has(id))
}

function CloseSkeleton() {
  return (
    <Skeleton className="min-h-dvh bg-app">
      <div className={`pt-8 ${GUTTER}`}>
        <SkeletonBar w="w-[40%]" h="h-[12px]" />
        <SkeletonBar w="w-[72%]" h="h-[20px]" className="mt-4" />
      </div>
      {[0, 1, 2].map((i) => (
        <div
          key={i}
          className="mt-6 flex min-h-[60px] items-center gap-5 border-b border-surface-4 px-[var(--ds-gutter)] py-6"
        >
          <SkeletonBar w="w-[26px]" h="h-[26px]" className="flex-none rounded-round" />
          <SkeletonBar w="w-[36px]" h="h-[36px]" className="flex-none rounded-round" />
          <div className="min-w-0 flex-1">
            <SkeletonBar w="w-[46%]" h="h-[15px]" />
            <SkeletonBar w="w-[62%]" h="h-[11px]" className="mt-[2px]" />
          </div>
          <SkeletonBar w="w-[28px]" h="h-[16px]" className="flex-none" />
        </div>
      ))}
    </Skeleton>
  )
}

export function CloseMeetingScreen() {
  const { t, i18n } = useTranslation()
  const locale = toLocale(i18n.resolvedLanguage)
  const { id = '' } = useParams()
  const { back } = useBack('/junta')
  const client = useQueryClient()

  const event = useQuery({ queryKey: eventKeys.one(id), queryFn: () => fetchEvent(id) })
  const roster = useQuery({ queryKey: meetingKeys.roster(id), queryFn: () => fetchRoster(id) })

  // `null` fins que la llista arriba: així el valor per defecte es calcula un
  // sol cop des de les dades i no cal cap efecte que el sincronitzi.
  const [picked, setPicked] = useState<ReadonlySet<string> | null>(null)
  // L'acta arrenca amb la desada; si no, tornar a tancar l'esborraria.
  const [acta, setActa] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const now = useNow()
  const written = acta ?? event.data?.acta ?? ''

  const close = useMutation({
    mutationFn: (ids: readonly string[]) => closeMeeting(id, ids, written),
    onSuccess: async (_data, ids) => {
      await client.invalidateQueries({ queryKey: meetingKeys.roster(id) })
      await client.invalidateQueries({ queryKey: eventKeys.one(id) })
      await client.invalidateQueries({ queryKey: meetingListKeys.list() })
      await client.invalidateQueries({ queryKey: juntaHomeKeys.home() })
      diuEnTornar({ text: t('junta.dit.reunioTancada', { count: ids.length }) })
      back()
    },
  })

  if (noLlegida(event) || noLlegida(roster)) {
    return (
      <main className="min-h-dvh bg-app lg:mx-auto lg:max-w-[960px]">
        <JuntaHeader
          viaHistory
          to="/junta"
          label={t('junta.back')}
          title={t('meeting.closeTitle')}
          senseTornar
        />
        <LecturaFallida
          query={{
            error: event.error ?? roster.error,
            refetch: () => Promise.all([event.refetch(), roster.refetch()]),
          }}
        />
      </main>
    )
  }

  if (event.data === undefined || roster.data === undefined) return <CloseSkeleton />

  const e = event.data
  if (e === null) {
    return (
      <main className="min-h-dvh bg-app lg:mx-auto lg:max-w-[960px]">
        <JuntaHeader
          viaHistory
          to="/junta"
          label={t('junta.back')}
          title={t('meeting.closeTitle')}
          senseTornar
        />
        <p role="alert" className={`pt-8 text-md font-bold text-error ${GUTTER}`}>
          {t('errors.notFound')}
        </p>
      </main>
    )
  }

  if (Date.parse(e.starts_at) > now) {
    return (
      <main className="min-h-dvh bg-app lg:mx-auto lg:max-w-[960px]">
        <JuntaHeader
          viaHistory
          to="/junta"
          label={t('junta.back')}
          title={t('meeting.closeTitle')}
          senseTornar
        />
        <div className={`pt-8 ${GUTTER}`}>
          <p className="eyebrow-sm text-fg-muted">
            {formatDateTime(new Date(e.starts_at), locale)}
          </p>
          <p className="mt-4 text-xl leading-[1.2] font-bold [text-wrap:pretty]">
            {eventTitle(e.titulo)}
          </p>
          <p className="mt-6 text-md text-fg-secondary [text-wrap:pretty]">{t('meeting.notYet')}</p>
          <ButtonLink variant="secondary" className="mt-8" to={`/junta/esdeveniment/${id}`}>
            {t('meeting.edit')}
          </ButtonLink>
        </div>
      </main>
    )
  }

  const rows = roster.data
  // En corregir-ne una de tancada, un «sí» sense assistència és algú que no hi
  // era, i tornar-lo a marcar li donaria els punts.
  const suggested = new Set(
    rows
      .filter((r) => r.estado === 'asistio' || (e.tancada_at === null && r.estado === 'si'))
      .map((r) => r.user_id),
  )
  const chosen = picked ?? suggested
  // Primer qui havia dit que sí; marcar algú no el mou de lloc.
  const deia = (r: RosterRow) => Number(r.estado === 'si' || r.estado === 'asistio')
  const shown = rows
    .filter((r) => matchesName(r.nombre, query.trim()))
    .sort((a, b) => deia(b) - deia(a))
  const punts = e.puntos

  const toggle = (userId: string) => {
    const next = new Set(chosen)
    if (next.has(userId)) next.delete(userId)
    else next.add(userId)
    setPicked(next)
  }

  return (
    <main className="min-h-dvh bg-app pb-14 lg:mx-auto lg:max-w-[960px]">
      <JuntaHeader
        viaHistory
        to="/junta"
        label={t('junta.back')}
        title={t('meeting.closeTitle')}
        senseTornar
      />

      <div className={`pt-8 ${GUTTER}`}>
        <p className="eyebrow-sm text-fg-muted">{formatDateTime(new Date(e.starts_at), locale)}</p>
        <p className="mt-4 text-xl leading-[1.2] font-bold [text-wrap:pretty]">
          {eventTitle(e.titulo)}
        </p>
        <p className="mt-6 text-md text-fg-secondary [text-wrap:pretty]">
          {punts > 0 ? t('meeting.closeLead') : t('meeting.closeLeadNoPoints')}
        </p>
      </div>

      <SortirSenseDesar
        dirty={
          (picked !== null && !mateixos(picked, suggested)) || written !== (e.acta ?? '')
        }
      />

      <div className={`pt-6 ${GUTTER}`}>
        <input
          type="search"
          enterKeyHint="search"
          value={query}
          onChange={(ev) => setQuery(ev.target.value)}
          aria-label={t('junta.members.search')}
          placeholder={t('junta.members.search')}
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          className={INPUT}
        />
      </div>

      {rows.length > 0 && shown.length === 0 ? (
        <p className={`pt-8 text-md text-fg-muted ${GUTTER}`}>{t('junta.members.noMatch')}</p>
      ) : null}

      <ul className="mt-6">
        {shown.map((row) => (
          <Row
            key={row.user_id}
            row={row}
            on={chosen.has(row.user_id)}
            punts={punts}
            onToggle={() => toggle(row.user_id)}
          />
        ))}
      </ul>

      <section className={`pt-9 ${GUTTER}`}>
        <div className="flex items-end gap-7">
          <div>
            <p className="tabular display text-d-md">{chosen.size}</p>
            <p className="mt-[2px] text-sm font-bold text-fg-muted">
              {t('meeting.done', { quants: chosen.size, total: rows.length })}
            </p>
          </div>
          {punts > 0 ? (
            <div className="flex-1 pb-2">
              <p className="tabular text-xl font-extrabold text-success">
                {t('units.points', { count: chosen.size * punts })}
              </p>
              <p className="mt-[2px] text-sm font-semibold text-fg-muted [text-wrap:pretty]">
                {t('meeting.shared')}
              </p>
            </div>
          ) : null}
        </div>
      </section>

      <section className={`pt-12 ${GUTTER}`}>
        <span className="eyebrow block text-fg">{t('meeting.actaLabel')}</span>
        <textarea
          value={written}
          onChange={(ev) => setActa(ev.target.value)}
          rows={4}
          aria-label={t('meeting.actaLabel')}
          placeholder={t('meeting.actaPlaceholder')}
          className={`${INPUT} resize-y`}
        />
        <p className="mt-4 text-sm-lo leading-[1.4] text-fg-muted-lo [text-wrap:pretty]">
          {t('meeting.actaHint')}
        </p>
      </section>

      <section className={`pt-12 ${GUTTER}`}>
        <Button disabled={close.isPending} onClick={() => close.mutate([...chosen])}>
          {close.isPending
            ? t('state.saving')
            : punts > 0
              ? t('meeting.closeCta')
              : t('meeting.closeCtaNoPoints')}
        </Button>
        <p className="mt-5 text-center text-sm-lo leading-[1.4] text-fg-muted-lo [text-wrap:pretty]">
          {t(punts > 0 ? 'meeting.closeAgain' : 'meeting.closeAgainNoPoints')}
        </p>

        {close.isError ? (
          <p role="alert" className="mt-5 text-md font-bold text-error [text-wrap:pretty]">
            {t(errorKey(close.error))}
          </p>
        ) : null}
      </section>
    </main>
  )
}

function Row({
  row,
  on,
  punts,
  onToggle,
}: {
  readonly row: RosterRow
  readonly on: boolean
  readonly punts: number
  readonly onToggle: () => void
}) {
  const { t } = useTranslation()

  return (
    <li>
      <button
        type="button"
        aria-pressed={on}
        onClick={onToggle}
        className={
          'flex min-h-[60px] w-full items-center gap-5 border-0 border-b border-surface-4 px-[var(--ds-gutter)] py-6 text-left font-body ' +
          (on ? 'bg-[var(--ds-bg-paid)]' : 'bg-transparent')
        }
      >
        <span
          aria-hidden="true"
          className={
            'grid size-[26px] flex-none place-items-center rounded-full text-sm font-extrabold ' +
            (on
              ? 'bg-success text-app'
              : 'border-[1.5px] border-[var(--ds-border-input)] text-transparent')
          }
        >
          ✓
        </span>
        <Avatar src={row.avatar_url} size={36} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-base font-semibold text-fg">{row.nombre}</span>
          <span
            className={
              'mt-[2px] block text-sm-lo font-bold ' +
              (on ? 'text-success' : row.estado === 'no' ? 'text-warning-deep' : 'text-fg-muted-lo')
            }
          >
            {on
              ? t('meeting.wasThere')
              : row.estado === 'no'
                ? t('meeting.saidNoShort')
                : row.estado === 'si'
                  ? t('meeting.saidYesShort')
                  : t('meeting.noAnswer')}
          </span>
        </span>
        <span
          className={
            'tabular flex-none text-lg font-extrabold ' + (on ? 'text-success' : 'text-fg-dim')
          }
        >
          {on && punts > 0 ? `+${String(punts)}` : '—'}
        </span>
      </button>
    </li>
  )
}
