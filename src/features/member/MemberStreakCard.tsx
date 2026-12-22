import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import { errorKey } from '@/lib/errors'

import { fetchMemberStreak, sociKeys } from './api'

/**
 * La ratxa d'una altra persona.
 *
 * DOS ESTATS I NO QUATRE, i és l'única diferència de debò amb `StreakCard`. Al
 * teu perfil n'hi ha quatre perquè un d'ells —«trencada»— és un avís que
 * arriba una vegada, es llegeix i marxa: està escrit per consolar qui en
 * portava nou i s'ha posat malalt. Aquell avís no és per a ningú més. Dir-li a
 * un tercer «la seva ratxa s'ha quedat a 9» és xafarderia, i el botó
 * d'«Entesos» seria tancar un avís que no és seu. El que queda és el número i
 * la millor marca, que és el que la gent ve a mirar.
 *
 * TRES SORTIDES BUIDES I NO UNA, que era el forat de la primera versió. Un
 * `streak.data == null` sol aplega «encara no ha arribat», «ha petat» i «ja no
 * és sòcia», i les tres desapareixien igual: si `member_streak` feia 500, el
 * bloc no hi era i el que es llegia era «no té ratxa». Dir un número que no
 * s'ha pogut llegir és pitjor que dir que no s'ha pogut llegir.
 *
 * Amb `null` de debò —la funció el torna quan la persona ja no és sòcia— sí que
 * no hi ha bloc: la capçalera de la pantalla ja ho ha dit una vegada.
 */
export function MemberStreakCard({ userId }: { readonly userId: string }) {
  const { t } = useTranslation()

  const streak = useQuery({
    queryKey: sociKeys.streak(userId),
    queryFn: () => fetchMemberStreak(userId),
  })

  // Sense esquelet: gairebé sempre és que no n'hi ha, i una silueta que després
  // s'esfuma és un salt per no res.
  if (streak.isPending) return null

  if (streak.isError) {
    return (
      <section className="px-[var(--ds-gutter)] pt-6">
        <h2 className="eyebrow text-fg-muted">{t('streak.title')}</h2>
        <p role="alert" className="py-8 text-md font-bold text-error [text-wrap:pretty]">
          {t(errorKey(streak.error))}
        </p>
      </section>
    )
  }

  // Un zero no surt, com al perfil propi: la ratxa d'un altre que s'ha acabat no és
  // cosa de ningú més.
  if (streak.data === null || streak.data.actual === 0) return null

  const { actual, millor } = streak.data

  return (
    <section className="px-[var(--ds-gutter)] pt-9">
      <h2 className="eyebrow">{t('streak.title')}</h2>
      <div className="flex items-center gap-7 pt-5">
        <p className="display tabular text-d-lg">{String(actual)}</p>
        <div className="min-w-0 flex-1">
          <p className="text-lg font-bold [text-wrap:pretty]">
            {t('streak.label', { count: actual })}
          </p>
          <p className="mt-1 text-base text-fg-muted [text-wrap:pretty]">
            {actual === millor
              ? t('member.streak.bestNow')
              : t('member.streak.best', { best: millor })}
          </p>
        </div>
      </div>
    </section>
  )
}
