import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { type MemberNight, fetchMemberNights, sociKeys } from '@/features/member/api'
import { pastNights, sortNights } from '@/features/member/nights'
import { formatDateLong, formatDayNumber, formatMonthShort } from '@/i18n/format'
import { type Locale, toLocale } from '@/i18n/locales'
import { errorKey } from '@/lib/errors'
import { ample, parteix } from '@/ui/Cartell/lletra'
import { tintaDe } from '@/ui/Cartell/tinta'

/**
 * Les tires que has anat arrencant, penjades.
 *
 * LA HISTÒRIA ABANS QUE EL TOTAL. El perfil obria amb una xifra i vuit blocs de
 * registre; el que algú vol veure de si mateix és on ha estat. Cada tira és una
 * nit, de la tinta del seu pla, i hi porta.
 *
 * El que ja has dit que sí hi és amb la vora de punts: encara no s'ha arrencat del
 * tot. I al final sempre hi ha el lloc de la pròxima, que és tota la invitació que
 * fa falta. Sense comptar quantes en fan falta ni des de quan no n'hi ha.
 */

const GUTTER = 'px-[var(--ds-gutter)]'
/** El que hi ha per al títol dins d'una tira, en píxels. */
const LLARG = 146
const AMPLE = 62

/** El títol, dret i en una o dues columnes, tan gran com hi càpiga. */
function Dret({ text }: { readonly text: string }) {
  const linies = parteix(text, AMPLE / LLARG, 3)
  const mida = Math.min(
    LLARG / Math.max(...linies.map((l) => ample(l.text))),
    AMPLE / (linies.length * 0.92),
    34,
  )
  return (
    <span
      aria-hidden="true"
      className="display mx-auto block w-fit [writing-mode:vertical-rl]"
      style={{ height: LLARG, fontSize: Math.max(12, Math.floor(mida)), lineHeight: 0.92 }}
    >
      {linies.map((l, i) => (
        <span key={i} className="block text-ellipsis whitespace-nowrap [overflow-y:clip]">
          {l.text}
        </span>
      ))}
    </span>
  )
}

const ALTS = [204, 192, 210, 198]

/** L'alçada és de la nit i no del lloc: la mateixa a tots els perfils. */
function alt(id: string): number {
  let suma = 0
  for (const c of id) suma += c.charCodeAt(0)
  return ALTS[suma % ALTS.length] ?? 204
}

function Tira({
  night,
  index,
  locale,
  ve = false,
}: {
  readonly night: Pick<MemberNight, 'event_id' | 'starts_at' | 'tipo' | 'titol'>
  readonly index: number
  readonly locale: Locale
  readonly ve?: boolean
}) {
  const { t } = useTranslation()
  const starts = new Date(night.starts_at)
  const titol = night.titol ?? t(`eventType.${night.tipo}`)
  return (
    <li className="flex-none">
      <Link
        to={`/esdeveniment/${night.event_id}`}
        data-tinta={ve ? undefined : tintaDe(night.tipo)}
        style={{ height: alt(night.event_id), animationDelay: `${String(index * 28)}ms` }}
        className={
          'motion-penja flex w-[84px] flex-col justify-between px-5 pt-6 pb-5 no-underline ' +
          (ve
            ? 'border-2 border-t-0 border-dashed border-surface-9 text-fg-muted'
            : 'bg-[var(--paper)] text-[var(--lletra)]')
        }
      >
        <span className="sr-only">{`${titol}, ${formatDateLong(starts, locale)}`}</span>
        <Dret text={titol} />
        <span aria-hidden="true" className="display tabular text-d-xs">
          {formatDayNumber(starts, locale)} {formatMonthShort(starts, locale).replace('.', '')}
        </span>
      </Link>
    </li>
  )
}

export function Penja({
  userId,
  title,
  coming = [],
  empty,
  next,
}: {
  readonly userId: string
  readonly title: string
  /** Els plans als quals s'ha dit que sí i encara no han passat. */
  readonly coming?: readonly Pick<MemberNight, 'event_id' | 'starts_at' | 'tipo' | 'titol'>[]
  readonly empty: string
  /** El que diu el lloc buit del final. Sense, no n'hi ha: el perfil d'un altre. */
  readonly next?: string
}) {
  const { t, i18n } = useTranslation()
  const locale = toLocale(i18n.resolvedLanguage)
  // Congelat al muntatge: una llista que es retalla sola mentre la mires perquè un
  // `Date.now()` nou ha creuat el tall és pitjor que una que espera que hi tornis.
  const [now] = useState(() => Date.now())
  const nights = useQuery({
    queryKey: sociKeys.nights(userId),
    queryFn: () => fetchMemberNights(userId),
  })
  const past = sortNights(pastNights(nights.data ?? [], now))
  const pastIds = new Set(past.map((n) => n.event_id))
  const ahead = coming.filter((e) => !pastIds.has(e.event_id))

  return (
    <section className="pt-9">
      <h2 className="sr-only">{title}</h2>
      {nights.isError ? (
        <p role="alert" className={`text-md font-bold text-error [text-wrap:pretty] ${GUTTER}`}>
          {t(errorKey(nights.error))}
        </p>
      ) : (
        <ul
          aria-busy={nights.isPending}
          // Amb el teclat s'hi arriba per les tires; buit, no hi ha res on arribar.
          className="relative flex min-h-[222px] items-start gap-2 overflow-x-auto overflow-y-hidden border-t-[3px] border-fg px-[var(--ds-gutter)] [scrollbar-width:none]"
        >
          {ahead.map((e, i) => (
            <Tira key={e.event_id} night={e} index={i} locale={locale} ve />
          ))}
          {past.map((n, i) => (
            <Tira key={n.event_id} night={n} index={ahead.length + i} locale={locale} />
          ))}
          {nights.isPending ? (
            [0, 1, 2].map((i) => (
              <li
                key={i}
                aria-hidden="true"
                style={{ height: ALTS[i] }}
                className="w-[84px] flex-none animate-pulse bg-surface-3"
              />
            ))
          ) : past.length === 0 && ahead.length === 0 ? (
            <li className="max-w-[230px] border-2 border-t-0 border-dashed border-surface-9 px-6 pt-6 pb-8 text-base leading-[1.35] font-semibold text-fg-muted [text-wrap:pretty]">
              {empty}
            </li>
          ) : next === undefined ? null : (
            <li className="h-[192px] w-[150px] flex-none border-2 border-t-0 border-dashed border-surface-9 px-6 pt-6 text-base leading-[1.35] font-semibold text-fg-muted [text-wrap:pretty]">
              {next}
            </li>
          )}
        </ul>
      )}
    </section>
  )
}
