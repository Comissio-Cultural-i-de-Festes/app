import { useEffect, useState } from 'react'

import { inAppBrowser, isIos, isStandalone } from '@/lib/platform'

/**
 * Quan mostrar la pantalla d'instal·lació.
 *
 * El brief diu que és la pantalla amb més efecte sobre si la gent acaba tenint
 * l'app, així que apareix abans d'entrar i no després: a iOS l'app de la
 * pantalla d'inici té el seu propi emmagatzematge, i dir-li a algú que
 * instal·li després d'entrar vol dir que toca la icona i es troba desconnectat.
 *
 * No és un mur. Saltar-la continua a Safari, amb un avís d'una línia que caldrà
 * tornar a entrar des de la icona. Bloquejar la porta a la reunió d'octubre
 * seria pitjor que el problema que resol.
 */

const SNOOZE_KEY = 'comi.install.snoozedUntil'

const DAY_MS = 24 * 60 * 60 * 1000
/** «Ara no»: prou llarg per no empipar, prou curt per enxampar-los abans del
 *  primer esdeveniment. */
export const SNOOZE_LATER_MS = 7 * DAY_MS
/** «Ja ho tinc»: no ho podem verificar des de Safari, així que ens fiem de la
 *  seva paraula durant un temps. Si és cert, la icona és standalone i ja no
 *  pregunta mai més. */
export const SNOOZE_DONE_MS = 30 * DAY_MS

function readSnooze(): number {
  try {
    const raw = localStorage.getItem(SNOOZE_KEY)
    const until = raw === null ? 0 : Number(raw)
    return Number.isFinite(until) ? until : 0
  } catch {
    // Mode privat, o emmagatzematge bloquejat. No és motiu per amagar la pantalla.
    return 0
  }
}

export function snoozeInstall(forMs: number, now = Date.now()): void {
  try {
    localStorage.setItem(SNOOZE_KEY, String(now + forMs))
  } catch {
    // Res a fer: la pantalla tornarà a aparèixer la pròxima vegada.
  }
}

export function clearInstallSnooze(): void {
  try {
    localStorage.removeItem(SNOOZE_KEY)
  } catch {
    /* ignore */
  }
}

/**
 * El diàleg natiu d'instal·lació, quan el navegador l'ofereix.
 *
 * Android era la meitat del públic i no tenia cap camí: aquesta pantalla només
 * sortia a iOS, amb raó —els dos mock-ups són del Safari— però el resultat era
 * que a Android no sortia res, i el mini-infobar del Chrome es perd de seguida.
 *
 * `beforeinstallprompt` s'ha de capturar aviat i s'ha de guardar: el navegador
 * el dispara un cop, i `prompt()` només es pot cridar sobre l'esdeveniment
 * original. `preventDefault()` és el que amaga l'infobar del navegador perquè
 * el botó d'aquesta app sigui l'única oferta, en lloc de dues alhora.
 *
 * El listener es registra en importar el mòdul i no des d'un component:
 * l'esdeveniment arriba abans que React hagi muntat res.
 */
interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

/**
 * El diàleg concret que encara es pot obrir. Es gasta en obrir-lo.
 *
 * Va separat d'`everOffered` a posta: si la branca de la pantalla es tria amb
 * això, descartar el diàleg i tornar-hi ensenya a un Android els dos passos del
 * Safari i l'avís de tornar a entrar, cap dels dos cert al seu mòbil. Una cosa
 * que es consumeix no pot decidir qui ets.
 */
let deferred: InstallPromptEvent | null = null

/** Que aquest navegador n'ha ofert un. No l'esborra ningú. */
let everOffered = false

const listeners = new Set<() => void>()

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()
    deferred = e as InstallPromptEvent
    everOffered = true
    for (const notify of listeners) notify()
  })
}

/** Que el navegador ens ha donat un diàleg, i que encara no s'ha obert. */
export function hasNativeInstallPrompt(): boolean {
  return deferred !== null
}

/** Que aquest navegador instal·la apps, encara que el diàleg ja s'hagi gastat. */
export function offersNativeInstall(): boolean {
  return everOffered
}

/**
 * Avisa quan arriba. `shouldPromptInstall()` es llegeix un sol cop en muntar
 * l'app, i a Android l'esdeveniment sovint arriba després.
 */
export function onNativeInstallPrompt(cb: () => void): () => void {
  listeners.add(cb)
  return () => {
    listeners.delete(cb)
  }
}

/**
 * El mateix, per a una pantalla que ha de canviar de branca a mig camí.
 *
 * Chrome dispara `beforeinstallprompt` quan li va bé —poc després de la
 * càrrega, i més tard encara amb connexió lenta, que és el supòsit de tota
 * aquesta app. Llegint-ho un sol cop al muntatge, un Android que arribi un
 * instant abans que l'esdeveniment es quedava mirant dos passos de la barra
 * del Safari i un avís de tornar a entrar, cap dels dos cert al seu mòbil,
 * amb el botó bo desat a la memòria.
 *
 * Mateix patró que `useOnline`: primera lectura a l'inicialitzador i la
 * subscripció a un efecte que es dona de baixa.
 *
 * Llegeix `offersNativeInstall()` i no `hasNativeInstallPrompt()`: la branca ha
 * de dir quin navegador és, no si en aquest instant queda diàleg per obrir.
 */
export function useNativeInstallPrompt(): boolean {
  const [offers, setOffers] = useState(offersNativeInstall)

  useEffect(
    () =>
      onNativeInstallPrompt(() => {
        setOffers(offersNativeInstall())
      }),
    [],
  )

  return offers
}

/** `true` si l'ha acceptat. El diàleg només es pot obrir un cop. */
export async function promptNativeInstall(): Promise<boolean> {
  const event = deferred
  if (event === null) return false
  deferred = null
  await event.prompt()
  const { outcome } = await event.userChoice
  return outcome === 'accepted'
}

/**
 * iOS sempre, perquè allà la instal·lació ha d'anar ABANS del login —l'app de
 * la pantalla d'inici té el seu propi magatzem— i el navegador no hi ofereix
 * cap diàleg. A la resta, només quan n'hi ha un: sense diàleg no hi ha res a
 * ensenyar que no siguin instruccions d'un altre navegador.
 *
 * Dins del navegador integrat d'Instagram o Facebook, mai: els passos parlen
 * del Safari i allà no n'hi ha. La porta ja hi diu què fer.
 *
 * Tampoc si l'enllaç porta una invitació. El codi només viu a la
 * URL, la icona obre l'arrel (`start_url: '/'`) i el seu magatzem no veu res
 * del Safari: instal·lar primer era perdre el codi i entrar com a pendent. Amb
 * codi, doncs, la porta va primer i el bescanvi es fa aquí mateix, al Safari;
 * el compte queda actiu al servidor, i a la icona n'hi ha prou d'entrar un cop
 * més amb Google. La instal·lació torna a l'Inici, com a targeta.
 *
 * L'opció descartada era desar el codi i recuperar-lo a la icona. No hi ha on:
 * cap dels dos magatzems veu l'altre, i demanar a algú que el torni a enganxar
 * és exactament el pas que es perdia.
 *
 * A Android tampoc, encara que allà el magatzem sigui el mateix: acceptar el
 * diàleg natiu pot obrir l'app instal·lada, que arrenca a `/` igual que la
 * icona de l'iPhone, i el `?codi=` es queda a la pestanya que s'ha deixat
 * enrere. Android perd l'oferta en aquest primer pas —la hi torna a fer la
 * pròxima visita sense codi, i el navegador la té al menú—, i és el preu
 * acceptable: qui ha vingut amb una invitació ha vingut a entrar.
 */
export function shouldPromptInstall(
  now = Date.now(),
  { invited = false }: { readonly invited?: boolean } = {},
): boolean {
  if (invited) return false
  if (inAppBrowser() !== null) return false
  if (!isIos() && !hasNativeInstallPrompt()) return false
  if (isStandalone()) return false
  return now >= readSnooze()
}

/**
 * La mateixa oferta, a l'Inici i amb la sessió ja oberta.
 *
 * Només a l'iPhone i al Safari: és on hi ha passos a explicar i on qui ha entrat
 * amb una invitació no ha vist la pantalla. A Android el navegador té el seu
 * diàleg i la seva entrada de menú, i des de la icona no hi ha res a demanar.
 *
 * Comparteix el repòs amb la pantalla, a posta: «ara no» i «ja ho tinc fet» són
 * respostes a la pregunta, no a la forma que tenia.
 *
 * Tampoc mentre el codi de l'enllaç espera el bescanvi: instal·lar llavors és
 * obrir la icona sense codi i encara pendent, el forat que la porta davant de la
 * instal·lació tapava.
 */
export function shouldOfferInstallCard(
  now = Date.now(),
  { invited = false }: { readonly invited?: boolean } = {},
): boolean {
  if (invited) return false
  if (inAppBrowser() !== null) return false
  if (!isIos()) return false
  if (isStandalone()) return false
  return now >= readSnooze()
}
