import type { TFunction } from 'i18next'

import { formatDateLong, formatTime } from '@/i18n/format'
import type { Locale } from '@/i18n/locales'

import { endsOnOtherDay } from './interval'

/**
 * Compartida per la fitxa i la vista prèvia. Dues cadenes, perquè la preposició canvia entre dia i
 * hora.
 */
export function whenText(starts: Date, ends: Date | null, locale: Locale, t: TFunction): string {
  const from = formatDateLong(starts, locale)
  if (ends === null) return from
  if (endsOnOtherDay(starts, ends)) {
    return t('event.facts.untilDay', { from, to: formatDateLong(ends, locale) })
  }
  return t('event.facts.until', { from, to: formatTime(ends, locale) })
}
