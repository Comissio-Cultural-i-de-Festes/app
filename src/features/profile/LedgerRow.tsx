import { useTranslation } from 'react-i18next'

import { formatDayMonth } from '@/i18n/format'
import { toLocale } from '@/i18n/locales'

import type { PointRow } from './api'
import { LEDGER_ROW, puntsColor } from './ledger'

/**
 * Una línia del llibre major, compartida pel perfil i la junta perquè totes dues persones vegin el
 * mateix. Sense consultes pròpies.
 */

export function LedgerRow({ row }: { readonly row: PointRow }) {
  const { t, i18n } = useTranslation()
  const locale = toLocale(i18n.resolvedLanguage)

  const titol = row.events?.event_title?.titulo ?? null

  return (
    <li className={LEDGER_ROW}>
      <p className="w-[52px] flex-none pt-[2px] text-sm-lo font-semibold text-fg-dim">
        {formatDayMonth(new Date(row.created_at), locale)}
      </p>

      <div className="min-w-0 flex-1">
        {/* El motiu quan no hi ha títol, i això inclou l'esdeveniment encara no
            revelat: la política deixa la fila fora i el nom arriba null. */}
        <p className="text-base [text-wrap:pretty]">{titol ?? t(`motive.${row.motivo}`)}</p>
        {titol === null ? null : (
          <p className="mt-[3px] text-sm-lo text-[var(--ds-text-muted-lo)]">
            {t(`motive.${row.motivo}`)}
          </p>
        )}
        {row.nota === null || row.nota === '' ? null : (
          <p className="mt-[5px] text-sm text-fg-secondary [text-wrap:pretty]">{row.nota}</p>
        )}
      </div>

      <p
        className={`tabular flex-none pt-[2px] text-base font-extrabold ${puntsColor(row.puntos)}`}
      >
        {row.puntos > 0 ? '+' : ''}
        {row.puntos}
      </p>
    </li>
  )
}
