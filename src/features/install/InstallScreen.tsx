import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/ui/Button/Button'
import { Titol } from '@/ui/Cartell/Titol'
import { Wordmark } from '@/ui/Logo/Logo'

import { IosInstallSteps } from './IosInstallSteps'
import {
  SNOOZE_DONE_MS,
  promptNativeInstall,
  snoozeInstall,
  useNativeInstallPrompt,
} from './installGate'

/**
 * Va abans d'entrar perquè a iOS l'app instal·lada té un magatzem propi. Amb invitació,
 * després. Es pot saltar.
 */

export interface InstallScreenProps {
  readonly onDone: () => void
  readonly onLater: () => void
}

export function InstallScreen({ onDone, onLater }: InstallScreenProps) {
  const { t } = useTranslation()
  const native = useNativeInstallPrompt()
  // La branca la tria el navegador; el botó, si queda diàleg per obrir. Amb el
  // diàleg gastat —l'ha descartat— la pantalla no ha de tornar als passos del
  // Safari: el que li queda és dir que ja ho té fet.
  const [spent, setSpent] = useState(false)
  // A iOS no es pot entrar des d'aquí: la sessió quedaria a Safari.
  const [opened, setOpened] = useState(false)

  // Amb diàleg natiu no calen els passos de Safari ni l'avís de tornar a entrar.
  if (native) {
    return (
      // `my-auto` i no `justify-center`, que amb scroll retalla el contingut per dalt.
      <main
        className={
          'flex min-h-dvh flex-col overflow-y-auto bg-app px-[var(--ds-gutter)] ' +
          'pt-[max(calc(var(--ds-safe-top)+8px),12px)] pb-[calc(var(--ds-safe-bottom)+24px)]'
        }
      >
        <div className="my-auto">
          <div className="@container max-w-[430px]">
            <Titol
              as="h1"
              text={t('install.title')}
              alt={0.4}
              linies={3}
              className="text-brand-icon"
            />
          </div>
          <p className="mt-[14px] text-lg text-fg-secondary [text-wrap:pretty]">
            {t('install.android.lede')}
          </p>

          <div className="mt-10">
            {spent ? (
              <Button onClick={onDone}>{t('install.done')}</Button>
            ) : (
              <Button
                onClick={() => {
                  // Acceptar-lo tanca la pantalla. Descartar-lo la deixa on
                  // era, però el diàleg ja no tornarà: el botó passa a ser el
                  // «ja ho tinc fet», que és l'única sortida que queda.
                  void promptNativeInstall().then((accepted) => {
                    if (accepted) onDone()
                    else setSpent(true)
                  })
                }}
              >
                {t('install.android.cta')}
              </Button>
            )}
          </div>

          <button
            type="button"
            onClick={onLater}
            className={
              'mt-5 min-h-[44px] w-full cursor-pointer border-0 bg-transparent text-center ' +
              'text-md-lo font-semibold text-fg-muted [text-wrap:balance]'
            }
          >
            {t('install.later')}
          </button>
        </div>
      </main>
    )
  }

  if (opened) {
    return (
      <main
        className={
          'flex min-h-dvh flex-col bg-app px-[var(--ds-gutter)] ' +
          'pt-[max(calc(var(--ds-safe-top)+8px),12px)] pb-[calc(var(--ds-safe-bottom)+24px)]'
        }
      >
        <div className="my-auto">
          <Wordmark size={72} />
          <h1 className="display mt-10 text-d-lg">{t('install.opened.title')}</h1>
          <p className="mt-[14px] text-lg text-fg-secondary [text-wrap:pretty]">
            {t('install.opened.body')}
          </p>
          <button
            type="button"
            onClick={onDone}
            className={
              'mt-10 min-h-[44px] w-full cursor-pointer border-0 bg-transparent text-left ' +
              'text-md-lo font-semibold text-fg-muted [text-wrap:balance]'
            }
          >
            {t('install.opened.stay')}
          </button>
        </div>
      </main>
    )
  }

  return (
    // Sense `overflow-y-auto`: trencaria el `sticky` del peu.
    <main className="flex min-h-dvh flex-col bg-app">
      <div className={'px-[var(--ds-gutter)] pt-[max(calc(var(--ds-safe-top)+8px),12px)] pb-10'}>
        <div className="@container max-w-[430px]">
          <Titol
            as="h1"
            text={t('install.title')}
            alt={0.4}
            linies={3}
            className="text-brand-icon"
          />
        </div>
        <p className="mt-[14px] text-lg text-fg-secondary [text-wrap:pretty]">
          {t('install.lede')}
        </p>

        <IosInstallSteps />

        {/* Per què es pot saltar, dit abans que es descobreixi a la icona. Va al
            final del contingut i no al peu, on taparia la pantalla; aquí queda
            just sobre el botó que explica. */}
        <p className="mt-9 text-center text-sm text-fg-muted-lo [text-wrap:pretty]">
          {t('install.laterWarning')}
        </p>
      </div>

      {/* El peu és fix perquè les sortides es vegin sense fer scroll. */}
      <div
        className={
          'sticky bottom-0 z-10 mt-auto border-t border-surface-6 bg-[var(--ds-scrim-bar)] ' +
          'px-[var(--ds-gutter)] pt-7 pb-[calc(var(--ds-safe-bottom)+10px)] backdrop-blur-[14px]'
        }
      >
        <Button
          onClick={() => {
            // Ara i no al «seguir al navegador»: la majoria tancarà la pestanya
            // i obrirà la icona, que és el que se li demana, i aquest Safari
            // no els ha de tornar a fer la pregunta si un dia hi tornen.
            snoozeInstall(SNOOZE_DONE_MS)
            setOpened(true)
          }}
        >
          {t('install.done')}
        </Button>

        <button
          type="button"
          onClick={onLater}
          className={
            'mt-3 min-h-[44px] w-full cursor-pointer border-0 bg-transparent text-center ' +
            'text-md-lo font-semibold text-fg-muted [text-wrap:balance]'
          }
        >
          {t('install.later')}
        </button>
      </div>
    </main>
  )
}
