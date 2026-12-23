import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { useParams } from 'react-router'

import { JuntaHeader } from '@/features/junta/JuntaHeader'
import { errorKey } from '@/lib/errors'
import { Nota } from '@/ui/Nota/Nota'

import { fetchBoard, fetchGimcana, gimcanaKeys } from './api'
import { teamName } from './teamName'

/** El marcador és d'aquella nit: no toca el rànquing ni `points_log`. */

const GUTTER = 'px-[var(--ds-gutter)]'

export function ScoreboardScreen() {
  const { t } = useTranslation()
  const { id = '' } = useParams()

  const gimcana = useQuery({
    queryKey: gimcanaKeys.one(id),
    queryFn: () => fetchGimcana(id),
    enabled: id !== '',
    refetchInterval: 20_000,
  })
  const open = gimcana.data?.estat === 'oberta' ? gimcana.data : null

  const board = useQuery({
    queryKey: gimcanaKeys.board(open?.id ?? ''),
    queryFn: () => fetchBoard(open?.id ?? ''),
    enabled: open !== null,
    refetchInterval: 20_000,
  })

  const rows = board.data ?? []
  const anyPoints = rows.some((r) => r.punts > 0)

  return (
    <main className="with-tabbar min-h-dvh bg-app">
      <JuntaHeader
        viaHistory
        to={`/esdeveniment/${id}/gimcana`}
        label={t('gimcana.title')}
        title={t('gimcana.board')}
      />

      {open !== null && open.a_la_cua > 0 ? (
        <p className={`pt-6 text-md text-fg-muted [text-wrap:pretty] ${GUTTER}`}>
          {t('gimcana.boardLead', { count: open.a_la_cua })}
        </p>
      ) : null}

      {board.isError ? (
        <p role="alert" className={`py-8 text-md font-bold text-error ${GUTTER}`}>
          {t(errorKey(board.error))}
        </p>
      ) : open === null ? (
        <p className={`pt-6 pb-10 text-md text-fg-muted [text-wrap:pretty] ${GUTTER}`}>
          {t('gimcana.closed')}
        </p>
      ) : !anyPoints ? (
        <div className="px-[var(--ds-gutter)] pt-8">
          <Nota titol={t('gimcana.boardEmpty')} />
        </div>
      ) : (
        <ul className="mt-7">
          {rows.map((r, i) => (
            <li
              key={r.equip_id}
              className={
                'flex items-center gap-6 border-b border-surface-5 px-[var(--ds-gutter)] py-7 ' +
                (r.meu ? 'bg-brand-cta text-on-brand' : '')
              }
            >
              <p
                className={
                  'tabular display w-[34px] flex-none text-d-md ' + (r.meu ? '' : 'text-fg-muted')
                }
              >
                {String(i + 1)}
              </p>
              <div className="min-w-0 flex-1">
                <p className="text-2xl leading-[1.15] font-bold [text-wrap:pretty]">
                  {teamName(r, i, t)}
                  {r.meu ? (
                    <span className="text-md font-semibold">{` · ${t('gimcana.yours')}`}</span>
                  ) : null}
                </p>
                <p className={'mt-1 text-md ' + (r.meu ? '' : 'text-fg-muted')}>
                  {t('gimcana.doneCount', { count: r.proves })}
                </p>
              </div>
              <p className="tabular display flex-none text-d-lg">{String(r.punts)}</p>
            </li>
          ))}
        </ul>
      )}

      {anyPoints ? (
        <p className={`pt-7 pb-10 text-sm-lo text-fg-muted-lo ${GUTTER} [text-wrap:pretty]`}>
          {t('gimcana.boardNote')}
        </p>
      ) : null}
    </main>
  )
}
