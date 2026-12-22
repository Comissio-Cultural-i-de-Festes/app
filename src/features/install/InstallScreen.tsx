import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { brand } from '@/config/brand'
import { Button } from '@/ui/Button/Button'
import { Titol } from '@/ui/Cartell/Titol'
import { LogoMark, Wordmark } from '@/ui/Logo/Logo'

import { IosInstallSteps } from './IosInstallSteps'
import {
  SNOOZE_DONE_MS,
  promptNativeInstall,
  snoozeInstall,
  useNativeInstallPrompt,
} from './installGate'

/**
 * Afegir l'app a la pantalla d'inici.
 *
 * El brief diu que aquesta és la pantalla amb més efecte sobre l'adopció, així
 * que es construeix com a pantalla i no com un avís. Apareix abans d'entrar,
 * perquè a iOS l'app de la pantalla d'inici té el seu propi emmagatzematge: si
 * s'instal·la després d'entrar, la icona s'obre amb la sessió tancada.
 *
 * Excepte quan l'enllaç porta una invitació. Llavors la porta va primer, i això
 * torna després com a `InstallCard` a la pantalla d'inici: vegeu
 * `shouldPromptInstall` per saber per què el codi no sobreviuria el viatge.
 *
 * Es pot saltar. «Ara no» continua a Safari amb un avís d'una línia que caldrà
 * tornar a entrar des de la icona, i torna d'aquí a una setmana.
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
  // «Ja ho tinc fet» a l'iPhone no pot portar a la porta: la porta d'aquí és la
  // del Safari, i entrar-hi és deixar la sessió al magatzem que la icona no
  // veu. El que toca és dir-li on ha d'anar, i deixar quedar-s'hi a qui vulgui.
  const [opened, setOpened] = useState(false)

  // Amb diàleg natiu no hi ha res a explicar: els dos passos d'aquesta
  // pantalla són del Safari, i ensenyar-los a algú que té un botó que instal·la
  // l'app de debò seria ensenyar-li com fer-ho al mòbil d'algú altre.
  //
  // Tampoc l'avís de tornar a entrar: allà on hi ha diàleg, la instal·lació no
  // canvia de magatzem. És un fet de l'iPhone, no de totes les instal·lacions.
  if (native) {
    return (
      // `my-auto` en lloc de `justify-center`, i el motiu és una trampa, no un
      // símptoma: `justify-center` en un flex que fa scroll retalla per dalt
      // quan el contingut no hi cap, i el que queda amunt no es pot abastar ni
      // amb `scrollTop = 0`. Mesurat aquí: −74 px, el titular sencer fora.
      //
      // Avui no passa, perquè `min-h-dvh` deixa créixer la caixa i qui fa
      // scroll acaba sent el document. Però n'hi ha prou que algú fixi
      // l'alçada —o que un navegador ho faci per ell amb el teclat obert— per
      // caure-hi, i aquesta és l'única pantalla del camí d'Android. `my-auto`
      // centra igual quan hi ha espai i no pot amagar res quan no n'hi ha.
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

          <section className="mt-[26px] flex items-center gap-8 border border-surface-7 bg-surface-2 px-[18px] py-8">
            <div className="flex flex-none flex-col items-center gap-4">
              <LogoMark size={62} />
              <span className="text-xs-lo font-medium text-fg-secondary">{brand.shortName}</span>
            </div>
            <p className="flex-1 text-md text-fg-secondary [text-wrap:pretty]">
              {t('install.iconPreview')}
            </p>
          </section>

          <div className="mt-10">
            {spent ? (
              <Button size="lg" onClick={onDone}>
                {t('install.done')}
              </Button>
            ) : (
              <Button
                size="lg"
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
    // Sense `overflow-y-auto`, a diferència de la branca d'Android: el peu és
    // `sticky`, i un contenidor amb overflow passa a ser el seu marc de
    // referència. Com que `min-h-dvh` el deixa créixer i qui fa scroll és el
    // document, el peu es quedaria al final del contingut com si no hi fos.
    <main className="flex min-h-dvh flex-col bg-app">
      <div
        className={
          // Vuit píxels per damunt del safe-area, com HomeScreen i ScannerScreen.
          // Hi havia `pt-[var(--ds-safe-top)]` i, concatenat, un `pt-2`: guanyava
          // el primer —surt més tard al CSS generat— i el segon era codi mort. El
          // titular quedava enganxat a la barra d'estat sense cap coixí, i la
          // branca nativa no tenia ni safe-area.
          'px-[var(--ds-gutter)] pt-[max(calc(var(--ds-safe-top)+8px),12px)] pb-10'
        }
      >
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

        {/* El que estan a punt d'acabar tenint. El pas anterior els demana buscar una
            fila en una fulla del sistema; aquest els diu com és l'èxit, perquè
            sàpiguen quan l'han trobat. */}
        <section className="mt-[26px] flex items-center gap-8 border border-surface-7 bg-surface-2 px-[18px] py-8">
          <div className="flex flex-none flex-col items-center gap-4">
            <LogoMark size={62} />
            <span className="text-xs-lo font-medium text-fg-secondary">{brand.shortName}</span>
          </div>
          <p className="flex-1 text-md text-fg-secondary [text-wrap:pretty]">
            {t('install.iconPreview')}
          </p>
        </section>

        <section className="mt-[22px] border-y border-surface-7 px-[18px] py-8">
          <h2 className="eyebrow text-[var(--ds-brand-accent-hi)]">{t('install.payoff.title')}</h2>
          <p className="mt-[10px] text-base text-fg-secondary [text-wrap:pretty]">
            {t('install.payoff.body')}
          </p>
        </section>

        {/* The reason skipping is allowed at all, said out loud rather than
            discovered later at the icon. Al final del contingut i no al peu:
            allà eren tres línies més tapant la pantalla tota l'estona, i
            quan s'arriba aquí a baix queda just damunt del botó que explica. */}
        <p className="mt-9 text-center text-sm text-fg-muted-lo [text-wrap:pretty]">
          {t('install.laterWarning')}
        </p>
      </div>

      {/* Fixats al peu. Al final del contingut quedaven a 936 i 1008 px d'una
          pàgina de 1143, o sigui que en un iPhone qualsevol no es veia cap de
          les dues sortides sense fer scroll, i qui no en veu cap tanca la
          pestanya. El vel és el de la barra de punts de la porta. */}
      <div
        className={
          'sticky bottom-0 z-10 mt-auto border-t border-surface-6 bg-[var(--ds-scrim-bar)] ' +
          'px-[var(--ds-gutter)] pt-7 pb-[calc(var(--ds-safe-bottom)+10px)] backdrop-blur-[14px]'
        }
      >
        <Button
          size="lg"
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
