import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router'

import { fetchGimcanaRow, gimcanaKeys } from '@/features/gimcana/api'
import { errorKey } from '@/lib/errors'

import { GimcanaTeamsBlock } from './GimcanaTeamsBlock'
import { JuntaHeader } from './JuntaHeader'

/** Pantalla pròpia: aquí cada toc es desa sol i al formulari cal publicar. */
export function GimcanaTeamsScreen() {
  const { t } = useTranslation()
  const { id = '' } = useParams()

  const row = useQuery({
    queryKey: gimcanaKeys.row(id),
    queryFn: () => fetchGimcanaRow(id),
    enabled: id !== '',
  })

  const header = (
    <JuntaHeader
      viaHistory
      to={`/junta/esdeveniment/${id}/gimcana`}
      label={t('gimcana.title')}
      title={t('junta.gimcana.teamsTitle')}
      senseTornar
    />
  )

  const gimcana = row.data ?? null

  return (
    <main className="min-h-dvh bg-app pb-10 lg:mx-auto lg:max-w-[960px]">
      {gimcana !== null && gimcana.mena_equips !== 'escoles' ? (
        <GimcanaTeamsBlock gimcanaId={gimcana.id} eventId={id} header={header} />
      ) : (
        <>
          {header}
          <div className="px-[var(--ds-gutter)] pt-8">
            {row.isPending ? (
              <p className="text-fg-muted">{t('state.loading')}</p>
            ) : row.isError ? (
              <p role="alert" className="text-md font-bold text-error [text-wrap:pretty]">
                {t(errorKey(row.error))}
              </p>
            ) : (
              <>
                <p className="text-md text-fg-muted [text-wrap:pretty]">
                  {gimcana === null ? t('junta.gimcana.noGimcana') : t('junta.gimcana.schoolsNote')}
                </p>
                <Link
                  to={`/junta/esdeveniment/${id}/gimcana`}
                  className="-ml-2 mt-4 inline-flex min-h-[44px] items-center px-2 text-lg font-bold text-fg underline underline-offset-4"
                >
                  {t('junta.gimcana.toForm')}
                </Link>
              </>
            )}
          </div>
        </>
      )}
    </main>
  )
}
