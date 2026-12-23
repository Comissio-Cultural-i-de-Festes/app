import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { errorKey } from '@/lib/errors'
import { Sheet, SheetClose } from '@/ui/Sheet/Sheet'

import { type ReportReason, reportPhoto } from './api'
import { Button } from '@/ui/Button/Button'

/** La denúncia és anònima excepte per a la junta, perquè algú s'atreveixi a fer-la. */

const REASONS: readonly ReportReason[] = ['hi_surto', 'no_es_d_aquella_nit', 'altra']

export function ReportSheet({
  photoId,
  onClose,
}: {
  readonly photoId: string
  readonly onClose: () => void
}) {
  const { t } = useTranslation()
  const [reason, setReason] = useState<ReportReason>('hi_surto')

  const send = useMutation({
    mutationFn: () => reportPhoto(photoId, reason),
    onSuccess: onClose,
  })

  return (
    <Sheet label={t('gallery.report.title')} onClose={onClose}>
      <div className="flex items-start justify-between gap-5">
        <h2 className="pt-3 text-lg font-bold [text-wrap:pretty]">{t('gallery.report.title')}</h2>
        <SheetClose onClose={onClose} />
      </div>

      <div className="mt-6 grid gap-4">
        {REASONS.map((r) => (
          <button
            key={r}
            type="button"
            aria-pressed={reason === r}
            onClick={() => {
              setReason(r)
            }}
            className={
              'flex min-h-[44px] items-center justify-between gap-5 border px-8 py-7 text-left ' +
              'text-base font-semibold ' +
              (reason === r
                ? 'border-fg bg-fg text-app'
                : 'border-[var(--ds-border-input)] text-fg-secondary')
            }
          >
            {t(`gallery.report.${r}`)}
            {reason === r ? <span aria-hidden="true">✓</span> : null}
          </button>
        ))}
      </div>

      <Button
        className="mt-7"
        disabled={send.isPending}
        onClick={() => {
          send.mutate()
        }}
      >
        {send.isPending ? t('state.loading') : t('gallery.report.send')}
      </Button>

      {send.isError ? (
        <p role="alert" className="mt-5 text-md font-bold text-error [text-wrap:pretty]">
          {t(errorKey(send.error))}
        </p>
      ) : null}

      <p className="mt-6 text-sm-lo text-fg-muted-lo [text-wrap:pretty]">
        {t('gallery.report.note')}
      </p>
    </Sheet>
  )
}
