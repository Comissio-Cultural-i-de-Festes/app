import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { DbError } from '@/lib/db'
import { errorKey } from '@/lib/errors'
import { invalidateAccess } from '@/lib/signedQuery'
import { rpc } from '@/lib/supabase'
import { Button } from '@/ui/Button/Button'
import { TextField } from '@/ui/Field/Field'
import { Sheet, SheetClose } from '@/ui/Sheet/Sheet'

/**
 * Bescanviar un codi quan ja has entrat. No es diu per què ha fallat, perquè un codi no es pugui
 * sondejar. En acabar s'invalida tota la cau: la RLS havia tornat buit tot el que es va llegir com
 * a pendent.
 */

interface RedeemResult {
  readonly ok: boolean
  readonly motiu?: string
}

/** Un codi que el servidor no vol. No és un error de xarxa i no és un 42501. */
class BadCode extends Error {
  constructor() {
    super('invite refused')
    this.name = 'BadCode'
  }
}

export function InviteCodeSheet({ onClose }: { readonly onClose: () => void }) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const fieldId = useId()
  const [code, setCode] = useState('')

  const redeem = useMutation({
    mutationFn: async (codi: string) => {
      const { data, error } = await rpc<RedeemResult>('redeem_invite', { p_codi: codi })
      if (error) throw new DbError(error)
      // La RPC no llança error amb un codi dolent: torna `{ok: false}`.
      if (data?.ok !== true) throw new BadCode()
    },
    onSuccess: async () => {
      // Es refresca tot menys les URL signades que ja funcionaven (vegeu `invalidateAccess`).
      await invalidateAccess(queryClient)
      onClose()
    },
  })

  const trimmed = code.trim()

  return (
    <Sheet label={t('pending.codeTitle')} onClose={onClose}>
      <div className="flex items-start justify-between gap-5">
        <div className="min-w-0 flex-1">
          <p className="display text-d-xs leading-[1.05] [text-wrap:balance]">
            {t('pending.codeTitle')}
          </p>
          <p className="mt-4 text-sm leading-[1.4] text-fg-muted [text-wrap:pretty]">
            {t('pending.codeBody')}
          </p>
        </div>
        <SheetClose onClose={onClose} />
      </div>

      <form
        className="mt-9"
        onSubmit={(e) => {
          e.preventDefault()
          if (trimmed !== '') redeem.mutate(trimmed)
        }}
        noValidate
      >
        <TextField
          id={fieldId}
          label={t('pending.codeLabel')}
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder={t('pending.codePlaceholder')}
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
          enterKeyHint="go"
          required
        />

        <div className="mt-6">
          <Button type="submit" disabled={trimmed === '' || redeem.isPending}>
            {redeem.isPending ? t('pending.codeSending') : t('pending.codeCta')}
          </Button>
        </div>
      </form>

      {/* Un 42501 aquí és una invitació exhaurida entremig: el mateix cas que un codi dolent. */}
      {redeem.error ? (
        <p role="alert" className="mt-5 text-md font-bold text-error [text-wrap:pretty]">
          {redeem.error instanceof BadCode ||
          (redeem.error instanceof DbError && redeem.error.code === '42501')
            ? t('pending.codeBad')
            : t(errorKey(redeem.error))}
        </p>
      ) : null}
    </Sheet>
  )
}
