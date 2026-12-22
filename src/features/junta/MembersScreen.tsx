import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { escolaLabel } from '@/features/member/escolaLabel'
import { memberSubtitle } from '@/features/member/subtitle'
import { matchesName } from '@/lib/nom'
import { errorKey } from '@/lib/errors'
import { Avatar } from '@/ui/Avatar/Avatar'
import { Skeleton, SkeletonBar } from '@/ui/Skeleton/Skeleton'

import { avisosKeys, fetchAvisComptes } from './avisosApi'
import { compta } from './avisosCompte'
import { estatDe } from './estatAvisos'
import { EstatXip } from './EstatXip'
import { JuntaHeader } from './JuntaHeader'
import { fetchAllMembers, memberKeys } from './membersApi'
import { useNormativa } from './useNormativa'

/**
 * Cada fila obre la fitxa. Donar de baixa no esborra res (es diu al botó). Els pendents
 * s'aproven a Invitacions. L'escaló d'avisos només informa, i si no arriba la llista
 * surt igual.
 */

const GUTTER = 'px-[var(--ds-gutter)]'

export function MembersScreen() {
  const { t } = useTranslation()
  const [tab, setTab] = useState<'actiu' | 'baixa'>('actiu')
  const [query, setQuery] = useState('')
  const members = useQuery({ queryKey: memberKeys.list(), queryFn: fetchAllMembers })
  const { pesos, llindars, des_de, fins_a, llest } = useNormativa()
  const comptes = useQuery({
    queryKey: avisosKeys.comptes(des_de),
    queryFn: () => fetchAvisComptes(des_de),
    enabled: llest,
  })

  const perSoci = compta(comptes.data ?? [], des_de, fins_a, pesos)

  const rows = members.data ?? []
  const needle = query.trim()
  const mine = rows.filter((r) => r.estat === tab)
  const shown = needle === '' ? mine : mine.filter((r) => matchesName(r.nombre, needle))
  const actius = rows.filter((r) => r.estat === 'actiu').length

  return (
    <main className="min-h-dvh bg-app pb-[calc(var(--ds-safe-bottom)+32px)] lg:mx-auto lg:max-w-[960px]">
      <JuntaHeader
        viaHistory
        to="/junta"
        label={t('junta.back')}
        title={t('junta.members.title')}
        senseTornar
      />

      <div className={`pt-8 ${GUTTER}`}>
        <p className="text-md text-fg-secondary [text-wrap:pretty]">{t('junta.members.lede')}</p>

        <div className="mt-8 flex gap-4">
          {(['actiu', 'baixa'] as const).map((which) => (
            <button
              key={which}
              type="button"
              aria-pressed={tab === which}
              onClick={() => {
                setTab(which)
              }}
              className={
                'flex min-h-[46px] flex-1 items-center justify-center px-3 text-md font-bold [text-wrap:balance] ' +
                (tab === which
                  ? 'bg-brand-cta text-on-brand'
                  : 'border-[1.5px] border-surface-7 bg-surface-1 text-fg-secondary')
              }
            >
              {which === 'actiu'
                ? `${t('junta.members.active')} · ${String(actius)}`
                : `${t('junta.members.gone')} · ${String(rows.length - actius)}`}
            </button>
          ))}
        </div>

        <input
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
          }}
          type="search"
          enterKeyHint="search"
          aria-label={t('junta.members.search')}
          placeholder={t('junta.members.search')}
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          className="mt-5 min-h-[50px] w-full border-[1.5px] border-[var(--ds-border-input)] bg-surface-1 px-[14px] py-[13px] text-lg font-semibold text-fg outline-none focus:border-brand-strong placeholder:font-medium placeholder:text-fg-faint"
        />
      </div>

      {members.isPending ? (
        <MembersSkeleton />
      ) : members.isError ? (
        <p role="alert" className={`pt-10 text-md font-bold text-error ${GUTTER}`}>
          {t(errorKey(members.error))}
        </p>
      ) : shown.length === 0 ? (
        <p className={`pt-10 text-md text-fg-muted [text-wrap:pretty] ${GUTTER}`}>
          {needle !== ''
            ? t('junta.members.noMatch')
            : tab === 'actiu'
              ? t('junta.members.emptyActive')
              : t('junta.members.emptyGone')}
        </p>
      ) : (
        <ul className="mt-8">
          {shown.map((row) => (
            <li key={row.id} className="border-b border-surface-4">
              <Link
                to={`/junta/socis/${row.id}`}
                className={`flex min-h-[64px] items-center gap-5 py-6 text-fg no-underline ${GUTTER}`}
              >
                <Avatar src={row.avatar_url} size={36} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-3">
                    <span className="min-w-0 truncate text-lg font-semibold">{row.nombre}</span>
                    {row.role === 'member' ? null : (
                      <span className="eyebrow flex-none text-brand-label">
                        {t(`junta.role.${row.role}`)}
                      </span>
                    )}
                  </span>
                  <span className="mt-[2px] block truncate text-sm-lo text-[var(--ds-text-muted-lo)]">
                    {memberSubtitle({
                      escola: escolaLabel(row, t),
                      curs: row.curs === null ? null : t(`onboarding.year.${row.curs}`),
                      grau: row.grau,
                      // La pestanya ja diu si són els actius o els de baixa;
                      // repetir-ho a cada fila seria dir-ho quaranta vegades.
                      cua: null,
                    })}
                  </span>
                  {/* El comptador del curs, i només quan n'hi ha. «0 avisos»
                        sota cada nom convertiria una llista de socis en un
                        expedient de tothom. */}
                  {perSoci.get(row.id) === undefined ? null : (
                    <span className="mt-[3px] flex flex-wrap items-center gap-x-3 gap-y-2">
                      <span className="text-sm-lo font-semibold text-fg-secondary">
                        {t('junta.members.avisos', {
                          count: perSoci.get(row.id)?.quants ?? 0,
                        })}
                      </span>
                      <span className="text-sm-lo text-[var(--ds-text-muted-lo)]">
                        {t('junta.members.avisosPes', {
                          total: perSoci.get(row.id)?.pes ?? 0,
                        })}
                      </span>
                      {/* El xip surt també en verd, «Tot en ordre», per a qui
                            té avisos però no arriba a cap escaló: és el que
                            diferencia «n'ha tingut un» de «ja és a l'avís». */}
                      <EstatXip estat={estatDe(perSoci.get(row.id), llindars)} />
                    </span>
                  )}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  )
}

/** Les classes són les de la fila de debò perquè res no salti. */
function MembersSkeleton() {
  return (
    <Skeleton className="mt-8">
      {[0, 1, 2, 3, 4].map((i) => (
        <div
          key={i}
          className={`flex min-h-[64px] items-center gap-5 border-b border-surface-4 py-6 ${GUTTER}`}
        >
          <SkeletonBar w="w-[36px]" h="h-[36px]" className="flex-none rounded-round" />
          <div className="min-w-0 flex-1">
            <SkeletonBar w="w-[62%]" h="h-[15px]" />
            <SkeletonBar w="w-[45%]" h="h-[10px]" className="mt-3" />
          </div>
          <SkeletonBar w="w-[52px]" h="h-[13px]" className="flex-none" />
        </div>
      ))}
    </Skeleton>
  )
}
