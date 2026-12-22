import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useParams } from 'react-router'

import { env } from '@/config/env'
import { eventKeys, fetchEvent } from '@/features/event/api'
import { JuntaHeader } from '@/features/junta/JuntaHeader'
import { useMyProfile } from '@/features/session/useMyProfile'
import { formatTime, formatWeekdayLong } from '@/i18n/format'
import { toLocale } from '@/i18n/locales'
import { errorKey } from '@/lib/errors'
import { Avatar } from '@/ui/Avatar/Avatar'
import { useBack } from '@/lib/useBack'

import {
  type InviteResult,
  fetchCandidates,
  fetchPhones,
  fetchRides,
  inviteToRide,
  rideKeys,
  withdrawRide,
} from './api'

/**
 * El cotxe propi del conductor, amb els números.
 *
 * És l'única pantalla de l'app que mostra el telèfon d'una altra persona, i ho
 * fa en una sola direcció: un conductor veu els seus passatgers, els passatgers
 * no veuen ningú, i un administrador que mira el mateix cotxe tampoc no veu
 * ningú. La regla és `ride_phones`, no aquest fitxer: una llista buida aquí
 * vol dir que la funció ha dit que no, i no hi ha res a filtrar.
 *
 * Avisar tothom a la vegada es fa per WhatsApp, que és el canal d'anuncis de
 * l'associació i l'únic que arriba a tothom avui. Quan arribin les notificacions
 * push serà el mateix botó amb un motor diferent al darrere.
 */

const GUTTER = 'px-[var(--ds-gutter)]'

export function MyRideScreen() {
  const { t, i18n } = useTranslation()
  const locale = toLocale(i18n.resolvedLanguage)
  const { eventId, rideId } = useParams()
  const id = eventId ?? ''
  const { back } = useBack(`/esdeveniment/${id}/cotxes`)
  const ride = rideId ?? ''
  const client = useQueryClient()
  const { data: profile } = useMyProfile()
  const [confirming, setConfirming] = useState(false)
  const [inviting, setInviting] = useState(false)
  const [query, setQuery] = useState('')
  const [held, setHeld] = useState<InviteResult | null>(null)

  const event = useQuery({
    queryKey: eventKeys.one(id),
    queryFn: () => fetchEvent(id),
    enabled: id !== '',
  })
  const rides = useQuery({
    queryKey: rideKeys.list(id),
    queryFn: () => fetchRides(id),
    enabled: id !== '',
  })
  const phones = useQuery({
    queryKey: rideKeys.phones(ride),
    queryFn: () => fetchPhones(ride),
    enabled: ride !== '',
  })

  const candidates = useQuery({
    queryKey: rideKeys.candidates(ride),
    queryFn: () => fetchCandidates(ride),
    enabled: ride !== '' && inviting,
  })

  const invite = useMutation({
    mutationFn: (userId: string) => inviteToRide(ride, userId),
    onSuccess: async (result) => {
      setHeld(result)
      if (result === 'convidat') {
        setInviting(false)
        setQuery('')
      }
      await client.invalidateQueries({ queryKey: rideKeys.list(id) })
      await client.invalidateQueries({ queryKey: rideKeys.candidates(ride) })
    },
  })

  const remove = useMutation({
    mutationFn: () => withdrawRide(ride),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: rideKeys.list(id) })
      back()
    },
  })

  const mine = rides.data?.find((r) => r.id === ride) ?? null
  const riders = phones.data ?? []
  const free = mine === null ? 0 : Math.max(0, mine.places - mine.seats.length)
  const when = mine?.hora_sortida === null || mine === null ? null : new Date(mine.hora_sortida)

  const nudge =
    env.whatsappUrl === null || mine === null
      ? null
      : `${env.whatsappUrl}${env.whatsappUrl.includes('?') ? '&' : '?'}text=${encodeURIComponent(
          t('rides.nudgeText', {
            who: profile?.nombre ?? '',
            event: event.data?.titulo ?? '',
            when:
              when === null ? '' : `${formatWeekdayLong(when, locale)} ${formatTime(when, locale)}`,
            from: mine.origen,
          }),
        )}`

  return (
    <main className="with-tabbar min-h-dvh bg-app">
      <JuntaHeader
        viaHistory
        to={`/esdeveniment/${id}/cotxes`}
        label={t('rides.title')}
        title={t('rides.mine')}
      />

      {rides.isPending ? (
        <p className={`pt-9 text-fg-muted ${GUTTER}`}>{t('state.loading')}</p>
      ) : mine === null ? (
        <p role="alert" className={`pt-9 text-md font-bold text-[var(--ds-warning)] ${GUTTER}`}>
          {t('rides.gone')}
        </p>
      ) : (
        <>
          <div className={`pt-7 ${GUTTER}`}>
            <p className="text-lg font-bold [text-wrap:balance]">
              {riders.length === 0
                ? t('rides.nobodyYet')
                : t('rides.boarded', { count: riders.length })}
            </p>
            <p className="mt-3 text-md text-fg-secondary [text-wrap:pretty]">
              {[
                when === null
                  ? null
                  : `${formatWeekdayLong(when, locale)} ${formatTime(when, locale)}`,
                mine.origen,
                free === 0 ? t('rides.full') : t('rides.seatsLeft', { count: free }),
              ]
                .filter((s): s is string => s !== null)
                .join(' · ')}
            </p>
          </div>

          {riders.length === 0 ? null : (
            <ul className="mt-8">
              {riders.map((r) => (
                <li
                  key={r.user_id}
                  className={`flex min-h-[64px] items-center gap-5 border-t border-surface-4 py-6 ${GUTTER}`}
                >
                  <Avatar src={null} size={40} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-base font-bold">{r.nombre}</span>
                    <span className="tabular mt-[2px] block text-sm-lo text-[var(--ds-text-muted-lo)]">
                      {r.telefon ?? '—'}
                    </span>
                  </span>
                  {r.telefon === null ? null : (
                    <a
                      href={`tel:${r.telefon.replace(/\s/g, '')}`}
                      className="flex min-h-[44px] flex-none items-center border-[1.5px] border-surface-7 px-5 text-sm font-bold text-fg no-underline"
                    >
                      {t('rides.call')}
                    </a>
                  )}
                </li>
              ))}
            </ul>
          )}

          <div className={`pt-8 ${GUTTER}`}>
            <p className="text-sm-lo text-[var(--ds-text-muted-lo)] [text-wrap:pretty]">
              {t('rides.driverPhones')}
            </p>

            {/* Es reserva un seient, no s'omple. La frase que ho diu va per sobre del
                selector i no per sota: és tota la diferència entre això i afegir
                algú al teu cotxe. */}
            {mine.seats.length >= mine.places ? null : inviting ? (
              <div className="mt-8 border-l-[3px] border-brand bg-surface-1 px-6 pt-6 pb-7">
                <p className="eyebrow text-fg-muted">{t('rides.holdFor')}</p>
                <p className="mt-3 text-sm-lo text-[var(--ds-text-muted-lo)] [text-wrap:pretty]">
                  {t('rides.holdNote')}
                </p>
                <input
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value)
                  }}
                  aria-label={t('rides.inviteSearch')}
                  placeholder={t('rides.inviteSearch')}
                  autoComplete="off"
                  className="mt-5 min-h-[48px] w-full border-[1.5px] border-surface-7 bg-surface-1 px-5 text-md font-semibold text-fg outline-none focus:border-brand-strong placeholder:font-medium placeholder:text-fg-faint"
                />
                <ul className="mt-4 max-h-[280px] overflow-y-auto">
                  {(candidates.data ?? [])
                    .filter((c) => c.nombre.toLowerCase().includes(query.trim().toLowerCase()))
                    .slice(0, 20)
                    .map((c) => (
                      <li key={c.user_id}>
                        <button
                          type="button"
                          disabled={invite.isPending}
                          onClick={() => {
                            invite.mutate(c.user_id)
                          }}
                          className="flex min-h-[52px] w-full items-center gap-4 border-b border-surface-4 text-left disabled:opacity-60"
                        >
                          <Avatar src={c.avatar_url} size={30} />
                          <span className="min-w-0 flex-1 truncate text-base font-semibold">
                            {c.nombre}
                          </span>
                        </button>
                      </li>
                    ))}
                </ul>
                {candidates.isSuccess && candidates.data.length === 0 ? (
                  <p className="mt-4 text-sm text-fg-muted [text-wrap:pretty]">
                    {t('rides.inviteNobody')}
                  </p>
                ) : null}
                <button
                  type="button"
                  onClick={() => {
                    setInviting(false)
                  }}
                  className="mt-5 min-h-[44px] text-md font-bold text-fg-muted"
                >
                  {t('actions.cancel')}
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setHeld(null)
                  setInviting(true)
                }}
                className="mt-8 min-h-[52px] w-full border-[1.5px] border-surface-7 px-6 text-md font-bold text-fg [text-wrap:balance]"
              >
                {t('rides.hold')}
              </button>
            )}

            {held === null ? null : (
              <p
                role="status"
                className="pt-6 text-md font-bold text-[var(--ds-warning)] [text-wrap:pretty]"
              >
                {t(held === 'convidat' ? 'rides.invitedOk' : `rides.${holdNoteKey(held)}`)}
              </p>
            )}
            {invite.isError ? (
              <p role="alert" className="pt-6 text-md font-bold text-error [text-wrap:pretty]">
                {t(errorKey(invite.error))}
              </p>
            ) : null}

            {nudge === null || riders.length === 0 ? null : (
              <a
                href={nudge}
                target="_blank"
                rel="noreferrer"
                className="mt-8 flex min-h-[52px] w-full items-center justify-center border-[1.5px] border-surface-7 px-6 text-md font-bold text-fg no-underline [text-wrap:balance]"
              >
                {t('rides.nudge')}
              </a>
            )}

            {remove.isError ? (
              <p role="alert" className="pt-6 text-md font-bold text-error [text-wrap:pretty]">
                {t(errorKey(remove.error))}
              </p>
            ) : null}

            {/* Recuperar el cotxe deixa gent sense transport, i ningú no els avisa
                automàticament, així que el nombre de persones que quedaran
                tirades apareix a la pantalla abans del botó, no després. */}
            {confirming ? (
              <div className="mt-8">
                <p className="text-md font-bold text-[var(--ds-warning)] [text-wrap:pretty]">
                  {t('rides.withdrawSure', { count: riders.length })}
                </p>
                <div className="mt-6 flex flex-wrap gap-4">
                  <button
                    type="button"
                    disabled={remove.isPending}
                    onClick={() => {
                      remove.mutate()
                    }}
                    className="min-h-[48px] flex-1 border-[1.5px] border-[var(--ds-warning)] px-5 text-md font-bold text-[var(--ds-warning)] disabled:opacity-60"
                  >
                    {t('rides.withdraw')}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setConfirming(false)
                    }}
                    className="min-h-[48px] flex-none px-5 text-md font-bold text-fg-muted"
                  >
                    {t('actions.cancel')}
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setConfirming(true)
                }}
                className="mt-6 min-h-[48px] text-md font-bold text-fg-muted"
              >
                {t('rides.withdraw')}
              </button>
            )}
          </div>
        </>
      )}
    </main>
  )
}

/** Quina frase rep una reserva rebutjada. `convidat` mai no hi arriba. */
function holdNoteKey(result: InviteResult): string {
  if (result === 'sense_places') return 'noRoom'
  if (result === 'ja_hi_ets') return 'alreadyIn'
  if (result === 'altre_cotxe') return 'otherCar'
  if (result === 'ets_el_conductor') return 'imDriver'
  return 'gone'
}
