import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import { Plafo } from '@/features/badges/Plafo'
import { CATALOGUE, isEarned } from '@/features/badges/catalogue'
import { errorKey } from '@/lib/errors'
import { Skeleton, SkeletonBar } from '@/ui/Skeleton/Skeleton'

import { fetchMemberBadges, sociKeys } from './api'

/**
 * Les insígnies que ha guanyat, i només aquestes.
 *
 * LA DIFERÈNCIA AMB `BadgesScreen` NO ÉS DE MIDA, ÉS DE SENTIT. La graella del
 * teu perfil ensenya les deu targetes, també les que et falten, amb la condició
 * escrita a sota: és el mapa del que es pot fer aquí, i al gener molta gent
 * l'obrirà sense tenir-ne cap. Ensenyar-li a algú les que li falten a un altre
 * és una llista del que aquell altre no ha fet, que és una cosa ben diferent i
 * que ningú ha demanat. Aquí només hi surten les guanyades.
 *
 * Tampoc hi ha full de detall ni «qui més la té»: qui vulgui saber què vol dir
 * una insígnia la té explicada a la seva pròpia graella, amb la condició i el
 * recompte, i duplicar-ho aquí seria mantenir dues versions del mateix text.
 *
 * L'ESCALA ÉS LA DE `MemberNightsBlock` i no una comprovació sola. Amb un
 * `badges.data === undefined` per a tot, un 500 de `member_badges()` treia el
 * bloc de la pantalla i el soci llegia el mateix que si la persona no en
 * tingués cap: «encara no en té cap» és una frase que aquí no es podia
 * distingir de «no s'ha pogut llegir». El títol es dibuixa des del primer
 * moment perquè és el que fa que el que arribi no salti.
 */
export function MemberBadgesBlock({ userId }: { readonly userId: string }) {
  const { t } = useTranslation()

  const badges = useQuery({
    queryKey: sociKeys.badges(userId),
    queryFn: () => fetchMemberBadges(userId),
  })

  const earned = new Set((badges.data ?? []).map((r) => r.codi))
  const seves = CATALOGUE.filter((card) => isEarned(card, earned))

  if (badges.isPending) {
    return (
      <Skeleton>
        <SkeletonBar w="w-full" h="h-[240px]" />
      </Skeleton>
    )
  }

  if (badges.isError) {
    return (
      <section className="px-[var(--ds-gutter)] pt-9">
        <h2 className="eyebrow">{t('badges.title')}</h2>
        <p role="alert" className="mt-5 text-md font-bold text-error [text-wrap:pretty]">
          {t(errorKey(badges.error))}
        </p>
      </section>
    )
  }

  return (
    <Plafo title={t('badges.title')} count={String(seves.length)} cards={seves} earned={earned}>
      {seves.length === 0 ? (
        <p className="mt-5 text-lg leading-[1.4] [text-wrap:pretty]">{t('member.badges.empty')}</p>
      ) : null}
    </Plafo>
  )
}
