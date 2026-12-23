import { useQuery } from '@tanstack/react-query'
import { use, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { InviteCodeSheet } from '@/features/session/InviteCodeSheet'
import { BandaObertaContext } from '@/features/session/pendingState'
import { storedUser } from '@/features/session/storedSession'
import { useMyProfile } from '@/features/session/useMyProfile'
import { useUserId } from '@/features/session/useUserId'
import type { Escola } from '@/lib/model'
import { useAvailability } from '@/lib/useAvailability'
import { Button } from '@/ui/Button/Button'
import { Nota } from '@/ui/Nota/Nota'
import { Skeleton, SkeletonBar } from '@/ui/Skeleton/Skeleton'

import { QrCard } from './QrCard'
import { qrQuery, readCachedToken } from './api'

/** Només per la llargada: no es veu ni es llegeix. */
const NOM_CORRENT = 'Nom Cognom'

/** La targeta blanca, la mateixa mida, mentre el codi arriba. */
function QrSkeleton() {
  return (
    <Skeleton className="flex w-full max-w-[340px] flex-col items-center [&_.animate-pulse]:animate-none">
      <div className="flex w-full flex-col items-center bg-surface-2 pb-9">
        <SkeletonBar w="w-full" h="aspect-square" />
        <SkeletonBar w="w-[55%]" h="h-[24px]" />
        <SkeletonBar w="w-[38%]" h="h-[12px]" className="mt-3" />
      </div>
      <SkeletonBar w="w-[180px]" h="h-[30px]" className="mt-[22px] rounded-md" />
    </Skeleton>
  )
}

export function QrScreen() {
  const { t } = useTranslation()
  const userId = useUserId()
  const { data: profile, isLoading: esperantNom } = useMyProfile()
  const [asking, setAsking] = useState(false)
  const bandaOberta = use(BandaObertaContext)

  // Un perfil no actiu no té token i es diu abans de demanar-lo. Només amb el perfil
  // carregat: sense xarxa mana el token desat.
  const inactive = profile !== undefined && profile !== null && profile.estat !== 'actiu'

  const token = useQuery({
    ...qrQuery(userId),
    enabled: !inactive,
    initialData: () => readCachedToken(userId) ?? undefined,
  })
  const view = useAvailability(token)
  // Si l'emmagatzematge ha rebutjat l'escriptura, el passi no queda desat.
  const saved = token.data !== undefined && readCachedToken(userId) === token.data

  // Que la pantalla no s'apagui mentre s'ensenya el codi a la cua.
  useEffect(() => {
    let lock: WakeLockSentinel | null = null
    let cancelled = false

    void navigator.wakeLock?.request('screen').then(
      (sentinel) => {
        if (cancelled) void sentinel.release()
        else lock = sentinel
      },
      () => {
        /* denegat, o la pestanya no és visible. Res no en depèn. */
      },
    )

    return () => {
      cancelled = true
      void lock?.release()
    }
  }, [])

  const subtitle = [
    profile?.escola === null || profile?.escola === undefined
      ? null
      : t(`escolaShort.${profile.escola satisfies Escola}`),
    profile?.curs === null || profile?.curs === undefined
      ? null
      : t(`onboarding.year.${String(profile.curs)}`),
  ]
    .filter((part): part is string => part !== null)
    .join(' · ')

  // La sortida (codi d'invitació) es repeteix aquí. El requadre manté la forma.
  if (inactive) {
    const pending = profile?.estat === 'pendent'

    return (
      <main className="with-tabbar flex min-h-dvh flex-col items-center bg-app px-[var(--ds-gutter)] pt-[calc(var(--ds-safe-top-min)+28px)]">
        {/* El centrat no pot anar al `main`: el full `fixed` heretaria el `text-align`. */}
        <div className="w-full text-center">
          <h1 className="display text-d-md [text-wrap:balance]">{t('qr.notYet.heading')}</h1>
          <p className="mt-6 text-md text-fg-muted [text-wrap:pretty]">{t('qr.notYet.lead')}</p>

          <div className="mx-auto mt-10 grid aspect-square w-full max-w-[260px] place-items-center border-[3px] border-dashed border-fg p-8">
            <div>
              <p className="display text-d-md text-brand-icon [text-wrap:balance] [:root[data-tema=nit]_&]:text-fg">
                {t('qr.notYet.title')}
              </p>
              <p className="mt-5 text-md leading-[1.4] [text-wrap:pretty]">
                {pending ? t('qr.notYet.pending') : t('qr.notYet.left')}
              </p>
            </div>
          </div>

          {/* Només per a pendents: qui ha plegat ho ha de parlar amb la junta. */}
          {pending && !bandaOberta ? (
            <Button variant="secondary" className="mt-12" onClick={() => setAsking(true)}>
              {t('pending.haveCode')}
            </Button>
          ) : null}
        </div>

        {asking ? (
          <InviteCodeSheet
            onClose={() => {
              setAsking(false)
            }}
          />
        ) : null}
      </main>
    )
  }

  return (
    <main className="with-tabbar flex min-h-dvh flex-col items-center justify-center gap-7 bg-app px-[var(--ds-gutter)] pt-[calc(var(--ds-safe-top-min)+12px)]">
      <h1 className="sr-only">{t('qr.notYet.heading')}</h1>
      {token.data === undefined ? (
        view.unavailable ? (
          // `view` i no `isError`: sense xarxa la consulta es pausa i la targeta
          // quedava grisa per sempre.
          <Nota
            alerta
            titol={t('qr.unavailable')}
            accio={
              <Button variant="secondary" onClick={view.retry}>
                {t('actions.retry')}
              </Button>
            }
          >
            {t('qr.fallback')}
          </Nota>
        ) : (
          <QrSkeleton />
        )
      ) : (
        <QrCard
          token={token.data}
          name={profile?.nombre ?? storedUser()?.name ?? ''}
          subtitle={subtitle}
          reserva={esperantNom ? (storedUser()?.name ?? NOM_CORRENT) : undefined}
        >
          <p className="max-w-[330px] text-center text-md [text-wrap:pretty]">{t('qr.howTo')}</p>
          {saved ? (
            <p className="-mt-4 max-w-[330px] text-center text-sm text-fg-muted [text-wrap:pretty]">
              {t('qr.offlineOk')}
            </p>
          ) : (
            <div className="-mt-4 max-w-[330px] space-y-3 text-center text-sm text-fg-secondary [text-wrap:pretty]">
              <p>{t('qr.offlineUnavailable')}</p>
              <p>{t('qr.fallback')}</p>
            </div>
          )}
        </QrCard>
      )}
    </main>
  )
}
