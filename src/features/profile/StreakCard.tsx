import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useUserId } from '@/features/session/useUserId'
import { Notice } from '@/ui/Notice/Notice'

import { fetchStreak, profileScreenKeys } from './api'
import { ackStreakBreak, streakShape } from './streak'

/** A la trencada: gris i no vermell, i un botó que el tanca per sempre. */

const NOTE = 'mt-4 text-sm-lo text-fg-muted-lo [text-wrap:pretty]'

export function StreakCard() {
  const { t } = useTranslation()
  const userId = useUserId()
  const [acked, setAcked] = useState(false)

  const streak = useQuery({
    queryKey: profileScreenKeys.streak(userId),
    queryFn: fetchStreak,
  })

  // Sense dades no hi ha bloc. Un esquelet aquí seria una caixa buida entre
  // dues seccions que ja tenen contingut, i la ratxa no és el que la gent ve a
  // veure al perfil.
  if (streak.data === undefined) return null

  const { actual, millor, perduda, trencada_el } = streak.data
  const shape = acked ? 'cap' : streakShape(streak.data)

  // Un zero no surt. «Cap ratxa en marxa» era el número més gran del perfil per a
  // gairebé tothom gairebé sempre, i no diu res que algú vulgui saber.
  if (actual === 0 && shape !== 'trencada') return null

  // A qui l’acaba de trencar no se li diu «en marxa».
  const sub =
    actual === 0
      ? millor > 0
        ? t('streak.bestOnly', { best: millor })
        : null
      : actual === millor
        ? t('streak.best')
        : t('streak.going', { best: millor })

  return (
    <section className="pt-6 px-[var(--ds-gutter)]">
      <h2 className="eyebrow text-fg">{t('streak.title')}</h2>

      {shape === 'trencada' && trencada_el !== null ? (
        <Notice as="div" className="mt-6">
          <p className="text-base font-bold [text-wrap:pretty]">
            {t('streak.broken.title', { n: perduda })}
          </p>
          <p className="mt-3 text-sm text-fg-muted [text-wrap:pretty]">
            {t('streak.broken.body', { n: perduda })}
          </p>
          <button
            type="button"
            onClick={() => {
              ackStreakBreak(trencada_el)
              setAcked(true)
            }}
            className="mt-4 min-h-[44px] text-md font-bold text-brand-label"
          >
            {t('streak.broken.ok')}
          </button>
        </Notice>
      ) : null}

      <div className="flex items-center gap-7 border-b border-surface-4 pt-6 pb-7">
        <p className={'display tabular text-d-lg ' + (actual === 0 ? 'text-fg-faint' : '')}>
          {String(actual)}
        </p>
        <div className="min-w-0 flex-1">
          <p className="text-base font-bold [text-wrap:pretty]">
            {actual === 0 ? t('streak.none.label') : t('streak.label', { count: actual })}
          </p>
          {sub === null ? null : (
            <p className="mt-[3px] text-sm-lo text-fg-muted-lo [text-wrap:pretty]">{sub}</p>
          )}
        </div>
      </div>

      {/* La regla que fa que això no renyi ningú, escrita a la pantalla i no
          només a la migració: una activitat on la comi et va dir que no, no
          compta ni a favor ni en contra. */}
      <p className={NOTE}>{t('streak.note')}</p>
    </section>
  )
}
