import type { TFunction } from 'i18next'

import { formatDayMonth, formatWeekdayLong } from '@/i18n/format'
import type { Locale } from '@/i18n/locales'
import type { EventRow } from '@/lib/schema'

import { eventTitle, titleIsHidden } from './title'

/** Una reunió tapada no és cap sorpresa: es diu «Reunió» i no «? ? ?». */
export function titolDe(event: Pick<EventRow, 'tipo' | 'titulo'>, t: TFunction): string {
  return event.tipo === 'reunio' && titleIsHidden(event.titulo)
    ? t('eventType.reunio')
    : eventTitle(event.titulo)
}

/** Quan se'n sabrà el tema. Fins llavors la base no deixa contestar. */
export function textDeTapada(
  event: Pick<EventRow, 'reveal_at'>,
  locale: Locale,
  t: TFunction,
): string {
  if (event.reveal_at === null) return t('meeting.laterUnknown')
  const quan = new Date(event.reveal_at)
  return t('meeting.later', {
    when: `${formatWeekdayLong(quan, locale)} ${formatDayMonth(quan, locale)}`,
  })
}
