import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useParams } from 'react-router'

import { doorKeys } from '@/features/door/api'
import { eventKeys, fetchEvent } from '@/features/event/api'
import { fetchPointValues, fromLocalInput, toLocalInput } from '@/features/junta/eventFormApi'
import { Field, INPUT } from '@/features/junta/formBits'
import { JuntaHeader } from '@/features/junta/JuntaHeader'
import { useUserId } from '@/features/session/useUserId'
import { APP_TIME_ZONE } from '@/i18n/format'
import { errorKey } from '@/lib/errors'
import { useBack } from '@/lib/useBack'

import { type Sentit, offerRide, rideKeys } from './api'
import { rideReward } from './reward'

/**
 * Quatre coses, i una frase sobre els números de telèfon.
 *
 * El nombre de seients és el que estàs oferint, no el que caben al cotxe: el
 * dibuix hi afegeix el conductor. Oferir d'un a quatre és el que dibuixa el
 * disseny i el que hi cap a la imatge; la columna admet fins a vuit, i el dia
 * que algú porti una furgoneta, tant aquest formulari com CarDrawing hauran
 * d'actualitzar-se.
 *
 * L'hora de sortida s'omple des de l'esdeveniment, perquè «una hora i mitja
 * abans» és el que tothom vol dir i ningú no té ganes d'escriure-ho.
 */

const GUTTER = 'px-[var(--ds-gutter)]'
const SEATS = [1, 2, 3, 4] as const
const SENTITS: readonly Sentit[] = ['anada', 'tornada', 'anada_tornada']
const LEAD_MS = 90 * 60 * 1000

export function OfferRideScreen() {
  const { t } = useTranslation()
  const { eventId } = useParams()
  const id = eventId ?? ''
  const { back } = useBack(`/esdeveniment/${id}/cotxes`)
  const meId = useUserId()
  const client = useQueryClient()

  const event = useQuery({
    queryKey: eventKeys.one(id),
    queryFn: () => fetchEvent(id),
    enabled: id !== '',
  })
  const values = useQuery({ queryKey: doorKeys.pointValues(), queryFn: fetchPointValues })
  const reward = rideReward(values.data)

  const [places, setPlaces] = useState(3)
  const [sentit, setSentit] = useState<Sentit>('anada_tornada')
  const [origen, setOrigen] = useState('')
  const [notes, setNotes] = useState('')
  const [hora, setHora] = useState<string | null>(null)
  // Un sol instant per a tot el render, com a la resta de pantalles.
  const [now] = useState(() => Date.now())

  // Derivat fins que algú escriu, perquè el camp no estigui buit en una pantalla
  // que té una resposta òbvia. El mateix patró `edits ?? derived` que el
  // formulari d'esdeveniment.
  const starts =
    event.data === undefined || event.data === null ? null : new Date(event.data.starts_at)
  const suggested =
    starts === null
      ? ''
      : toLocalInput(new Date(starts.getTime() - LEAD_MS).toISOString(), APP_TIME_ZONE)
  const shown = hora ?? suggested

  const save = useMutation({
    mutationFn: () =>
      offerRide({
        eventId: id,
        driverId: meId,
        sentit,
        origen,
        places,
        horaSortida: shown === '' ? null : fromLocalInput(shown, APP_TIME_ZONE),
        notes: notes.trim() === '' ? null : notes.trim(),
      }),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: rideKeys.list(id) })
      back()
    },
  })

  const valid = origen.trim().length >= 2

  // Consell, no mur: el camp accepta qualsevol data i el formulari publica
  // igualment, però una sortida de després que la festa comenci —o d'ahir— és
  // gairebé sempre un dit que ha rellliscat al selector.
  const chosen = shown === '' ? null : fromLocalInput(shown, APP_TIME_ZONE)
  const chosenMs = chosen === null ? null : new Date(chosen).getTime()
  const timeOdd =
    chosenMs === null
      ? null
      : chosenMs < now
        ? 'past'
        : // Només l'anada: qui torna hi va després que comenci, evidentment.
          sentit !== 'tornada' && starts !== null && chosenMs > starts.getTime()
          ? 'late'
          : null

  return (
    <main className="with-tabbar min-h-dvh bg-app">
      <JuntaHeader
        viaHistory
        to={`/esdeveniment/${id}/cotxes`}
        label={t('rides.title')}
        title={t('rides.offerShort')}
      />

      <div className={`pt-8 ${GUTTER}`}>
        <p className="pb-8 text-md text-fg-secondary [text-wrap:pretty]">{t('rides.lede')}</p>

        <Field label={t('rides.howMany')}>
          <div className="mt-4 flex gap-4">
            {SEATS.map((n) => (
              <button
                key={n}
                type="button"
                aria-pressed={places === n}
                onClick={() => {
                  setPlaces(n)
                }}
                className={
                  'flex min-h-[48px] flex-1 items-center justify-center text-lg font-bold ' +
                  (places === n
                    ? 'bg-brand-cta text-on-brand'
                    : 'border-[1.5px] border-surface-7 bg-surface-1 text-fg-secondary')
                }
              >
                {n}
              </button>
            ))}
          </div>
        </Field>

        <Field label={t('rides.sentit.anada_tornada')}>
          <div className="mt-4 flex gap-4">
            {SENTITS.map((s) => (
              <button
                key={s}
                type="button"
                aria-pressed={sentit === s}
                onClick={() => {
                  setSentit(s)
                }}
                className={
                  'flex min-h-[48px] flex-1 items-center justify-center px-2 text-md font-bold [text-wrap:balance] ' +
                  (sentit === s
                    ? 'bg-brand-cta text-on-brand'
                    : 'border-[1.5px] border-surface-7 bg-surface-1 text-fg-secondary')
                }
              >
                {t(`rides.sentit.${s}`)}
              </button>
            ))}
          </div>
        </Field>

        <Field label={t('rides.from')}>
          <input
            value={origen}
            onChange={(e) => {
              setOrigen(e.target.value)
            }}
            maxLength={120}
            placeholder={t('rides.fromPlaceholder')}
            className={INPUT}
          />
        </Field>

        <Field label={t('rides.at')}>
          <input
            type="datetime-local"
            value={shown}
            onChange={(e) => {
              setHora(e.target.value)
            }}
            className={INPUT}
          />
          {timeOdd === null ? null : (
            <p role="status" className="mt-3 text-sm font-semibold text-warning [text-wrap:pretty]">
              {timeOdd === 'past' ? t('rides.timePast') : t('rides.timeOdd')}
            </p>
          )}
        </Field>

        <Field label={t('rides.notes')}>
          <textarea
            value={notes}
            onChange={(e) => {
              setNotes(e.target.value)
            }}
            rows={3}
            maxLength={500}
            placeholder={t('rides.notesPlaceholder')}
            className={`${INPUT} resize-y`}
          />
        </Field>

        {/* Es diu abans del botó. Algú que no esperava cedir el seu telèfon ho hauria
            de saber ara. */}
        <p className="text-sm text-fg-muted [text-wrap:pretty]">{t('rides.phoneNote')}</p>

        {save.isError ? (
          <p role="alert" className="pt-6 text-md font-bold text-error [text-wrap:pretty]">
            {t(errorKey(save.error))}
          </p>
        ) : null}

        <button
          type="button"
          disabled={!valid || save.isPending}
          onClick={() => {
            save.mutate()
          }}
          className="mt-8 min-h-[56px] w-full bg-brand-cta px-8 text-lg font-bold text-on-brand [text-wrap:balance] disabled:opacity-50"
        >
          {save.isPending ? t('state.updating') : t('rides.offerCta')}
        </button>

        {reward === null ? null : (
          <p className="mt-5 text-sm-lo text-[var(--ds-text-muted-lo)] [text-wrap:pretty]">
            {t('rides.pointsLater', { points: t('units.points', { count: reward }) })}
          </p>
        )}
      </div>
    </main>
  )
}
