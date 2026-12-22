import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { JuntaHeader } from '@/features/junta/JuntaHeader'
import { fetchAttendedCount, profileScreenKeys } from '@/features/profile/api'
import { useUserId } from '@/features/session/useUserId'
import { errorKey } from '@/lib/errors'
import { Nota } from '@/ui/Nota/Nota'
import { Button } from '@/ui/Button/Button'
import { Skeleton, SkeletonBar } from '@/ui/Skeleton/Skeleton'

import { badgeKeys, fetchMyBadges } from './api'
import { type BadgeCard, CATALOGUE, hintOf, isEarned, TOTAL_CARDS } from './catalogue'
import { BadgeSheet } from './BadgeSheet'
import { Falten, Plafo } from './Plafo'

/**
 * Les deu, totes a la vista.
 *
 * ES VEUEN ELS QUE FALTEN, i porten la condició escrita en comptes d'un
 * cadenat. La graella sencera és el mapa del que es pot fer aquí, i al gener
 * molta gent l'obrirà sense tenir-ne cap: aquella pantalla ha de dir que és el
 * punt de partida de tothom, no que vas tard.
 *
 * Els nous no es celebren aquí sinó al perfil, que és on s'enganxen.
 *
 * Cap compta enrere i cap caduca. Una insígnia guanyada no es retira mai, ni
 * quan les condicions deixen de complir-se — això ho garanteix la base — i aquí
 * no hi ha res que ho pugui desdir.
 */

const GUTTER = 'px-[var(--ds-gutter)]'

export function BadgesScreen() {
  const { t } = useTranslation()
  const userId = useUserId()
  const [open, setOpen] = useState<BadgeCard | null>(null)

  const badges = useQuery({ queryKey: badgeKeys.mine(userId), queryFn: fetchMyBadges })
  const attended = useQuery({
    queryKey: profileScreenKeys.attended(userId),
    queryFn: () => fetchAttendedCount(userId),
  })

  const rows = badges.data ?? []
  const earned = new Set(rows.map((r) => r.codi))
  const have = CATALOGUE.filter((c) => isEarned(c, earned))
  const missing = CATALOGUE.filter((c) => !isEarned(c, earned))

  return (
    <main className="with-tabbar min-h-dvh bg-app">
      <JuntaHeader viaHistory to="/perfil" label={t('nav.profile')} title={t('badges.title')} />

      {badges.isPending ? (
        <Skeleton>
          <SkeletonBar w="w-full" h="h-[380px]" />
          <div className={`space-y-7 pt-10 ${GUTTER}`}>
            {[0, 1, 2].map((i) => (
              <SkeletonBar key={i} w="w-[70%]" h="h-[44px]" />
            ))}
          </div>
        </Skeleton>
      ) : badges.isError ? (
        <div className="px-[12px] pt-10">
          <Nota
            alerta
            titol={t(errorKey(badges.error))}
            accio={
              <Button variant="secondary" onClick={() => void badges.refetch()}>
                {t('actions.retry')}
              </Button>
            }
          />
        </div>
      ) : (
        <>
          <Plafo
            title={t('badges.mine')}
            count={t('badges.count', { n: have.length, total: TOTAL_CARDS })}
            cards={have}
            earned={earned}
            onOpen={setOpen}
          >
            <p className="mt-8 text-lg leading-[1.4] [text-wrap:pretty]">
              {have.length === 0 ? t('badges.leadEmpty') : t('badges.lead')}
            </p>
          </Plafo>
          {missing.length === 0 ? null : (
            <section className={`pt-10 ${GUTTER}`}>
              <h2 className="display text-d-s">{t('badges.missing')}</h2>
              <p className="mt-3 mb-5 text-base text-fg-muted">{t('badges.missingSub')}</p>
              <Falten
                cards={missing}
                earned={earned}
                hint={(card) => hintOf(card, attended.data, t)}
                onOpen={setOpen}
              />
            </section>
          )}
          <p className={`pt-9 pb-8 text-base text-fg-muted [text-wrap:pretty] ${GUTTER}`}>
            {t('badges.footer')}
          </p>
        </>
      )}

      {open === null ? null : (
        <BadgeSheet
          card={open}
          rows={rows.filter((r) => open.codes.some((c) => c === r.codi))}
          attended={attended.data}
          onClose={() => {
            setOpen(null)
          }}
        />
      )}
    </main>
  )
}
