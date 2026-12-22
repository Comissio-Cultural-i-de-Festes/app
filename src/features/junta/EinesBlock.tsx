import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import { fetchTeGimcana, gimcanaKeys } from '@/features/gimcana/api'
import type { EventType } from '@/lib/model'
import type { EventRow } from '@/lib/schema'
import { NavRow } from '@/ui/Row/Row'

import { einesDe, estatPorta, rutaDe } from './eines'

/**
 * Llegeix la fila desada i no el formulari. La de la cua de la gimcana no surt fins que
 * la consulta respon, sense aturar la resta.
 */
export function EinesBlock({ event }: { readonly event: EventRow }) {
  const { t } = useTranslation()
  const tipo = event.tipo as EventType
  const reunio = tipo === 'reunio'

  const gimcana = useQuery({
    queryKey: gimcanaKeys.existeix(event.id),
    queryFn: () => fetchTeGimcana(event.id),
    enabled: !reunio && event.published,
  })

  const fets = {
    tipo,
    starts_at: event.starts_at,
    ends_at: event.ends_at,
    published: event.published,
    precio_cents: event.precio_cents ?? 0,
    plazas: event.plazas,
    cal_confirmacio: event.cal_confirmacio ?? false,
    teGimcana: gimcana.data === true,
  }
  const eines = einesDe(fets)
  const porta = estatPorta(fets)

  const lede = reunio
    ? t('junta.form.eines.ledeMeeting')
    : event.published
      ? null
      : t('junta.form.eines.ledeDraft')

  return (
    <div className="mb-9">
      <h3 className="eyebrow text-fg">{t('junta.form.eines.title')}</h3>
      {lede === null ? null : (
        <p className="mt-[7px] text-sm-lo text-fg-muted-lo [text-wrap:pretty]">{lede}</p>
      )}
      <div className="mt-6 border-t border-surface-4">
        {eines.map((eina) => (
          <NavRow
            key={eina}
            to={rutaDe(eina, event.id)}
            title={t(`junta.form.eines.${eina}.title`)}
            sub={t(`junta.form.eines.${eina}.sub`)}
          />
        ))}
      </div>
      {/* Per què no hi ha escàner, en una festa d'aquí a tres setmanes o d'un
          mes enrere. Sense la línia, la fila que falta sembla un error. */}
      {!reunio && event.published && porta !== 'oberta' ? (
        <p className="mt-5 text-sm-lo text-fg-muted-lo [text-wrap:pretty]">
          {porta === 'aviat' ? t('junta.form.eines.soon') : t('junta.form.eines.closed')}
        </p>
      ) : null}
    </div>
  )
}
