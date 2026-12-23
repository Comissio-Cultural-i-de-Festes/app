import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ensureSubscriptionSaved, pushState, subscribeToPush } from '@/features/event/push'
import { ROW } from '@/ui/Row/Row'

/** La fila d'Ajustos amb l'estat dels avisos d'aquest mòbil. */
export function AvisosMobilRow() {
  const { t } = useTranslation()
  const [state, setState] = useState(pushState)
  const [desat, setDesat] = useState(true)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)

  // Permís donat no vol dir subscrit. Sense xarxa no es pot saber i no es toca res.
  useEffect(() => {
    if (state !== 'granted' || !navigator.onLine) return
    let viu = true
    void ensureSubscriptionSaved().then((ok) => {
      if (viu) setDesat(ok)
    })
    return () => {
      viu = false
    }
  }, [state])

  // El permís també es canvia des dels ajustos del mòbil.
  useEffect(() => {
    const mira = () => {
      if (document.visibilityState === 'visible') setState(pushState())
    }
    document.addEventListener('visibilitychange', mira)
    return () => {
      document.removeEventListener('visibilitychange', mira)
    }
  }, [])

  if (state === null) return null

  const on = state === 'granted' && desat
  const text = (
    <span className="min-w-0 flex-1">
      <span className="block text-base font-semibold">{t('profile.settings.push.label')}</span>
      <span className="mt-[3px] block text-sm-lo text-[var(--ds-text-muted-lo)] [text-wrap:pretty]">
        {t(`profile.settings.push.${on ? 'on' : state === 'denied' ? 'blocked' : 'off'}`)}
      </span>
    </span>
  )

  if (on || state === 'denied') return <div className={ROW}>{text}</div>

  return (
    <>
      <button
        type="button"
        disabled={busy}
        onClick={() => {
          setBusy(true)
          setFailed(false)
          void subscribeToPush().then((result) => {
            setBusy(false)
            setState(pushState())
            setDesat(result.ok)
            setFailed(!result.ok && result.reason === 'failed')
          })
        }}
        className={`${ROW} w-full text-left`}
      >
        {text}
        <span className="flex-none text-md font-bold text-brand-label">
          {busy ? t('state.updating') : t('profile.settings.push.cta')}
        </span>
      </button>
      {failed ? (
        <p role="alert" className="pt-4 text-md font-bold text-error [text-wrap:pretty]">
          {t('profile.settings.push.failed')}
        </p>
      ) : null}
    </>
  )
}
