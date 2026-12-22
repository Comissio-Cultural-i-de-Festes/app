import { useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import { formatTime } from '@/i18n/format'
import { toLocale } from '@/i18n/locales'
import type { EventRow } from '@/lib/schema'

import { photoKeys } from './api'
import { dismissExitCard } from './exitCard'
import { useExitOffer } from './useExitOffer'
import { ButtonLink } from '@/ui/Button/Button'

/**
 * L'endemà al matí.
 *
 * El primer lloc on l'app demana res, i ho demana una sola vegada. Mai una
 * càmera que s'obre sola: els dibuixos són explícits, «una càmera que s'obre
 * sola a les onze del matí és una emboscada», així que és una targeta amb un
 * botó i una manera de dir que no.
 *
 * De quina nit és la cosa es calcula a partir del que el soci va fer de fet, no
 * del que hi ha al calendari: l'esdeveniment més recent al qual va ser fitxat,
 * dins de la finestra, sense cap fotografia pròpia encara.
 */

export function ExitPhotoCard({ event: candidate }: { readonly event: EventRow | null }) {
  const { t, i18n } = useTranslation()
  const locale = toLocale(i18n.language)
  const client = useQueryClient()

  // La decisió viu a `useExitOffer` perquè l'Inici l'ha de poder consultar
  // abans de renderitzar res: per damunt del hero només hi cap un avís.
  const offer = useExitOffer(candidate)

  if (offer === null) return null
  const { event, night } = offer
  const inAt = night.checked_in_at === null ? null : new Date(night.checked_in_at)

  return (
    <section className="mt-9 border border-surface-8 bg-surface-2 px-8 py-9">
      <p className="eyebrow text-brand-accent">{t('exitCard.eyebrow')}</p>
      <h2 className="display mt-5 text-d-sm [text-wrap:balance]">{t('exitCard.title')}</h2>
      <p className="mt-5 text-base text-fg-secondary [text-wrap:pretty]">
        {inAt === null
          ? t('exitCard.body', { titol: event.titulo })
          : t('exitCard.bodyWithTime', { titol: event.titulo, hora: formatTime(inAt, locale) })}
      </p>

      <ButtonLink className="mt-8" to={`/perfil/nits/${event.id}/camera`}>
        {t('diptych.takeExit')}
      </ButtonLink>

      <div className="mt-6 flex items-center justify-between gap-6">
        <button
          type="button"
          onClick={() => {
            dismissExitCard(event.id)
            void client.invalidateQueries({ queryKey: photoKeys.exitDismissed(event.id) })
          }}
          className="min-h-[44px] text-base font-bold text-fg-secondary"
        >
          {t('exitPhoto.notNow')}
        </button>
        <span className="text-sm-lo text-fg-muted [text-wrap:pretty]">
          {t('exitCard.closesTonight')}
        </span>
      </div>
    </section>
  )
}
