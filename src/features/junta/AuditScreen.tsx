import { useQuery } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { formatDateTime } from '@/i18n/format'
import { toLocale } from '@/i18n/locales'
import { errorKey } from '@/lib/errors'
import { Button } from '@/ui/Button/Button'
import { Skeleton, SkeletonBar } from '@/ui/Skeleton/Skeleton'

import {
  AUDIT_SEMPRE_FRESC,
  type AuditRow,
  PAGE,
  auditKeys,
  fetchAudit,
  targetNom,
} from './auditApi'
import { JuntaHeader } from './JuntaHeader'
import { fetchAllMembers, memberKeys } from './membersApi'

/**
 * Cada fila té una frase i el registre cru. Una acció sense frase es pinta igualment:
 * un registre no pot amagar entrades.
 */

const GUTTER = 'px-[var(--ds-gutter)]'

export function AuditScreen() {
  const { t, i18n } = useTranslation()
  const locale = toLocale(i18n.language)
  const [pages, setPages] = useState(1)

  // La llista de socis, per posar-hi el nom de qui va rebre els punts. Va
  // aquí i no a cada pàgina: és una sola consulta per a totes, i comparteix
  // clau —i per tant cache— amb la pantalla de socis, així que qui ve d'allà
  // ja la porta posada.
  const members = useQuery({ queryKey: memberKeys.list(), queryFn: fetchAllMembers })
  const noms = useMemo(
    () => new Map((members.data ?? []).map((m) => [m.id, m.nombre])),
    [members.data],
  )

  return (
    <main className="min-h-dvh bg-app pb-[calc(var(--ds-safe-bottom)+32px)] lg:mx-auto lg:max-w-[960px]">
      <JuntaHeader
        viaHistory
        to="/junta"
        label={t('junta.back')}
        title={t('junta.audit.title')}
        senseTornar
      />

      <p className={`pt-8 pb-2 text-md text-fg-secondary [text-wrap:pretty] ${GUTTER}`}>
        {t('junta.audit.lede')}
      </p>

      {Array.from({ length: pages }, (_, index) => (
        <Page
          key={index}
          index={index}
          locale={locale}
          noms={noms}
          last={index === pages - 1}
          onMore={() => {
            setPages(pages + 1)
          }}
        />
      ))}
    </main>
  )
}

/**
 * Una pàgina, amb la seva pròpia consulta.
 *
 * Es mantenen com a consultes muntades separades en lloc d'una llista que
 * creix, perquè això és el que fa que una pàgina ja llegida segueixi llegida:
 * ningú no torna a carregar tot l'historial per mostrar quaranta files més.
 */
function Page({
  index,
  locale,
  noms,
  last,
  onMore,
}: {
  readonly index: number
  readonly locale: ReturnType<typeof toLocale>
  readonly noms: ReadonlyMap<string, string>
  readonly last: boolean
  readonly onMore: () => void
}) {
  const { t } = useTranslation()
  const rows = useQuery({
    queryKey: auditKeys.page(index),
    queryFn: () => fetchAudit(index),
    ...AUDIT_SEMPRE_FRESC,
  })

  if (rows.isPending) {
    return <AuditSkeleton />
  }
  if (rows.isError) {
    return (
      <p role="alert" className={`pt-8 text-md font-bold text-error ${GUTTER}`}>
        {t(errorKey(rows.error))}
      </p>
    )
  }
  if (rows.data.length === 0) {
    return (
      <p className={`pt-8 text-md text-fg-muted [text-wrap:pretty] ${GUTTER}`}>
        {index === 0 ? t('junta.audit.empty') : t('junta.audit.end')}
      </p>
    )
  }

  return (
    <>
      <ul>
        {rows.data.map((row) => (
          <Entry key={row.id} row={row} locale={locale} noms={noms} />
        ))}
      </ul>

      {last && rows.data.length === PAGE ? (
        <div className={`pt-8 ${GUTTER}`}>
          <Button variant="secondary" onClick={onMore}>
            {t('junta.audit.more')}
          </Button>
        </div>
      ) : null}
    </>
  )
}

function Entry({
  row,
  locale,
  noms,
}: {
  readonly row: AuditRow
  readonly locale: ReturnType<typeof toLocale>
  readonly noms: ReadonlyMap<string, string>
}) {
  const { t } = useTranslation()

  // `actor_id` és ON DELETE SET NULL, així que una entrada sobreviu al compte que
  // la va fer. Dir-ho és millor que deixar en blanc el lloc on va el nom.
  const actor = row.profiles?.nombre ?? t('junta.audit.unknown')
  // El destinatari només el fan servir les frases que en tenen un. A la resta
  // la interpolació sobra i i18next l'ignora, que és més barat que decidir
  // aquí quines frases el volen.
  const target = targetNom(row, noms) ?? t('junta.audit.unknownTarget')
  const sentence = t(`junta.audit.accio.${row.accio}`, {
    actor,
    target,
    defaultValue: t('junta.audit.other', { actor, accio: row.accio }),
  })

  // Aquí els noms no enllacen al perfil: són dins d'una frase traduïda i caldria
  // `<Trans>` a totes les accions.

  return (
    <li className={`border-b border-surface-4 py-6 ${GUTTER}`}>
      <p className="eyebrow text-[var(--ds-text-muted-lo)]">
        {formatDateTime(new Date(row.created_at), locale)}
      </p>
      <p className="mt-2 text-md font-bold [text-wrap:pretty]">{sentence}</p>

      {row.detall == null ? null : (
        <details className="mt-3">
          <summary className="min-h-[32px] cursor-pointer text-sm font-bold text-fg-muted">
            {t('junta.audit.detail')}
          </summary>
          {/* L'objecte emmagatzemat, no una renderització d'ell. Aquesta és la meitat que
              respon a «què tens exactament sobre mi». */}
          <pre className="mt-3 overflow-x-auto bg-surface-1 p-5 text-[12px] leading-relaxed text-fg-secondary">
            {JSON.stringify(row.detall, null, 2)}
          </pre>
        </details>
      )}
    </li>
  )
}

function AuditSkeleton() {
  return (
    <Skeleton>
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <div key={i} className={`border-b border-surface-4 py-6 ${GUTTER}`}>
          <SkeletonBar w="w-[42%]" h="h-[10px]" />
          <SkeletonBar w="w-[85%]" h="h-[14px]" className="mt-2" />
        </div>
      ))}
    </Skeleton>
  )
}
