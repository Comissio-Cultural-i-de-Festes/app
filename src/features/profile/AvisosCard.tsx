import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import { clauGravetat, nomDelTipus } from '@/features/junta/avisTipus'
import { avisosKeys, fetchAvisTipus, fetchAvisos } from '@/features/junta/avisosApi'
import { useCurs } from '@/features/ranking/useRanking'
import { formatDayMonth, formatMonthYear } from '@/i18n/format'
import { toLocale } from '@/i18n/locales'

import { volAny } from './avisData'
import { LEDGER_ROW } from './ledger'

/**
 * Tipus, gravetat i si s'ha retirat, que el llibre major no diu. Només els validats
 * (migració 93; el filtre és per a la junta) i només del curs. `global` no té final:
 * per això `volAny`. Sense períodes no es consulta.
 */

export function AvisosCard({ userId }: { readonly userId: string }) {
  const { t, i18n } = useTranslation()
  const locale = toLocale(i18n.resolvedLanguage)

  const { des_de, fins_a, llest } = useCurs()

  const avisos = useQuery({
    queryKey: avisosKeys.ofMemberPeriode(userId, des_de, fins_a),
    queryFn: () => fetchAvisos(userId, des_de, fins_a, true),
    enabled: userId !== '' && llest,
  })
  const cataleg = useQuery({
    queryKey: avisosKeys.tipus(),
    queryFn: fetchAvisTipus,
    enabled: userId !== '',
  })

  const rows = avisos.data ?? []
  // Sense silueta: gairebé sempre no n’hi ha cap.
  if (rows.length === 0) return null

  // Un sol `new Date()` per a totes les files.
  const ara = new Date()

  const traduccio = (clau: string): string =>
    i18n.exists(`avisos.tipus.${clau}`) ? t(`avisos.tipus.${clau}`) : ''

  const nom = (clau: string): string => {
    const row = cataleg.data?.find((r) => r.clau === clau)
    return row === undefined ? clau : nomDelTipus(row, traduccio(clau))
  }

  const gravetatNom = (n: number): string => {
    const clau = clauGravetat(n)
    return clau === null ? String(n) : t(clau)
  }

  return (
    <section className="pt-12 px-[var(--ds-gutter)]">
      <h2 className="eyebrow text-fg">{t('profile.avisos.title')}</h2>
      <p className="mt-3 text-sm-lo text-[var(--ds-text-muted-lo)] [text-wrap:pretty]">
        {t('profile.avisos.lede')}
      </p>

      <ul className="mt-2">
        {rows.map((row) => {
          const retirat = row.retirat_at !== null
          const punts = row.points_log?.puntos ?? null
          return (
            <li key={row.id} className={LEDGER_ROW}>
              <p className="w-[52px] flex-none pt-[2px] text-sm-lo font-semibold text-fg-dim">
                {/* La columna fa 52 px: als d’altres cursos hi va l’any i no el
                    dia. */}
                {volAny(row.created_at, ara)
                  ? formatMonthYear(new Date(row.created_at), locale)
                  : formatDayMonth(new Date(row.created_at), locale)}
              </p>
              <div className="min-w-0 flex-1">
                <p
                  className={
                    'text-base font-semibold [text-wrap:pretty] ' +
                    (retirat ? 'text-fg-muted line-through' : '')
                  }
                >
                  {nom(row.tipus)}
                </p>
                <p className="mt-[3px] text-sm-lo text-[var(--ds-text-muted-lo)]">
                  {retirat ? t('profile.avisos.withdrawn') : gravetatNom(row.gravetat)}
                </p>
                <p
                  className={
                    'mt-[5px] text-sm [text-wrap:pretty] ' +
                    (retirat ? 'text-fg-muted line-through' : 'text-fg-secondary')
                  }
                >
                  {row.nota}
                </p>
                {/* Què en va fer la junta, si ho ha escrit (migració 86). Qui
                    hi surt ho llegeix sencer, com la nota: és part del que li
                    ha passat. */}
                {row.mesura_presa === null ? null : (
                  <p className="mt-[5px] text-sm text-fg-secondary [text-wrap:pretty]">
                    <span className="font-bold">{t('profile.avisos.mesura')}</span>{' '}
                    {row.mesura_presa}
                  </p>
                )}
                {row.retirat_nota === null ? null : (
                  <p className="mt-[5px] text-sm-lo text-[var(--ds-text-muted-lo)] [text-wrap:pretty]">
                    {row.retirat_nota}
                  </p>
                )}
              </div>
              {punts === null || punts === 0 ? null : (
                <p className="tabular flex-none pt-[2px] text-base font-extrabold text-warning">
                  {punts}
                </p>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}
