import { type ComponentType, useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/ui/Button/Button'

import { Heading } from './Heading'

/** Fora del component: en tornar a la portada ja hi és, i la pàgina no fa un salt. */
let loaded: ComponentType | null = null

/**
 * A part perquè la portada és a la precache de tothom i això no funciona sense
 * cobertura. Sense `lazy()`, que recorda la fallada fins que es recarrega; una app instal·lada no
 * té botó de recarregar.
 */
export function AnteriorsADemanda() {
  const { t } = useTranslation()
  const [Block, setBlock] = useState<ComponentType | null>(() => loaded)
  const [state, setState] = useState<'loading' | 'retrying' | 'failed'>('loading')

  const load = useCallback(
    () =>
      import('./AnteriorsBlock').then((m) => {
        loaded = m.AnteriorsBlock
        setBlock(() => m.AnteriorsBlock)
      }),
    [],
  )

  useEffect(() => {
    if (loaded !== null) return
    load().catch(() => {
      setState('failed')
    })
  }, [load])

  if (Block !== null) return <Block />
  if (state === 'loading') return null

  return (
    <>
      <Heading title={t('junta.home.anteriors')} sub={t('junta.home.arxiuFailed')} />
      <div className="px-[var(--ds-gutter)] pt-6">
        <Button
          variant="secondary"
          disabled={state === 'retrying'}
          onClick={() => {
            setState('retrying')
            load().catch(() => {
              setState('failed')
              // Si hi ha una versió nova, aquest tros ja no existeix enlloc.
              if (navigator.onLine) window.location.reload()
            })
          }}
        >
          {t(state === 'retrying' ? 'junta.home.doorRetrying' : 'actions.retry')}
        </Button>
      </div>
    </>
  )
}
