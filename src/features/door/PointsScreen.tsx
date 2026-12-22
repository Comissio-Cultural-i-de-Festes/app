import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router'

import { fetchPointValues } from '@/features/junta/eventFormApi'
import { Avatar } from '@/ui/Avatar/Avatar'

import { byName, matchesName } from '@/lib/nom'
import { errorKey } from '@/lib/errors'
import { Button } from '@/ui/Button/Button'
import { Skeleton, SkeletonBar } from '@/ui/Skeleton/Skeleton'
import { useBack } from '@/lib/useBack'

import { awardPoints, doorKeys, fetchRoster } from './api'
import { DoorEvent, type DoorIdentity, DoorSession } from './DoorEvent'
import { doorMotives } from './motives'
import { RosterNotice } from './RosterNotice'

/**
 * Donar punts a les persones que han fet la feina.
 *
 * Dos tocs, tal com demana el disseny: marcar els quatre que han portat els
 * altaveus i després tocar el motiu. Quins motius existeixen, quant val cadascun
 * i en quin ordre apareixen ho dona `point_values` (vegeu `motives.ts` per
 * saber per què la llista no s'escriu aquí), perquè l'escala es pugui reajustar
 * al juny sense desplegar.
 *
 * La llista és de qui va venir de veritat, no de qui va dir que sí, perquè això
 * es fa mentre s'apilen les cadires al final, i les persones que van ajudar són,
 * per definició, les que hi eren.
 */

export function PointsScreen() {
  const { eventId: id = '' } = useParams()
  return (
    <DoorSession id={id} backTo={'/junta'}>
      {(identity) => <PointsDoor key={id} id={id} identity={identity} />}
    </DoorSession>
  )
}

function PointsDoor({ id, identity }: { readonly id: string; readonly identity: DoorIdentity }) {
  const { t } = useTranslation()
  const { onClick: onBack } = useBack('/junta')
  const client = useQueryClient()

  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set())
  const [given, setGiven] = useState<{ people: number; points: number } | null>(null)
  const [query, setQuery] = useState('')
  /** Quants l'han rebut ja de la tanda que hi ha en marxa, o de la que s'ha tallat. */
  const [done, setDone] = useState(0)

  const roster = useQuery({
    queryKey: doorKeys.roster(id),
    queryFn: () => fetchRoster(id),
    enabled: id !== '',
  })
  const values = useQuery({ queryKey: doorKeys.pointValues(), queryFn: fetchPointValues })

  const here = (roster.data ?? [])
    .filter((r) => r.checked_in)
    .sort((a, b) => byName(a.nombre, b.nombre))
  const found = here.filter((r) => matchesName(r.nombre, query.trim()))
  const motives = doorMotives(values.data)

  const award = useMutation({
    mutationFn: ({
      userIds,
      motivo,
      punts,
    }: {
      userIds: string[]
      motivo: string
      punts: number
    }) => {
      setGiven(null)
      setDone(0)
      // Qui ja els té surt de la tria de seguida: si la tanda es talla, tornar a
      // tocar el motiu no l'hi torna a sumar.
      return awardPoints(userIds, id, motivo, punts, (userId) => {
        setDone((n) => n + 1)
        setPicked((previous) => new Set([...previous].filter((other) => other !== userId)))
      })
    },
    onSuccess: (_data, variables) => {
      setGiven({ people: variables.userIds.length, points: variables.punts })
    },
    onSettled: () => client.invalidateQueries({ queryKey: ['ranking'] }),
  })

  function toggle(userId: string) {
    setPicked((previous) => {
      const next = new Set(previous)
      if (!next.delete(userId)) next.add(userId)
      return next
    })
  }

  return (
    <main className="flex h-dvh flex-col bg-app lg:h-[calc(100dvh-62px)]">
      <header className="max-h-[42dvh] shrink-0 overflow-auto border-b border-surface-5 bg-app px-[var(--ds-gutter)] pt-[max(calc(var(--ds-safe-top)+8px),12px)] pb-7">
        <div className="flex items-center justify-between gap-6">
          <Link
            to="/junta"
            onClick={onBack}
            className="-ml-4 flex min-h-[44px] min-w-0 items-center gap-1 px-4 text-md font-bold text-fg-muted no-underline"
          >
            <span aria-hidden="true">‹</span>
            {t('junta.back')}
          </Link>
          {picked.size === 0 ? null : (
            <button
              type="button"
              disabled={award.isPending}
              onClick={() => {
                setPicked(new Set())
              }}
              className="-mr-4 min-h-[44px] flex-none px-4 text-sm font-bold text-fg-muted"
            >
              {t('door.clear')}
            </button>
          )}
        </div>
        <DoorEvent identity={identity} />
        <h1 className="display mt-3 text-d-md leading-tight">{t('door.pointsTitle')}</h1>
        <p className="mt-3 text-sm text-fg-muted [text-wrap:pretty]">{t('door.pointsLede')}</p>
      </header>

      {/* Només la llista fa scroll, perquè el focus pugui arribar a cada fila sense
          caure sota els motius. La capçalera i els motius poden fer scroll amb
          zoom gran. */}
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="flex items-center justify-between gap-6 border-b border-surface-5 px-[var(--ds-gutter)] py-5">
          <p className="eyebrow text-fg">{t('door.whoIsHere', { count: here.length })}</p>
        </div>

        {here.length === 0 ? null : (
          <div className="border-b border-surface-5 px-[var(--ds-gutter)] py-4">
            <input
              value={query}
              onChange={(e) => {
                setQuery(e.target.value)
              }}
              className="min-h-[48px] w-full border-[1.5px] border-[var(--ds-border-input)] bg-surface-1 px-6 text-lg font-semibold text-fg outline-none focus:border-brand-strong placeholder:font-medium placeholder:text-fg-dim"
              type="search"
              enterKeyHint="search"
              aria-label={t('door.searchName')}
              placeholder={t('door.searchName')}
              autoComplete="off"
              autoCapitalize="off"
              spellCheck={false}
            />
          </div>
        )}

        {roster.isError ? (
          <RosterNotice
            roster={roster}
            messageKey={errorKey(roster.error)}
            onRetry={() => void roster.refetch()}
          />
        ) : null}

        {roster.isPending ? (
          <RosterSkeleton />
        ) : roster.data === undefined ? null : roster.data.length === 0 ? (
          // La mateixa trampa que la llista manual: zero files és el que sembla una
          // negativa.
          <p
            role="alert"
            className="px-[var(--ds-gutter)] pt-10 text-md font-bold text-error [text-wrap:pretty]"
          >
            {t('door.rosterRefused')}
          </p>
        ) : here.length === 0 ? (
          <p className="px-[var(--ds-gutter)] pt-10 text-md text-fg-muted [text-wrap:pretty]">
            {t('door.nobodyHere')}
          </p>
        ) : found.length === 0 ? (
          <p className="px-[var(--ds-gutter)] pt-10 text-md text-fg-muted [text-wrap:pretty]">
            {t('door.noMatchHere')}
          </p>
        ) : (
          <ul>
            {found.map((row) => {
              const on = picked.has(row.user_id)
              return (
                <li key={row.user_id}>
                  <button
                    type="button"
                    aria-pressed={on}
                    disabled={award.isPending}
                    onClick={() => {
                      toggle(row.user_id)
                    }}
                    className={
                      'flex min-h-[64px] w-full items-center gap-4 border-b border-surface-4 ' +
                      'px-[var(--ds-gutter)] py-5 text-left ' +
                      (on ? 'bg-surface-3' : '')
                    }
                  >
                    <span
                      aria-hidden="true"
                      className={
                        'flex size-[26px] flex-none items-center justify-center rounded-full text-sm font-extrabold ' +
                        (on
                          ? 'bg-brand-cta text-on-brand'
                          : 'border-[1.5px] border-[var(--ds-border-input)] text-transparent')
                      }
                    >
                      ✓
                    </span>
                    <Avatar src={null} size={36} />
                    <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                      <span className="block text-base font-semibold">{row.nombre}</span>
                      <span className="mt-[2px] block text-xs-lo font-semibold text-[var(--ds-text-muted-lo)]">
                        {[
                          row.escola === null ? null : t(`escolaShort.${row.escola}`),
                          row.curs === null ? null : t(`onboarding.year.${row.curs}`),
                        ]
                          .filter((part) => part !== null)
                          .join(' · ')}
                      </span>
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        )}

        <p className="px-[var(--ds-gutter)] py-8 text-sm text-[var(--ds-text-muted-lo)] [text-wrap:pretty]">
          {t('door.pointsUndo')}
        </p>
      </div>

      {/* Va per sobre de la llista i no al final: amb vint-i-sis persones fitxades,
          una barra al final del document queda a un scroll de la persona que
          acabes de marcar. */}
      <footer className="max-h-[42dvh] shrink-0 overflow-y-auto border-t border-surface-6 bg-surface-1 px-8 pt-7 pb-[calc(var(--ds-safe-bottom)+10px)]">
        <div className="flex items-baseline justify-between gap-6">
          <p role="status" className="text-lg font-bold">
            {given !== null && picked.size === 0
              ? t('door.gave', { count: given.people, points: given.points })
              : t('door.chosen', { count: picked.size })}
          </p>
          <p className="text-sm text-fg-muted">{t('door.tapReason')}</p>
        </div>

        {motives.length === 0 ? (
          // Sense escala no hi ha botons, i no tres botons apagats amb un punt
          // a dins: un botó que no es pot prémer i un botó que no hi és diuen
          // la mateixa cosa, i el primer convida a prémer-lo.
          //
          // MENTRE ARRIBA, LA SEVA SILUETA. Aquí hi havia «Un segon…», i la
          // frase ocupa una línia mentre la graella n'ocupa dues de 56px: la
          // barra de baix creixia de cop just quan la mà ja hi era a sobre. I
          // quan la consulta fallava —o quan el barem no té cap motiu— la frase
          // es quedava per sempre dient que encara arribava alguna cosa; ara la
          // silueta només surt mentre de debò s'espera, i l'error el diu
          // l'avís de sota.
          values.isPending ? (
            <MotivesSkeleton />
          ) : null
        ) : (
          <div className="mt-6 grid grid-cols-2 gap-[9px]">
            {motives.map(({ clau, punts, wide }) => (
              // El botó de la casa, amb el contingut en dues línies: aquests són
              // els únics CTA de l'app que porten una xifra a sobre de
              // l'etiqueta, i el que ha de ser igual que la resta és l'alçada
              // mínima, el cantell quadrat i que creixin amb el text.
              <Button
                key={clau}
                className={`flex-col gap-1 ${wide ? 'col-span-2' : ''}`}
                disabled={picked.size === 0 || award.isPending}
                onClick={() => {
                  award.mutate({ userIds: [...picked], motivo: clau, punts })
                }}
              >
                <span className="display text-d-xs leading-tight">{`+${String(punts)}`}</span>
                <span className="text-sm font-bold">{t(`motive.${clau}`)}</span>
              </Button>
            ))}
          </div>
        )}

        {values.isError ? (
          <p role="alert" className="mt-4 text-md font-bold text-error [text-wrap:pretty]">
            {t('door.pointsUnavailable')}
          </p>
        ) : null}

        {award.isError ? (
          <p role="alert" className="mt-4 text-md font-bold text-error">
            {t(errorKey(award.error))}
            {done === 0 ? null : (
              <span className="mt-2 block text-fg [text-wrap:pretty]">
                {t('door.gaveSome', { count: done })}
              </span>
            )}
          </p>
        ) : null}
      </footer>
    </main>
  )
}

/**
 * Cinc files amb la forma de les de debò: el rodó de marcar, la cara, el nom i
 * l'escola. Les classes són les de la fila de dalt, copiades — una silueta que
 * s'assembla de lluny torna a moure-ho tot quan arriben les dades.
 */
function RosterSkeleton() {
  return (
    <Skeleton>
      {[0, 1, 2, 3, 4].map((i) => (
        <div
          key={i}
          className="flex min-h-[56px] items-center gap-4 border-b border-surface-4 px-[var(--ds-gutter)] py-5"
        >
          <SkeletonBar w="w-[26px]" h="h-[26px]" className="flex-none rounded-full" />
          <SkeletonBar w="w-[34px]" h="h-[34px]" className="flex-none rounded-round" />
          <div className="min-w-0 flex-1">
            <SkeletonBar w="w-[52%]" h="h-[15px]" />
            <SkeletonBar w="w-[30%]" h="h-[10px]" className="mt-[2px]" />
          </div>
        </div>
      ))}
    </Skeleton>
  )
}

/** Els quatre botons del barem, amb la seva alçada i la seva graella. */
function MotivesSkeleton() {
  return (
    <Skeleton className="mt-6 grid grid-cols-2 gap-[9px]">
      {[0, 1, 2, 3].map((i) => (
        <SkeletonBar key={i} w="w-full" h="h-[56px]" />
      ))}
    </Skeleton>
  )
}
