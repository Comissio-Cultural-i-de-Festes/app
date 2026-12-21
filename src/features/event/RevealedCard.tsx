import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { homeKeys, horizonIso } from '@/features/home/api'
import { useAnswer } from '@/features/home/useHome'
import { formatDateTime } from '@/i18n/format'
import { INTL_LOCALE, toLocale } from '@/i18n/locales'
import { DbError, unwrapAs } from '@/lib/db'
import type { EventRow } from '@/lib/schema'
import { supabase } from '@/lib/supabase'
import { Button } from '@/ui/Button/Button'

import { AnswerNote } from './AnswerNote'
import { eventKeys, formatPrice } from './api'
import { titleIsHidden } from './title'

/**
 * «Ja es pot dir»: el que es va revelar mentre no miraves.
 *
 * LA XARXA DE SEGURETAT DE LA FUNCIÓ 4. «Avisa'm» promet dues coses, i només
 * una depèn d'una notificació. La que s'ha de complir sempre és la segona
 * —seràs dels primers a saber-ho— perquè el push es perd: el permís es
 * denega, el telèfon està en silenci, iOS descarta la subscripció al cap
 * d'unes setmanes. Això surt tant si l'avís ha arribat com si no.
 *
 * TRES COSES QUE JA ES GUARDEN i cap estat nou: hi ha una fila teva a
 * `event_interest`, l'esdeveniment ja està revelat, i encara no has contestat.
 * Apuntar-s'hi crea la fila d'assistència i la targeta desapareix sola; una
 * columna de «vist» s'hauria d'escriure des del client i quedaria mal posada el
 * dia que aquella petició fallés.
 *
 * A DALT DE TOT I NO ENTRE ELS AVISOS. Els tres candidats de `notices` es
 * barallen per l'únic lloc que hi ha *sobre el hero*; això va **abans** del
 * hero, perquè és la resposta a una cosa que aquesta persona va demanar
 * explícitament. És l'única cosa de l'app que té aquest lloc, i per això no fa
 * falta cap regla de prioritat.
 *
 * `role="status"` SÍ: apareix mentre algú mira la pantalla —just quan obre
 * l'app— i és exactament el cas que la nota de `ui/Notice` descriu com el que
 * s'ha d'anunciar.
 */

const GUTTER = 'px-[var(--ds-gutter)]'

const COLUMNS =
  'id, titulo, tipo, starts_at, teaser, reveal_at, revelat, plazas, precio_cents, ' +
  'puntos, published, cal_confirmacio, te_cotxes, descripcion, ubicacion, ends_at, cover_url, ' +
  'transport_info, abast, tancada_at, acta'

/**
 * Els que s'han revelat i encara no has contestat.
 *
 * La funció torna identificadors i la vista la resta: per a un esdeveniment
 * revelat, `events_public` ja dóna el títol. Dues peticions i no una, perquè
 * `event_interest` no es pot llegir des del client i `events_public` sí.
 */
async function fetchRevealed(): Promise<EventRow[]> {
  const { data, error } = await supabase.rpc('my_revealed_interests')
  // `DbError` i no l'error cru: `errorKey()` només sap classificar els seus,
  // així que un 42501 d'aquí sortia com «no hi ha manera de connectar». És
  // l'única escletxa d'aquest tipus en un centenar de crides iguals.
  if (error) throw new DbError(error)
  const ids = data ?? []
  if (ids.length === 0) return []

  return unwrapAs<EventRow[]>(
    supabase.from('events_public').select(COLUMNS).in('id', ids).order('starts_at'),
  )
}

export function RevealedCard({
  heroId,
  canAnswer,
}: {
  heroId: string | undefined
  canAnswer: boolean
}) {
  const { t, i18n } = useTranslation()
  const locale = toLocale(i18n.resolvedLanguage)
  const client = useQueryClient()

  const revealed = useQuery({ queryKey: eventKeys.revealed(), queryFn: fetchRevealed })

  const event = revealed.data?.[0]
  const answer = useAnswer(event?.id)

  // Un esquelet no: això surt de tant en tant i gairebé mai. Una silueta que
  // apareix i desapareix a cada obertura de l'app seria un salt de mig segon a
  // dalt de la pantalla per a una targeta que normalment no hi és.
  if (revealed.isPending || revealed.isError) return null

  if (event === undefined || titleIsHidden(event.titulo)) return null

  if (event.id === heroId) {
    return (
      <p role="status" className={`eyebrow-sm pb-5 text-brand-label ${GUTTER}`}>
        {t('event.revealed.now')}
      </p>
    )
  }

  const places = event.plazas === null ? null : t('home.places.total', { total: event.plazas })
  const price = formatPrice(event.precio_cents, INTL_LOCALE[locale]) ?? t('event.facts.free')
  const sub = [formatDateTime(new Date(event.starts_at), locale), event.ubicacion, price, places]
    .filter((part): part is string => part !== null)
    .join(' · ')

  return (
    <section role="status" className={`pt-1 ${GUTTER}`}>
      <div className="border-[1.5px] border-brand-cta bg-app">
        <div className="flex items-center gap-6 bg-brand-tint px-7 py-6">
          <span aria-hidden="true" className="size-[9px] flex-none rounded-full bg-brand" />
          <p className="eyebrow-sm flex-1 text-brand-label">{t('event.revealed.now')}</p>
        </div>

        <div className="p-7">
          <Link to={`/esdeveniment/${event.id}`} className="block no-underline">
            <p className="display text-d-sm text-fg [overflow-wrap:anywhere] [text-wrap:balance]">
              {event.titulo}
            </p>
            <p className="mt-4 text-sm text-fg-muted [overflow-wrap:anywhere]">{sub}</p>
          </Link>

          {!canAnswer ? null : (
            <Button
              disabled={answer.isPending}
              onClick={() => {
                // La invalidació va al `onSuccess` de la crida i no aquí al
                // costat del `mutate`. Amb les dues coses juntes la targeta es
                // quedava a la pantalla: `mutate` no espera, o sigui que el
                // refetch sortia abans que la fila d'assistència existís, veia
                // l'interès encara pendent, i després ja no hi havia res que el
                // tornés a demanar. Es va veure a la pantalla i no al tipus.
                answer.mutate(
                  { eventId: event.id, estado: 'si', optimistic: false },
                  {
                    onSuccess: () => {
                      void client.invalidateQueries({ queryKey: eventKeys.one(event.id) })
                      void client.invalidateQueries({
                        queryKey: homeKeys.upcoming(horizonIso()),
                      })
                    },
                  },
                )
              }}
              className="mt-7"
            >
              {answer.isPending ? t('state.updating') : t('home.cta.join')}
            </Button>
          )}

          <AnswerNote answer={answer} className="mt-4" />
        </div>
      </div>
    </section>
  )
}
