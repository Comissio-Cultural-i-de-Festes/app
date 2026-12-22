import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router'

import { brand } from '@/config/brand'
import { JuntaHeader } from '@/features/junta/JuntaHeader'
import { ShareCard } from '@/features/share/ShareCard'
import { formatDateLong, formatDayMonth, formatTime } from '@/i18n/format'
import { toLocale } from '@/i18n/locales'
import { type Card, loadCardImage } from '@/lib/cards'
import { errorKey } from '@/lib/errors'
import { DOOR_PHOTOS } from '@/lib/storage'
import { useSignedUrls } from '@/lib/useSignedUrls'

import { type Night, fetchNights, pathsOf, photoKeys, removeExitPhoto, shapeOf } from './api'

/**
 * Les teves nits, dues fotografies cada vegada.
 *
 * Tres casos, tots dibuixats, i la diferència entre ells és tota la pantalla:
 *
 *   both      el díptic. Una arribada i una sortida, i el buit entre elles.
 *   entryOnly l'escàner t'ha deixat entrar i no vas fer la teva. Encara hi ha
 *             temps.
 *   neither   la junta tenia la càmera de la porta apagada. Res a arreglar,
 *             així que no hi ha botó.
 *
 * El tercer és el que val la pena tractar amb cura. No hi ha res a tornar a
 * provar i ningú no ha fet res malament, així que no rep cap botó taronja ni
 * «torna-ho a provar»: un estat buit que ofereix una acció fa pensar que el
 * buit és culpa teva.
 */

const GUTTER = 'px-[var(--ds-gutter)]'

export function DiptychScreen() {
  const { t, i18n } = useTranslation()
  const locale = toLocale(i18n.language)
  const { eventId } = useParams()
  const queryClient = useQueryClient()

  const nights = useQuery({ queryKey: photoKeys.nights(), queryFn: fetchNights })
  const all = nights.data ?? []

  // Sense id al camí vol dir la nit més recent en què vas ser, que és el que
  // busca algú que arriba des del perfil.
  const night = eventId === undefined ? all[0] : all.find((n) => n.event_id === eventId)
  const others = all.filter((n) => n.event_id !== night?.event_id)

  const paths = pathsOf(all)
  const urls = useSignedUrls(DOOR_PHOTOS, paths)
  const url = (path: string | null) => (path === null ? null : (urls.data?.get(path) ?? null))

  const forget = useMutation({
    mutationFn: (id: string) => removeExitPhoto(id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: photoKeys.nights() })
    },
  })

  if (nights.isPending) {
    return (
      <Shell>
        <p className={`pt-10 text-fg-muted ${GUTTER}`}>{t('state.loading')}</p>
      </Shell>
    )
  }

  if (nights.isError) {
    return (
      <Shell>
        <p
          role="alert"
          className={`pt-10 text-md font-bold text-error [text-wrap:pretty] ${GUTTER}`}
        >
          {t(errorKey(nights.error))}
        </p>
      </Shell>
    )
  }

  if (night === undefined) {
    return (
      <Shell>
        <p className={`pt-10 text-md text-fg-secondary [text-wrap:pretty] ${GUTTER}`}>
          {t('diptych.noNights')}
        </p>
      </Shell>
    )
  }

  const shape = shapeOf(night)
  const starts = new Date(night.starts_at)
  const inAt = night.checked_in_at === null ? null : new Date(night.checked_in_at)
  const outAt = night.exit_photo_at === null ? null : new Date(night.exit_photo_at)
  const howLong = inAt === null || outAt === null ? null : span(inAt, outAt, t)

  return (
    <Shell>
      <div className={`pt-7 ${GUTTER}`}>
        <h2 className="display text-d-s [text-wrap:balance]">{night.titulo}</h2>
        <p className="mt-4 text-sm text-fg-muted [text-wrap:pretty]">
          {formatDateLong(starts, locale)}
          {howLong === null ? '' : ` · ${t('diptych.youWereThere', { long: howLong })}`}
        </p>
      </div>

      {shape === 'neither' ? (
        <section className={`pt-9 pb-4 ${GUTTER}`}>
          <h2 className="display text-d-sm [text-wrap:balance]">{t('diptych.neither.title')}</h2>
          <p className="mt-5 text-base text-fg-secondary [text-wrap:pretty]">
            {t('diptych.neither.body')}
          </p>
          <p className="mt-5 text-sm text-fg-muted [text-wrap:pretty]">
            {t('diptych.neither.nextTime')}
          </p>
        </section>
      ) : (
        <>
          <section className="pt-9">
            <div className={`flex gap-[3px] ${GUTTER}`}>
              <Half
                label={t('diptych.entry')}
                src={url(night.entry_photo_url)}
                time={inAt === null ? null : formatTime(inAt, locale)}
                missing={t('diptych.entryMissing')}
              />
              <Half
                label={t('diptych.exit')}
                src={url(night.exit_photo_url)}
                time={outAt === null ? null : formatTime(outAt, locale)}
                missing={t('diptych.exitMissing')}
                brand
              />
            </div>
            <p className={`mt-7 text-base text-fg-secondary [text-wrap:pretty] ${GUTTER}`}>
              {shape === 'both' ? t('diptych.worseOut') : t('diptych.stillTime')}
            </p>
          </section>

          <section className={`pt-9 ${GUTTER}`}>
            {night.exit_photo_url === null ? (
              <Link
                to={`/perfil/nits/${night.event_id}/camera`}
                state={{ from: 'diptych' }}
                className="flex min-h-[56px] w-full items-center justify-center bg-brand-cta px-8 py-7 text-lg font-bold text-on-brand no-underline [text-wrap:balance]"
              >
                {t('diptych.takeExit')}
              </Link>
            ) : null}

            {/* Només amb les dues meitats. Compartir-ne una no és un díptic, i els dibuixos
                ho diuen: «sense les dues, no hi ha díptic». */}
            {shape === 'both' ? (
              <div className="mb-8">
                <ShareCard
                  card={async (): Promise<Card> => ({
                    kind: 'diptych',
                    entry: await loadCardImage(url(night.entry_photo_url)),
                    exit: await loadCardImage(url(night.exit_photo_url)),
                    entryLabel: t('share.entryLabel'),
                    entryTime: inAt === null ? '' : formatTime(inAt, locale),
                    exitLabel: t('share.exitLabel'),
                    exitTime: outAt === null ? '' : formatTime(outAt, locale),
                    title: night.titulo,
                    subtitle: `${brand.name} · ${formatDayMonth(starts, locale)}`,
                    badge: howLong,
                  })}
                  name={[night.titulo, 'diptic']}
                />
              </div>
            ) : null}

            <p className="mt-5 border-l-[3px] border-brand-cta bg-surface-3 px-7 py-6 text-sm text-fg-secondary [text-wrap:pretty]">
              {t('diptych.nobodyElse')}
            </p>

            {night.exit_photo_url === null ? null : (
              <button
                type="button"
                disabled={forget.isPending}
                onClick={() => {
                  forget.mutate(night.event_id)
                }}
                className="mt-6 inline-flex min-h-[46px] items-center text-base font-bold text-[var(--ds-warning)] disabled:opacity-50"
              >
                {t('diptych.forgetExit')}
              </button>
            )}

            {forget.isError ? (
              <p role="alert" className="mt-4 text-md font-bold text-error [text-wrap:pretty]">
                {t(errorKey(forget.error))}
              </p>
            ) : null}
          </section>
        </>
      )}

      {others.length === 0 ? null : (
        <section className={`mt-10 border-t border-surface-5 pt-8 pb-10 ${GUTTER}`}>
          <h2 className="eyebrow text-fg-muted">{t('diptych.previous')}</h2>
          <ul className="mt-7">
            {others.map((other) => (
              <li key={other.event_id} className="border-b border-surface-4 last:border-b-0">
                <Link
                  to={`/perfil/nits/${other.event_id}`}
                  className="flex min-h-[64px] items-center gap-6 py-6 text-fg no-underline"
                >
                  <span aria-hidden="true" className="flex flex-none gap-[2px]">
                    <Chip src={url(other.entry_photo_url)} />
                    <Chip src={url(other.exit_photo_url)} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-base font-bold">{other.titulo}</span>
                    <span className="mt-2 block text-sm text-fg-muted">
                      {summary(other, locale, t)}
                    </span>
                  </span>
                  <span aria-hidden="true" className="flex-none text-lg text-fg-muted">
                    ›
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </Shell>
  )
}

function Shell({ children }: { readonly children: React.ReactNode }) {
  const { t } = useTranslation()
  return (
    <main className="with-tabbar min-h-dvh bg-app">
      <JuntaHeader viaHistory to="/perfil" label={t('nav.profile')} title={t('diptych.title')} />
      {children}
    </main>
  )
}

/** Una meitat. Un quadre discontinu on falta una fotografia, mai una
 *  imatge trencada. */
function Half({
  label,
  src,
  time,
  missing,
  brand = false,
}: {
  readonly label: string
  readonly src: string | null
  readonly time: string | null
  readonly missing: string
  readonly brand?: boolean
}) {
  return (
    <div className="min-w-0 flex-1">
      {src === null ? (
        <p className="grid h-[232px] place-items-center border-[1.5px] border-dashed border-surface-8 px-6 text-center text-sm font-semibold text-fg-muted [text-wrap:pretty]">
          {missing}
        </p>
      ) : (
        <div className="relative h-[232px]">
          <img src={src} alt={label} className="size-full bg-surface-3 object-cover" />
          <span
            className={`eyebrow absolute top-0 left-0 px-5 py-3 ${
              brand ? 'bg-brand-cta text-on-brand' : 'bg-[var(--ds-bg-over-photo)] text-on-brand'
            }`}
          >
            {label}
          </span>
        </div>
      )}
      <p className="display mt-4 text-2xl tabular-nums">{time ?? '—'}</p>
    </div>
  )
}

function Chip({ src }: { readonly src: string | null }) {
  return src === null ? (
    <span className="block h-[46px] w-[34px] border-[1.5px] border-dashed border-surface-7" />
  ) : (
    <img src={src} alt="" className="h-[46px] w-[34px] bg-surface-3 object-cover" />
  )
}

/** La `t` pròpia d'i18next, que amb exactOptionalPropertyTypes no es pot
 *  reduir a una signatura escrita a mà. */
type T = ReturnType<typeof useTranslation>['t']

/**
 * Una festa, com a màxim. Més llarg que això no és quant de temps hi va ser
 * algú.
 *
 * La pantalla només coneix dos moments: quan l'escàner et va deixar entrar, i
 * quan vas fer la teva fotografia. Són la mateixa nit si la vas fer de camí a
 * la sortida, i l'app t'ho diu explícitament: pots fer-la una quinzena més
 * tard. Així que el buit és una durada només quan plausiblement ho és, i si no,
 * la línia simplement no hi és. «Hi vas ser 1080 h» és pitjor que no dir res.
 */
const SAME_NIGHT_MS = 14 * 3_600_000

/** «4 h 31», que és una durada i no una lectura de rellotge. */
function span(from: Date, to: Date, t: T): string | null {
  const ms = to.getTime() - from.getTime()
  if (ms <= 0 || ms > SAME_NIGHT_MS) return null

  const minutes = Math.round(ms / 60_000)
  const hours = Math.floor(minutes / 60)
  return hours === 0
    ? t('diptych.minutes', { count: minutes })
    : t('diptych.hoursMinutes', {
        hours,
        // Amb zero davant perquè «4 h 07» no es llegeixi com a set de cap altra cosa.
        minutes: String(minutes % 60).padStart(2, '0'),
      })
}

function summary(night: Night, locale: ReturnType<typeof toLocale>, t: T): string {
  const day = formatDateLong(new Date(night.starts_at), locale)
  const shape = shapeOf(night)
  if (shape === 'neither') return `${day} · ${t('diptych.noPhotos')}`
  if (shape === 'entryOnly') return `${day} · ${t('diptych.entryOnly')}`

  const inAt =
    night.checked_in_at === null ? null : formatTime(new Date(night.checked_in_at), locale)
  const outAt =
    night.exit_photo_at === null ? null : formatTime(new Date(night.exit_photo_at), locale)
  return inAt === null || outAt === null ? day : `${day} · ${inAt} → ${outAt}`
}
