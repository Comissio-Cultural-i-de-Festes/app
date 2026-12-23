import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { profileKeys } from '@/features/session/profile'
import { useUserId } from '@/features/session/useUserId'
import { errorKey } from '@/lib/errors'
import { Avatar } from '@/ui/Avatar/Avatar'

import { memberKeys } from './membersApi'
import { type RoleRow, roleKeys, transferOwner } from './rolesApi'
import { Button } from '@/ui/Button/Button'

/**
 * Traspàs en dos passos i amb casella perquè no es pot desfer. Una sola RPC (migració
 * 43) per no quedar amb zero o dos owners.
 */

const GUTTER = 'px-[var(--ds-gutter)]'

export function TransferBlock({ admins }: { readonly admins: readonly RoleRow[] }) {
  const { t } = useTranslation()
  const client = useQueryClient()
  const userId = useUserId()

  const [chosen, setChosen] = useState<RoleRow | null>(null)
  const [agreed, setAgreed] = useState(false)
  const [open, setOpen] = useState(false)

  const transfer = useMutation({
    mutationFn: (id: string) => transferOwner(id),
    onSuccess: async () => {
      setChosen(null)
      setAgreed(false)
      setOpen(false)
      await client.invalidateQueries({ queryKey: profileKeys.of(userId) })
      await client.invalidateQueries({ queryKey: roleKeys.admins() })
      await client.invalidateQueries({ queryKey: roleKeys.changes() })
      await client.invalidateQueries({ queryKey: memberKeys.list() })
    },
  })

  if (!open) {
    return (
      <section className={`mt-12 border-t border-surface-5 pt-9 ${GUTTER}`}>
        <h2 className="eyebrow text-fg [text-wrap:balance]">{t('junta.roles.transfer.title')}</h2>
        <p className="mt-5 text-sm leading-[1.4] text-fg-muted [text-wrap:pretty]">
          {t('junta.roles.transfer.why')}
        </p>
        <Button variant="secondary" className="mt-8" onClick={() => setOpen(true)}>
          {t('junta.roles.transfer.start')}
        </Button>
      </section>
    )
  }

  return (
    <section className={`mt-12 border-t border-surface-5 pt-9 ${GUTTER}`}>
      <p className="eyebrow-sm text-fg-muted">{t('junta.roles.transfer.step1')}</p>

      {admins.length === 0 ? (
        // Sense cap admin cal nomenar-ne un primer, amb el botó de sobre.
        <p className="mt-6 text-md text-fg-muted [text-wrap:pretty]">
          {t('junta.roles.transfer.noAdmins')}
        </p>
      ) : (
        <ul className="mt-6 border-[1.5px] border-[var(--ds-border-input)] bg-surface-1">
          {admins.map((row, i) => (
            <li key={row.id}>
              <button
                type="button"
                onClick={() => {
                  setChosen(row)
                  setAgreed(false)
                }}
                className={
                  'flex min-h-[56px] w-full items-center gap-4 px-6 py-5 text-left ' +
                  (i < admins.length - 1 ? 'border-b border-surface-4 ' : '') +
                  (chosen?.id === row.id ? 'bg-brand-cta text-on-brand' : '')
                }
              >
                <Avatar src={row.avatar_url} size={36} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-base font-semibold">{row.nombre}</span>
                  <span
                    className={
                      'mt-[2px] block text-sm-lo ' +
                      (chosen?.id === row.id ? '' : 'text-fg-muted-lo')
                    }
                  >
                    {t('junta.roles.role.admin')}
                    {row.escola === null ? '' : ` · ${t(`escola.${row.escola}`)}`}
                  </span>
                </span>
                <span
                  className={
                    'flex-none text-md font-bold underline underline-offset-4 ' +
                    (chosen?.id === row.id ? '' : 'text-fg')
                  }
                >
                  {chosen?.id === row.id
                    ? t('junta.roles.transfer.chosen')
                    : t('junta.roles.transfer.choose')}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      <p className="mt-5 text-sm-lo leading-[1.4] text-fg-muted-lo [text-wrap:pretty]">
        {t('junta.roles.transfer.adminsOnly')}
      </p>

      {chosen === null ? null : (
        <div className="mt-12 border-t border-surface-5 pt-9">
          <p className="eyebrow-sm text-warning-deep">{t('junta.roles.transfer.step2')}</p>

          <div className="mt-6 bg-surface-3 px-9 py-8">
            <p className="display text-d-xs leading-[1.05] [text-wrap:balance]">
              {t('junta.roles.transfer.willBe', { name: chosen.nombre })}
            </p>
            <p className="mt-5 text-md leading-[1.4] text-fg-secondary [text-wrap:pretty]">
              {t('junta.roles.transfer.consequence')}
            </p>

            <button
              type="button"
              role="checkbox"
              aria-checked={agreed}
              onClick={() => setAgreed(!agreed)}
              className="mt-7 flex w-full items-center gap-5 border-t border-surface-6 pt-6 text-left"
            >
              <span
                aria-hidden="true"
                className={
                  'grid size-[24px] flex-none place-items-center border-[1.5px] border-warning text-sm font-extrabold ' +
                  (agreed ? 'bg-warning text-on-state' : 'text-transparent')
                }
              >
                ✓
              </span>
              <span className="flex-1 text-sm leading-[1.35] text-fg-secondary [text-wrap:pretty]">
                {t('junta.roles.transfer.agreed', { name: chosen.nombre })}
              </span>
            </button>
          </div>

          <Button
            variant="secondary"
            className="mt-8"
            disabled={!agreed || transfer.isPending}
            onClick={() => transfer.mutate(chosen.id)}
          >
            {transfer.isPending
              ? t('state.saving')
              : t('junta.roles.transfer.confirm', { name: chosen.nombre })}
          </Button>

          {transfer.isError ? (
            <p role="alert" className="mt-5 text-md font-bold text-error [text-wrap:pretty]">
              {t(errorKey(transfer.error))}
            </p>
          ) : null}
        </div>
      )}

      <button
        type="button"
        onClick={() => {
          setOpen(false)
          setChosen(null)
          setAgreed(false)
        }}
        className="mt-6 flex min-h-[48px] w-full items-center justify-center font-body text-lg font-bold text-fg underline underline-offset-4"
      >
        {t('junta.roles.leaveIt')}
      </button>
    </section>
  )
}
