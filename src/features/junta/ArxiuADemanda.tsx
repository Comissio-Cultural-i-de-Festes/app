import { type ComponentType, useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/ui/Button/Button'

import { Heading } from './Heading'

/** Fora del component: en tornar al rebedor ja hi és, i la pàgina no fa un salt. */
let loaded: ComponentType | null = null

/**
 * Els avisos i les anteriors, que arriben a part (`Arxiu.tsx` diu per què).
 *
 * Sense `lazy()`, que recorda la primera fallada fins que es recarrega la pàgina, i
 * una app instal·lada no té botó de recarregar. Aquí es torna a demanar.
 */
export function ArxiuADemanda() {
  const { t } = useTranslation()
  const [Arxiu, setArxiu] = useState<ComponentType | null>(() => loaded)
  const [state, setState] = useState<'loading' | 'retrying' | 'failed'>('loading')

  const load = useCallback(
    () =>
      import('./Arxiu').then((m) => {
        loaded = m.Arxiu
        setArxiu(() => m.Arxiu)
      }),
    [],
  )

  useEffect(() => {
    if (loaded !== null) return
    load().catch(() => {
      setState('failed')
    })
  }, [load])

  if (Arxiu !== null) return <Arxiu />
  if (state === 'loading') return null

  return (
    <>
      <Heading title={t('junta.home.estats.title')} sub={t('junta.home.arxiuFailed')} />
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
