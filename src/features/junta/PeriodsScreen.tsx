import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { fetchPeriods, rankingKeys } from '@/features/ranking/api'
import { APP_TIME_ZONE } from '@/i18n/format'
import { errorKey } from '@/lib/errors'
import { Skeleton, SkeletonBar } from '@/ui/Skeleton/Skeleton'

import { chainFromPeriods, periodsFromChain, savePeriods } from './configApi'
import { Field, INPUT } from './formBits'
import { JuntaHeader } from './JuntaHeader'

/**
 * Quan comença cada terme.
 *
 * S'edita com una cadena i no com quatre files amb dues dates cadascuna, perquè
 * el final d'un terme ÉS l'inici del següent, i tenir dos camps per a una data
 * és com s'escriu un forat o una superposició. Una superposició compta els
 * mateixos punts en dos termes; un forat els fa desaparèixer de tots els
 * termes mentre continuen al total del curs, que és el pitjor dels dos perquè
 * no sembla que res estigui trencat.
 *
 * La migració 24 refusa les dues coses. Aquesta és la meitat que fa que ningú
 * hagi de descobrir el rebuig.
 */
function PeriodsBlock() {
  const { t } = useTranslation()
  const client = useQueryClient()
  const [edits, setEdits] = useState<string[] | null>(null)
  const [saved, setSaved] = useState(false)

  const periods = useQuery({ queryKey: rankingKeys.periods(), queryFn: fetchPeriods })
  const rows = periods.data ?? []
  const trams = rows.filter((p) => p.mena === 'tram').sort((a, b) => a.ordre - b.ordre)
  const chain = edits ?? chainFromPeriods(rows, APP_TIME_ZONE)

  // La contigüitat és gratis en editar una cadena: una sola data fa les dues
  // feines. El que queda és que avancin i que cap no estigui buida.
  const ordered = chain.every((d, i) => d !== '' && (i === 0 || d > (chain[i - 1] ?? '')))

  const save = useMutation({
    mutationFn: async () => {
      const next = periodsFromChain(rows, chain, APP_TIME_ZONE)
      if (next === null) throw new Error('chain')
      await savePeriods(next)
    },
    onSuccess: async () => {
      setEdits(null)
      setSaved(true)
      // El rànquing guarda això durant mitja hora, així que sense això les fitxes
      // de dalt de la classificació de tothom mantenen el calendari antic fins
      // que tanquen l'app, inclosa la persona que acaba de canviar-lo.
      await client.invalidateQueries({ queryKey: rankingKeys.periods() })
      await client.invalidateQueries({ queryKey: ['ranking'] })
    },
  })

  if (periods.isPending) return <PeriodsSkeleton />
  if (periods.isError) {
    return (
      <p role="alert" className="text-md font-bold text-error [text-wrap:pretty]">
        {t(errorKey(periods.error))}
      </p>
    )
  }
  if (trams.length === 0) {
    return (
      <p className="text-md text-fg-muted [text-wrap:pretty]">{t('junta.config.periods.none')}</p>
    )
  }

  return (
    <>
      <p className="pb-8 text-md text-fg-secondary [text-wrap:pretty]">
        {t('junta.config.periods.lede')}
      </p>

      {chain.map((day, index) => {
        const tram = trams[index]
        const label =
          tram === undefined
            ? t('junta.config.periods.ends')
            : t(index === 0 ? 'junta.config.periods.startsCourse' : 'junta.config.periods.starts', {
                // El nom propi de la fitxa quan n'hi ha, i la seva traducció quan no n'hi
                // ha: el mateix recurs de reserva que usa el rànquing.
                label: t(`ranking.period.${tram.codi}`, {
                  defaultValue: tram.etiqueta ?? tram.codi,
                }),
              })
        return (
          <Field key={tram?.codi ?? 'fi'} label={label}>
            <input
              type="date"
              value={day}
              onChange={(e) => {
                setSaved(false)
                setEdits(chain.map((d, i) => (i === index ? e.target.value : d)))
              }}
              className={INPUT}
              // `Field` anomena el GRUP, no el control de dins, així que sense això les
              // quatre dates s'anunciarien sense cap nom. El mateix text que
              // l'etiqueta visible, com ho fa ScaleScreen.
              aria-label={label}
            />
          </Field>
        )
      })}

      {ordered ? null : (
        <p
          role="alert"
          className="pb-6 text-md font-bold text-[var(--ds-warning)] [text-wrap:pretty]"
        >
          {t('junta.config.periods.outOfOrder')}
        </p>
      )}

      {save.isError ? (
        <p role="alert" className="pb-6 text-md font-bold text-error [text-wrap:pretty]">
          {t(errorKey(save.error))}
        </p>
      ) : null}

      <button
        type="button"
        disabled={!ordered || edits === null || save.isPending}
        onClick={() => {
          save.mutate()
        }}
        className="min-h-[52px] w-full bg-brand-cta px-8 text-lg font-bold text-on-brand [text-wrap:balance] disabled:opacity-50"
      >
        {save.isPending ? t('state.updating') : t('actions.save')}
      </button>

      {saved && edits === null ? (
        <p role="status" className="pt-5 text-md font-bold text-success">
          {t('junta.config.saved')}
        </p>
      ) : null}
    </>
  )
}

const GUTTER = 'px-[var(--ds-gutter)]'

export function PeriodsScreen() {
  const { t } = useTranslation()
  return (
    <main className="min-h-dvh bg-app pb-[calc(var(--ds-safe-bottom)+32px)]">
      <JuntaHeader
        viaHistory
        to="/junta"
        label={t('junta.back')}
        title={t('junta.config.periods.title')}
        className="lg:hidden"
      />
      <div className={`pt-8 ${GUTTER}`}>
        <PeriodsBlock />
      </div>
    </main>
  )
}

/** L'etiqueta i el camp de data, un per tram; no és una llista, és un formulari. */
function PeriodsSkeleton() {
  return (
    <Skeleton>
      <SkeletonBar w="w-[85%]" h="h-[14px]" className="mb-8" />
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="pb-9">
          <SkeletonBar w="w-[52%]" h="h-[10px]" />
          <SkeletonBar w="w-full" h="h-[50px]" className="mt-4" />
        </div>
      ))}
    </Skeleton>
  )
}
