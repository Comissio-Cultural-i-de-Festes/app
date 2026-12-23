import { useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { oblidaFallada, useFallades } from '@/features/home/useHome'

import { jaVista, useALaVista } from './respostaALaVista'

/**
 * Una resposta que ha fallat quan ja no es veien les tires on s'havia tocat.
 *
 * A l'arrel, perquè surti a la pantalla on sigui la persona. Una de cada vegada, i es
 * queda fins que es llegeix.
 */
export function RespostaPerduda() {
  const { t } = useTranslation()
  const client = useQueryClient()
  const aLaVista = useALaVista()
  const fallada = useFallades().find((f) => !aLaVista.includes(f.eventId) && !jaVista(f.id))

  const oblida = () => {
    if (fallada !== undefined) oblidaFallada(client, fallada.id)
  }

  return (
    <div role="alert" className="avis-global">
      {fallada === undefined ? null : (
        <div className="avis-global-caixa">
          <p className="[text-wrap:pretty] [overflow-wrap:anywhere]">
            {t('tires.perduda', { titol: fallada.titol })}
          </p>
          <div className="flex flex-wrap gap-x-9">
            <Link
              to={`/esdeveniment/${fallada.eventId}`}
              onClick={oblida}
              className="inline-flex min-h-[44px] items-center font-bold text-current underline decoration-2 underline-offset-4"
            >
              {t('tires.obre')}
            </Link>
            <button
              type="button"
              onClick={oblida}
              className="min-h-[44px] font-bold underline decoration-2 underline-offset-4"
            >
              {t('checkin.failed.ok')}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
