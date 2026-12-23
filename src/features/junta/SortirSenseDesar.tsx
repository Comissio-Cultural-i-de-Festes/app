import { useTranslation } from 'react-i18next'

import { useAskBeforeLeaving } from '@/features/event/useAskBeforeLeaving'
import { Confirm } from '@/ui/Confirm/Confirm'
import { Sheet } from '@/ui/Sheet/Sheet'

/** Amb canvis sense desar, tocar un enllaç pregunta abans de marxar. */
export function SortirSenseDesar({ dirty }: { readonly dirty: boolean }) {
  const { t } = useTranslation()
  const leave = useAskBeforeLeaving(dirty)
  if (!leave.asking) return null
  return (
    <Sheet label={t('junta.form.leaveSure')} onClose={leave.stay}>
      <Confirm
        cta={t('junta.form.leaveCta')}
        cancel={t('junta.form.keepEditing')}
        onConfirm={leave.go}
        onCancel={leave.stay}
      >
        <p className="text-lg font-bold [text-wrap:pretty]">{t('junta.form.leaveSure')}</p>
      </Confirm>
    </Sheet>
  )
}
