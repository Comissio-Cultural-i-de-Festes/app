import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { useParams } from 'react-router'

import { JuntaHeader } from '@/features/junta/JuntaHeader'
import { errorKey } from '@/lib/errors'
import { Nota } from '@/ui/Nota/Nota'

import { fetchBoard, fetchGimcana, gimcanaKeys } from './api'
import { teamName } from './teamName'

/**
 * El marcador.
 *
 * ÉS DE LA NIT I PROU. No toca el rànquing del curs ni escriu a `points_log`, i
 * això es diu a la pantalla perquè algú ho preguntarà. Si un dia ha de comptar,
 * serà una decisió de barem i no una pantalla nova.
 *
 * Es mou quan la junta valida, i per això diu quantes fotos hi ha a la cua: un
 * marcador aturat amb dotze fotos esperant s'entén; un marcador aturat sense
 * cap explicació sembla espatllat.
 */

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

      <div className={`pt-6 ${GUTTER}`}>
        <p className="text-md text-fg-muted [text-wrap:pretty]">
          {open === null
            ? t('gimcana.closed')
            : open.a_la_cua > 0
              ? t('gimcana.boardLead', { count: open.a_la_cua })
              : t('gimcana.boardLeadEmpty')}
        </p>
      </div>

      {board.isError ? (
        <p role="alert" className={`py-8 text-md font-bold text-error ${GUTTER}`}>
          {t(errorKey(board.error))}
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

      <p className={`pt-7 pb-10 text-sm-lo text-fg-muted-lo ${GUTTER} [text-wrap:pretty]`}>
        {t('gimcana.boardNote')}
      </p>
    </main>
  )
}
