import { useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { InviteCodeSheet } from '@/features/session/InviteCodeSheet'
import { useMyProfile } from '@/features/session/useMyProfile'
import { useUserId } from '@/features/session/useUserId'
import type { Escola } from '@/lib/model'
import { useAvailability } from '@/lib/useAvailability'
import { Button } from '@/ui/Button/Button'
import { Nota } from '@/ui/Nota/Nota'
import { Skeleton, SkeletonBar } from '@/ui/Skeleton/Skeleton'

import { QrCard } from './QrCard'
import { qrQuery, readCachedToken } from './api'

/**
 * La passada de la porta.
 *
 * Menys és tot el disseny aquí: un codi gran, un nom gran a sota i res que
 * competeixi amb cap dels dos. Algú el té aixecat en una cua, de nit, davant
 * d'una persona a qui encara en queden noranta per escanejar. La targeta en si
 * viu a `QrCard`.
 */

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
  const { data: profile } = useMyProfile()
  const [asking, setAsking] = useState(false)

  // Un perfil que no està actiu no té token de porta i no en pot obtenir cap: la
  // porta el rebutjaria igualment. Es coneix ABANS de la petició, perquè la
  // pantalla digui la veritat en lloc de preguntar al servidor una cosa la
  // resposta NULL de la qual és indistingible d'una petició que no ha arribat.
  //
  // Només quan el perfil s'ha carregat de debò. Fora de línia no s'ha carregat,
  // i fora de línia és exactament quan el token desat ha de guanyar.
  const inactive = profile !== undefined && profile !== null && profile.estat !== 'actiu'

  const token = useQuery({
    ...qrQuery(userId),
    enabled: !inactive,
    initialData: () => readCachedToken(userId) ?? undefined,
  })
  const view = useAvailability(token)
  // La consulta pot tenir ja el passi del servidor quan l'emmagatzematge rebutja
  // l'escriptura. Compara una lectura per a aquest compte, també després d'una
  // rotació.
  const saved = token.data !== undefined && readCachedToken(userId) === token.data

  // Evita que la pantalla s'enfosqueixi mentre es mostra. No hi ha manera de pujar
  // la brillantor des d'una pàgina web (la línia de sota demana a la persona que
  // ho faci), però sí de fer que el mòbil no decideixi, trenta segons dins d'una
  // cua, que ningú no el mira.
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

  // La banda de dalt diu l'estat; això diu la conseqüència. Són dues meitats
  // de la mateixa frase i per això la sortida —el codi d'invitació— surt als
  // dos llocs: qui arriba aquí buscant el QR no ha de tornar amunt a buscar-la.
  //
  // El quadre discontinu manté la forma de la pantalla: un buit centrat sense
  // res es llegeix com una targeta que no ha acabat de carregar, que és
  // exactament el dubte que aquí no toca.
  if (inactive) {
    const pending = profile?.estat === 'pendent'

    return (
      <main className="with-tabbar flex min-h-dvh flex-col items-center bg-app px-[var(--ds-gutter)] pt-[calc(var(--ds-safe-top-min)+28px)]">
        {/* El centrat va aquí i no al `main`: el full és `fixed` però continua
            sent descendent al DOM, i `text-align` s'hereta —amb el centrat a
            dalt, l'etiqueta i el camp del codi sortien centrats. */}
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

          {/* Només per a qui està pendent. A algú que ha plegat, un codi
              d'invitació no li resol res: aquella conversa és amb la junta i
              no amb un camp de text. */}
          {pending ? (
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
          // Darrere hi ha cua física. Un carreró sense sortida aquí és
          // l'única pantalla de l'app on quedar-se encallat té gent esperant,
          // així que diu les dues sortides que hi ha: tornar-ho a provar, i
          // que l'alta manual existeix precisament per això.
          //
          // `view` i no `isError`: sense xarxa la consulta es posa en pausa en
          // lloc de fallar, i qui obria el QR per primer cop sota terra veia
          // la targeta grisa per sempre.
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
        <QrCard token={token.data} name={profile?.nombre ?? ''} subtitle={subtitle}>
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
