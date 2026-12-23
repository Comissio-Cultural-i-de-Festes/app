import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { profileKeys } from '@/features/session/profile'
import { errorKey } from '@/lib/errors'
import { Button } from '@/ui/Button/Button'
import { Confirm } from '@/ui/Confirm/Confirm'
import { DoneLine } from '@/ui/Notice/DoneLine'

import { memberKeys, setMemberEstat } from './membersApi'

/** Donar de baixa o tornar a donar d'alta. No esborra res. */
export function EstatSociBlock({
  userId,
  nombre,
  estat,
}: {
  readonly userId: string
  readonly nombre: string
  readonly estat: 'actiu' | 'baixa'
}) {
  const { t } = useTranslation()
  const client = useQueryClient()
  const [confirming, setConfirming] = useState(false)
  const [done, setDone] = useState<string | null>(null)

  const change = useMutation({
    mutationFn: (nou: 'actiu' | 'baixa') => setMemberEstat(userId, nou),
    onSuccess: async (_data, nou) => {
      setDone(
        `${nombre} · ${nou === 'baixa' ? t('junta.members.gone') : t('junta.members.active')}`,
      )
      setConfirming(false)
      await Promise.all([
        client.invalidateQueries({ queryKey: memberKeys.list() }),
        client.invalidateQueries({ queryKey: profileKeys.of(userId) }),
      ])
    },
  })

  return (
    <section className="mt-12 border-t border-surface-4 pt-6">
      {estat === 'baixa' ? (
        <Button
          variant="secondary"
          disabled={change.isPending}
          onClick={() => {
            setDone(null)
            change.mutate('actiu')
          }}
        >
          {t('junta.members.bringBack')}
        </Button>
      ) : confirming ? (
        <Confirm
          cta={t('junta.members.signOut')}
          cancel={t('actions.cancel')}
          busy={change.isPending}
          onConfirm={() => {
            change.mutate('baixa')
          }}
          onCancel={() => {
            setConfirming(false)
          }}
        >
          <p className="text-sm-lo text-[var(--ds-text-muted-lo)] [text-wrap:pretty]">
            {t('junta.members.signOutSure')}
          </p>
        </Confirm>
      ) : (
        <button
          type="button"
          onClick={() => {
            setDone(null)
            setConfirming(true)
          }}
          className="min-h-[44px] text-lg font-bold text-fg underline underline-offset-4"
        >
          {t('junta.members.signOut')}
        </button>
      )}
      <DoneLine className="pt-6" message={done} />
      {change.isError ? (
        <p role="alert" className="pt-6 text-md font-bold text-error [text-wrap:pretty]">
          {t(errorKey(change.error))}
        </p>
      ) : null}
    </section>
  )
}
