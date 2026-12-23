import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useParams } from 'react-router'

import { eventKeys, fetchEvent } from '@/features/event/api'
import { eventTitle } from '@/features/event/title'
import { decideProva, fetchQueue, gimcanaKeys, undoProva } from '@/features/gimcana/api'
import { teamName } from '@/features/gimcana/teamName'
import { useAvailability } from '@/lib/useAvailability'
import { SendNote } from '@/features/shell/SendNote'
import { GIMCANA_PHOTOS, signedUrlQuery } from '@/lib/storage'
import { errorKey } from '@/lib/errors'
import { useSignedUrls } from '@/lib/useSignedUrls'
import { Notice } from '@/ui/Notice/Notice'
import { Skeleton, SkeletonBar } from '@/ui/Skeleton/Skeleton'

import { JuntaHeader } from './JuntaHeader'
import { Button } from '@/ui/Button/Button'

/**
 * D'una foto en una amb dos botons grans, perquè validar durant la festa costi segons.
 * Amb «desfés».
 */

const GUTTER = 'px-[var(--ds-gutter)]'

export function GimcanaValidateScreen() {
  const { t } = useTranslation()
  const { eventId = '' } = useParams()
  const client = useQueryClient()
  const [motiu, setMotiu] = useState('')
  // El primer toc ensenya el camp del motiu i el segon confirma; pot quedar buit.
  const [refusing, setRefusing] = useState(false)
  const why = useRef<HTMLInputElement>(null)
  const [last, setLast] = useState<{ id: string; prova: string } | null>(null)

  const queue = useQuery({
    queryKey: gimcanaKeys.queue(eventId),
    queryFn: () => fetchQueue(eventId),
    enabled: eventId !== '',
  })

  // La cua diu de quin esdeveniment és: hi pot haver dues gimcanes.
  const event = useQuery({
    queryKey: eventKeys.one(eventId),
    queryFn: () => fetchEvent(eventId),
    enabled: eventId !== '',
  })

  // La cua es valida a la mateixa nit i al mateix lloc on es juga, o sigui
  // sovint sense cobertura: «sense xarxa» i no l'esquelet per sempre.
  const view = useAvailability(queue)

  const rows = queue.data ?? []
  // Les que es deixen per després, per no quedar-se en una foto que no es veu.
  const [skipped, setSkipped] = useState(0)
  const current = rows[skipped % Math.max(rows.length, 1)] ?? null

  // Una prova de fa més de trenta dies no es demana: la foto ja no hi és o està
  // a punt de marxar, i la pantalla pintaria un requadre buit sense dir per què.
  const gone = (current?.foto_esborrada_at ?? null) !== null
  const path = gone ? null : (current?.path ?? null)
  const urls = useSignedUrls(GIMCANA_PHOTOS, [path])
  const url = path === null ? undefined : urls.data.get(path)
  // La mateixa consulta, per saber si la firma ha fallat i tornar-la a demanar.
  const signing = useQuery({
    ...signedUrlQuery(GIMCANA_PHOTOS, path ?? ''),
    enabled: path !== null,
  })
  // Només es decideix amb la foto a la vista.
  const [shown, setShown] = useState<{ readonly url: string; readonly ok: boolean } | null>(null)
  const seen = shown?.ok === true && shown.url === url
  // Una firma `null` és un objecte que no hi és o que no es pot llegir.
  const broken =
    url === undefined ? signing.isError || signing.data === null : shown?.url === url && !shown.ok

  const decide = useMutation({
    mutationFn: ({ id, val }: { id: string; val: boolean }) =>
      decideProva(id, val, val ? undefined : motiu.trim() === '' ? undefined : motiu.trim()),
    onSuccess: async (_estat, vars) => {
      setLast({ id: vars.id, prova: current?.prova ?? '' })
      setMotiu('')
      setRefusing(false)
      await client.invalidateQueries({ queryKey: gimcanaKeys.all() })
      await client.invalidateQueries({ queryKey: gimcanaKeys.queue(eventId) })
    },
  })

  const undo = useMutation({
    mutationFn: (id: string) => undoProva(id),
    onSuccess: async () => {
      setLast(null)
      await client.invalidateQueries({ queryKey: gimcanaKeys.all() })
      await client.invalidateQueries({ queryKey: gimcanaKeys.queue(eventId) })
    },
  })

  return (
    <main className="min-h-dvh bg-app pb-10 lg:mx-auto lg:max-w-[960px]">
      <JuntaHeader
        viaHistory
        to="/junta"
        label={t('junta.back')}
        title={t('junta.gimcana.validateTitle')}
        aside={
          rows.length > 0 ? (
            <span className="tabular text-sm-lo font-bold text-warning">
              {t('junta.gimcana.inQueue', { count: rows[0]?.a_la_cua ?? rows.length })}
            </span>
          ) : null
        }
        senseTornar
      />

      <div className={`pt-7 ${GUTTER}`}>
        {event.data == null ? null : (
          <p className="eyebrow mb-6 text-fg [text-wrap:balance]">
            {eventTitle(event.data.titulo)}
          </p>
        )}
        {view.loading ? (
          <QueueSkeleton />
        ) : view.unavailable ? (
          <p role="alert" className="py-8 text-md font-bold text-error [text-wrap:pretty]">
            {t(view.messageKey)}
          </p>
        ) : current === null ? (
          <p className="py-8 text-md text-fg-muted [text-wrap:pretty]">
            {t('junta.gimcana.queueEmpty')}
          </p>
        ) : (
          <>
            {gone ? (
              <Notice>{t('junta.gimcana.photoGone')}</Notice>
            ) : broken ? (
              <div className="flex h-[250px] w-full flex-col items-center justify-center gap-5 bg-surface-3 px-7 text-center">
                <p role="alert" className="text-md font-bold [text-wrap:pretty]">
                  {t('junta.gimcana.photoFailed')}
                </p>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setShown(null)
                    void signing.refetch()
                  }}
                >
                  {t('actions.retry')}
                </Button>
              </div>
            ) : (
              <div className="h-[250px] w-full bg-surface-3">
                {url === undefined ? null : (
                  <img
                    src={url}
                    alt=""
                    referrerPolicy="no-referrer"
                    className="size-full object-contain"
                    onLoad={() => {
                      setShown({ url, ok: true })
                    }}
                    onError={() => {
                      setShown({ url, ok: false })
                    }}
                  />
                )}
              </div>
            )}

            <div className="mt-7 flex items-baseline justify-between gap-5">
              <p className="text-lg font-bold [text-wrap:pretty]">{current.prova}</p>
              <p className="tabular flex-none text-lg font-extrabold text-success">
                +{current.punts}
              </p>
            </div>
            <p className="mt-2 text-sm-lo text-fg-muted-lo [text-wrap:pretty]">
              {current.qui} · {/* `?? 1` per a bases d'abans de la migració 64. */}
              {teamName(
                { nom: current.equip, escola: current.escola },
                (current.equip_ordre ?? 1) - 1,
                t,
              )}
            </p>

            <div className="mt-7 grid grid-cols-2 items-stretch gap-5">
              <Button
                disabled={decide.isPending || !(gone || seen)}
                onClick={() => {
                  decide.mutate({ id: current.id, val: true })
                }}
              >
                {t('junta.gimcana.yes', { n: current.punts })}
              </Button>
              <Button
                variant="secondary"
                disabled={decide.isPending || !(gone || seen || broken)}
                onClick={() => {
                  if (refusing) {
                    decide.mutate({ id: current.id, val: false })
                  } else {
                    setRefusing(true)
                    // Al camp directament: el segon toc és per confirmar, no
                    // per anar-hi.
                    requestAnimationFrame(() => why.current?.focus())
                  }
                }}
              >
                {refusing ? t('junta.gimcana.confirmNo') : t('junta.gimcana.no')}
              </Button>
            </div>

            {broken && rows.length > 1 ? (
              <Button
                variant="secondary"
                size="sm"
                className="mt-5"
                disabled={decide.isPending}
                onClick={() => {
                  setSkipped(skipped + 1)
                  setRefusing(false)
                  setMotiu('')
                }}
              >
                {t('junta.gimcana.skip')}
              </Button>
            ) : null}

            {/* El perquè és opcional. */}
            {refusing ? (
              <input
                ref={why}
                type="text"
                value={motiu}
                maxLength={140}
                onChange={(e) => {
                  setMotiu(e.target.value)
                }}
                aria-label={t('junta.gimcana.whyPlaceholder')}
                placeholder={t('junta.gimcana.whyPlaceholder')}
                className="mt-5 w-full border border-[var(--ds-border-input)] bg-transparent px-7 py-6 text-md text-fg placeholder:text-fg-faint"
              />
            ) : null}

            {/* Sense xarxa la decisió es posa en pausa, i els dos botons es
                quedaven apagats sense cap frase. */}
            <SendNote send={decide} className="mt-5" />
          </>
        )}

        {undo.isError ? (
          <p role="alert" className="mt-7 text-md font-bold text-error [text-wrap:pretty]">
            {t(errorKey(undo.error))}
          </p>
        ) : null}

        {last === null ? null : (
          <p className="mt-7 text-sm text-fg-muted [text-wrap:pretty]">
            {t('junta.gimcana.justDid', { prova: last.prova })}{' '}
            <button
              type="button"
              disabled={undo.isPending}
              onClick={() => {
                undo.mutate(last.id)
              }}
              className="min-h-[44px] font-bold text-fg underline underline-offset-4 disabled:opacity-60"
            >
              {t('actions.undo')}
            </button>
          </p>
        )}
      </div>
    </main>
  )
}

/** La silueta té la mida real perquè els botons no apareguin sota el dit. */
function QueueSkeleton() {
  return (
    <Skeleton className="py-8">
      <SkeletonBar w="w-full" h="h-[250px]" />
      <div className="mt-7 flex items-baseline justify-between gap-5">
        <SkeletonBar w="w-[58%]" h="h-[18px]" />
        <SkeletonBar w="w-[46px]" h="h-[18px]" className="flex-none" />
      </div>
      <SkeletonBar w="w-[70%]" h="h-[10px]" className="mt-2" />
      <div className="mt-7 grid grid-cols-2 gap-5">
        <SkeletonBar w="w-full" h="h-[62px]" />
        <SkeletonBar w="w-full" h="h-[62px]" />
      </div>
    </Skeleton>
  )
}
