import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import { formatTime } from '@/i18n/format'
import { toLocale } from '@/i18n/locales'
import { DOOR_PHOTOS } from '@/lib/storage'
import { useSignedUrls } from '@/lib/useSignedUrls'

import { fetchNights, pathsOf, photoKeys } from './api'
import { ButtonLink } from '@/ui/Button/Button'
import { NavRow } from '@/ui/Row/Row'

/**
 * A diferència de la targeta de l'Inici, es queda per sempre. No surt si no vas fitxar.
 */

const GUTTER = 'px-[var(--ds-gutter)]'

export function MyNightBlock({ eventId }: { readonly eventId: string }) {
  const { t, i18n } = useTranslation()
  const locale = toLocale(i18n.language)

  const nights = useQuery({ queryKey: photoKeys.nights(), queryFn: fetchNights })
  const night = nights.data?.find((n) => n.event_id === eventId)

  const paths = night === undefined ? [] : pathsOf([night])
  const urls = useSignedUrls(DOOR_PHOTOS, paths)

  if (night === undefined) return null

  const entry = night.entry_photo_url
  const exit = night.exit_photo_url
  const inAt = night.checked_in_at === null ? null : new Date(night.checked_in_at)
  const outAt = night.exit_photo_at === null ? null : new Date(night.exit_photo_at)

  return (
    <section className={`pt-12 ${GUTTER}`}>
      <h2 className="eyebrow text-fg">{t('diptych.yourNight')}</h2>

      <div className="mt-7 flex gap-6">
        <Pane
          src={entry === null ? null : (urls.data?.get(entry) ?? null)}
          label={
            inAt === null
              ? t('diptych.entry')
              : `${t('diptych.entry')} · ${formatTime(inAt, locale)}`
          }
          missing={t('diptych.entryMissing')}
          alt={t('diptych.entry')}
        />
        <Pane
          src={exit === null ? null : (urls.data?.get(exit) ?? null)}
          label={
            outAt === null
              ? `${t('diptych.exit')} · ${t('diptych.pending')}`
              : `${t('diptych.exit')} · ${formatTime(outAt, locale)}`
          }
          missing={t('diptych.exitMissing')}
          alt={t('diptych.exit')}
        />
      </div>

      {exit === null ? (
        <>
          <ButtonLink className="mt-8" to={`/perfil/nits/${eventId}/camera`}>
            {t('diptych.takeExit')}
          </ButtonLink>
          <p className="mt-5 text-sm text-fg-muted [text-wrap:pretty]">{t('diptych.stillTime')}</p>
        </>
      ) : (
        <NavRow to={`/perfil/nits/${eventId}`} title={t('diptych.seeIt')} className="mt-5" />
      )}
    </section>
  )
}

function Pane({
  src,
  label,
  missing,
  alt,
}: {
  readonly src: string | null
  readonly label: string
  readonly missing: string
  readonly alt: string
}) {
  return (
    <div className="min-w-0 flex-1">
      {src === null ? (
        <p className="grid h-[150px] place-items-center border-[1.5px] border-dashed border-surface-8 px-6 text-center text-sm font-semibold text-fg-muted [text-wrap:pretty]">
          {missing}
        </p>
      ) : (
        <img src={src} alt={alt} className="h-[150px] w-full bg-surface-3 object-cover" />
      )}
      <p className="mt-3 text-md font-semibold text-fg-muted">{label}</p>
    </div>
  )
}
