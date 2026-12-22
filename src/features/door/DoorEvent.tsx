import { useQuery } from '@tanstack/react-query'
import { type ReactNode, useContext, useState } from 'react'
import { Link } from 'react-router'
import { useTranslation } from 'react-i18next'

import { eventKeys, fetchEvent } from '@/features/event/api'
import { eventTitle } from '@/features/event/title'
import { portesRecordades } from '@/features/junta/portesRecordades'
import { UserIdContext } from '@/features/session/context'
import { formatDateTime, formatTime, formatWeekdayLong } from '@/i18n/format'
import { toLocale } from '@/i18n/locales'
import { isPermanent } from '@/lib/db'
import type { EventRow } from '@/lib/schema'
import { useStalled } from '@/lib/useAvailability'
import { useOnline } from '@/lib/useOnline'
import { useNit } from '@/ui/nit'

export interface DoorIdentity extends Pick<EventRow, 'titulo' | 'starts_at'> {
  readonly savedAt: number | null
  readonly priceCents: number | null
}

/**
 * Quant s'espera el servidor abans d'obrir amb la porta desada en aquest mòbil.
 *
 * Molt menys que els deu segons de la resta de l'app: aquí hi ha cua, i el que
 * es pot ensenyar mentrestant —el títol i l'hora de l'últim cop— ja serveix per
 * escanejar. Una wifi que contesta, encara que vagi lenta, hi arriba abans.
 */
export const DOOR_PATIENCE_MS = 4_000

/**
 * Mount operational controls only after the current route has a known identity.
 *
 * UN REFRESC QUE FALLA NO TANCA LA PORTA. Abans el tancava: amb una wifi que no
 * contesta, als vint-i-pocs segons d'esgotar els reintents desapareixien la
 * càmera, l'últim veredicte i el «Desfés», amb les dades de l'esdeveniment
 * encara a la memòria. Saber qui és la porta no caduca perquè la xarxa se'n
 * vagi, i l'escàner és justament l'eina que funciona sense: cada lectura va a
 * la cua abans de sortir.
 *
 * I `navigator.onLine` NO DECIDEIX SOL. Diu que hi ha una interfície aixecada,
 * no que contesti ningú (`useOnline.ts`), o sigui que la porta desada també val
 * quan la consulta ha fallat per la xarxa o fa massa que espera. El que no
 * l'obre és una resposta: si el servidor diu que l'esdeveniment no hi és, o que
 * qui pregunta no pot, la còpia del mòbil no hi té res a dir.
 */
export function DoorSession({
  id,
  backTo,
  children,
}: {
  readonly id: string
  readonly backTo: string
  readonly children: (identity: DoorIdentity) => ReactNode
}) {
  const { t } = useTranslation()
  useNit()
  const userId = useContext(UserIdContext)
  const online = useOnline()
  const query = useQuery({
    queryKey: eventKeys.one(id),
    queryFn: () => fetchEvent(id),
    enabled: id !== '',
  })
  const live = query.data
  const [opened, setOpened] = useState('')
  const slow = useStalled(
    live === undefined && query.fetchStatus === 'fetching',
    0,
    DOOR_PATIENCE_MS,
  )
  if (live != null) {
    return children({ ...live, priceCents: live.precio_cents, savedAt: null })
  }

  // Una porta recordada pertany a aquest compte i a aquesta ruta, i només
  // substitueix una resposta que encara no ha arribat. Un cop oberta, només la
  // tanca una resposta: en tornar a l'app la consulta fallida torna a començar,
  // i esperar-la un altre cop apagava la càmera amb gent al davant.
  const refused = query.isError && isPermanent(query.error)
  const unanswered =
    live === undefined && !refused && (!online || slow || query.isError || opened === id)
  const saved = unanswered && userId !== null ? portesRecordades(userId) : null
  const door = saved?.portes.find((entry) => entry.id === id)
  if (saved != null && door != null) {
    if (opened !== id) setOpened(id)
    return children({ ...door, priceCents: null, savedAt: saved.desat })
  }

  const loading = online && id !== '' && query.isFetching
  return (
    <main className="space-y-6 p-10 pt-[max(20px,var(--ds-safe-top))]">
      <Link to={backTo} className="inline-flex min-h-[44px] items-center text-brand-label">
        {t('actions.back')}
      </Link>
      <p role={loading ? 'status' : 'alert'} className={loading ? 'text-fg-muted' : 'text-error'}>
        {t(loading ? 'door.eventLoading' : online ? 'door.eventUnavailable' : 'door.eventNotSaved')}
      </p>
      {online && !loading && id !== '' ? (
        <button
          type="button"
          className="min-h-[44px] text-brand-label"
          onClick={() => void query.refetch()}
        >
          {t('actions.retry')}
        </button>
      ) : null}
    </main>
  )
}

/** Manté la ruta identificable quan el títol es trenca o s'amaga. */
export function DoorEvent({
  identity,
  compact = false,
}: {
  readonly identity: DoorIdentity
  readonly compact?: boolean
}) {
  const { t, i18n } = useTranslation()
  const locale = toLocale(i18n.resolvedLanguage)
  return (
    <p className="min-w-0 text-md font-bold [overflow-wrap:anywhere]">
      <span
        className={
          compact
            ? 'block [@media(max-height:360px)]:max-h-[12dvh] [@media(max-height:360px)]:overflow-y-auto'
            : undefined
        }
      >
        {eventTitle(identity.titulo)}
      </span>
      <time dateTime={identity.starts_at} className="block text-sm font-semibold text-fg-secondary">
        {formatDateTime(new Date(identity.starts_at), locale)}
      </time>
      {identity.savedAt === null ? null : (
        <span className="block text-sm text-fg-muted">
          {t('junta.home.recordades.title', {
            hora: formatTime(new Date(identity.savedAt), locale),
            dia: formatWeekdayLong(new Date(identity.savedAt), locale),
          })}
        </span>
      )}
    </p>
  )
}
