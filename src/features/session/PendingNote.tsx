import { use, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { InviteCodeSheet } from './InviteCodeSheet'
import { BandaObertaContext } from './pendingState'
import { useAccess } from './useMyProfile'

/**
 * La línia que veu un pendent on hi hauria recomptes i botons, amb el camí al codi. Per a una baixa
 * no es pinta.
 */
export function PendingNote({ className = '' }: { readonly className?: string }) {
  const { t } = useTranslation()
  const { pending } = useAccess()
  const [asking, setAsking] = useState(false)
  const bandaOberta = use(BandaObertaContext)

  if (!pending) return null

  return (
    <>
      <div className={className}>
        <p className="text-md-lo leading-[1.4] text-fg-muted [text-wrap:pretty]">
          {t('pending.note')}
        </p>
        {bandaOberta ? null : (
          <button
            type="button"
            onClick={() => {
              setAsking(true)
            }}
            className="-ml-2 inline-flex min-h-[44px] items-center px-2 text-md-lo font-bold text-brand-label"
          >
            {t('pending.haveCode')}
          </button>
        )}
      </div>
      {asking ? (
        <InviteCodeSheet
          onClose={() => {
            setAsking(false)
          }}
        />
      ) : null}
    </>
  )
}
