import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import { formatDayMonth } from '@/i18n/format'
import { toLocale } from '@/i18n/locales'
import { Avatar } from '@/ui/Avatar/Avatar'
import { Sheet, SheetClose } from '@/ui/Sheet/Sheet'

import { type BadgeRow, badgeKeys, fetchHolders } from './api'
import type { BadgeCard } from './catalogue'

/**
 * Una insígnia, de prop.
 *
 * Dues coses que la graella no pot dir. La primera són els nivells: qui en
 * porta disset ha de veure que el cinc va caure a l'octubre, el deu al desembre
 * i quina activitat va fer caure cadascun — tres dates que a la targeta
 * petita no hi caben.
 *
 * La segona és quanta gent la té, i és la que fa que una insígnia sigui una
 * cosa compartida i no un adhesiu privat. Surt d'una funció i no de la taula:
 * `badges` només és llegible per un mateix, igual que `points_log`, i el
 * recompte viatja com viatja el rànquing.
 */

export function BadgeSheet({
  card,
  rows,
  attended,
  onClose,
}: {
  readonly card: BadgeCard
  /** Les files que aquesta persona té d'aquesta targeta. */
  readonly rows: readonly BadgeRow[]
  /** A quantes activitats ha anat, per al «en portes 17». */
  readonly attended: number | undefined
  readonly onClose: () => void
}) {
  const { t, i18n } = useTranslation()
  const locale = toLocale(i18n.resolvedLanguage)

  const holders = useQuery({ queryKey: badgeKeys.holders(), queryFn: fetchHolders })

  const earned = rows.length > 0
  const first = rows[0] ?? null
  const mine = holders.data?.find((h) => h.codi === card.codes[0]) ?? null

  return (
    <Sheet label={t(`badges.${card.key}.title`)} onClose={onClose}>
      <div className="flex justify-end">
        <SheetClose onClose={onClose} />
      </div>
      <div className="mt-4 flex items-center gap-7">
        <span
          aria-hidden="true"
          className={
            'grid size-[76px] flex-none place-items-center ' +
            (earned ? 'bg-on-brand text-brand-strong' : 'border border-surface-5 text-fg-muted')
          }
        >
          <card.Mark size={42} />
        </span>
        <div className="min-w-0">
          {earned ? (
            <p className="text-sm font-bold text-fg-secondary">{t('badges.earned')}</p>
          ) : null}
          <h2 className="display mt-2 text-d-sm [text-wrap:balance]">
            {t(`badges.${card.key}.title`)}
          </h2>
        </div>
      </div>
      <p className="mt-6 text-md-lo text-fg-secondary [text-wrap:pretty]">
        {t(`badges.${card.key}.about`)}
      </p>

      {card.levels === undefined ? (
        first === null ? null : (
          <div className="mt-7 border-t border-surface-5 pt-6">
            <p className="text-sm font-bold">{t(`badges.${card.key}.done`)}</p>
            <p className="mt-2 text-sm text-fg-muted [text-wrap:pretty]">
              <BadgeDate row={first} locale={locale} />
            </p>
          </div>
        )
      ) : (
        // Els tres nivells d'una sola insígnia. El pendent porta el número que
        // hi ha ara, que és l'única part que empeny — i empeny dient on ets, no
        // el que et falta.
        <ul className="mt-7">
          {card.levels.map((level, i) => {
            const code = card.codes[i]
            const row = rows.find((r) => r.codi === code) ?? null
            return (
              <li key={level} className="flex items-baseline gap-6 border-t border-surface-5 py-5">
                <span className="display tabular w-10 flex-none text-d-xs">{level}</span>
                <div className="min-w-0 text-sm text-fg-muted">
                  {row !== null ? (
                    <>
                      <p className="font-bold text-fg">{t('badges.earned')}</p>
                      <p className="mt-1 [text-wrap:pretty]">
                        <BadgeDate row={row} locale={locale} />
                      </p>
                    </>
                  ) : attended === undefined ? null : (
                    <p>{t('badges.soFar', { n: attended })}</p>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      )}

      {mine === null ? null : (
        <div className="mt-10 flex items-center gap-4">
          {(mine.cares ?? []).length === 0 ? null : (
            <span className="flex">
              {(mine.cares ?? []).map((src, i) => (
                <span
                  key={src}
                  className={
                    'box-content rounded-full border-2 border-surface-2 ' +
                    (i === 0 ? '' : '-ml-[9px]')
                  }
                >
                  <Avatar src={src} size={28} />
                </span>
              ))}
            </span>
          )}
          <p className="text-sm font-semibold text-fg-secondary">
            {t('badges.holders', { n: mine.quants, total: mine.total })}
          </p>
        </div>
      )}

      <p className="mt-6 text-sm-lo text-fg-muted-lo [text-wrap:pretty]">{t('badges.footer')}</p>
    </Sheet>
  )
}

function BadgeDate({
  row,
  locale,
}: {
  readonly row: BadgeRow
  readonly locale: ReturnType<typeof toLocale>
}) {
  // Sense acte associat només tenim la data de concessió.
  const date = row.starts_at ?? row.earned_at
  return (
    <>
      {row.titol === null ? null : `${row.titol} · `}
      <time dateTime={date}>{formatDayMonth(new Date(date), locale)}</time>
    </>
  )
}
