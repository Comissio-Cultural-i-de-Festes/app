import { zonedDayStart, zonedHour } from '@/i18n/format'

/**
 * Si el final s'ha de dir amb el dia, segons el calendari de la zona de l'associació. Una nit que
 * acaba abans de les 6 i dura menys de 12 h no el porta.
 */
const NIGHT_ENDS_BEFORE_HOUR = 6
const NIGHT_MAX_MS = 12 * 3_600_000

export function endsOnOtherDay(starts: Date, ends: Date): boolean {
  if (zonedDayStart(ends) <= zonedDayStart(starts)) return false
  const sameNight =
    zonedHour(ends) < NIGHT_ENDS_BEFORE_HOUR && ends.getTime() - starts.getTime() < NIGHT_MAX_MS
  return !sameNight
}
