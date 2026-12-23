import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { profileKeys } from '@/features/session/profile'
import { errorKey } from '@/lib/errors'
import { Button } from '@/ui/Button/Button'
import { Confirm } from '@/ui/Confirm/Confirm'

import { setExtern } from './externApi'

/**
 * Per a qui va inventar-se una escola o s'ha equivocat: compta al rànquing. Amb
 * confirmació, perquè marcar esborra escola, grau i curs.
 */
export function ExternBlock({
  userId,
  extern,
}: {
  readonly userId: string
  readonly extern: boolean
}) {
  const { t } = useTranslation()
  const client = useQueryClient()
  const [obert, setObert] = useState(false)

  const canvia = useMutation({
    mutationFn: () => setExtern(userId, !extern),
    onSuccess: async () => {
      setObert(false)
      await client.invalidateQueries({ queryKey: profileKeys.of(userId) })
      // El rànquing d'escoles i el tauler compten qui té escola.
      await client.invalidateQueries({ queryKey: ['ranking'] })
      await client.invalidateQueries({ queryKey: ['junta'] })
    },
  })

  return (
    <section className="mt-10 border border-surface-8 bg-surface-2 p-9">
      <h2 className="eyebrow text-fg">{t('junta.extern.title')}</h2>
      <p className="mt-4 text-sm text-fg-secondary [text-wrap:pretty]">
        {t(extern ? 'junta.extern.isExtern' : 'junta.extern.isNot')}
      </p>

      {obert ? (
        <Confirm
          className="mt-6"
          cta={t(extern ? 'junta.extern.unmark' : 'junta.extern.mark')}
          cancel={t('actions.cancel')}
          busy={canvia.isPending}
          onConfirm={() => {
            canvia.mutate()
          }}
          onCancel={() => {
            setObert(false)
            canvia.reset()
          }}
        >
          {extern ? (
            <p className="text-sm font-semibold text-fg [text-wrap:pretty]">
              {t('junta.extern.unmarkHint')}
            </p>
          ) : null}
        </Confirm>
      ) : (
        <Button
          variant="secondary"
          className="mt-6"
          onClick={() => {
            setObert(true)
          }}
        >
          {t(extern ? 'junta.extern.unmark' : 'junta.extern.mark')}
        </Button>
      )}

      {canvia.isError ? (
        <p role="alert" className="mt-4 text-md font-bold text-error [text-wrap:pretty]">
          {t(errorKey(canvia.error))}
        </p>
      ) : null}
    </section>
  )
}
