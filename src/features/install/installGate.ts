import { useEffect, useState } from 'react'

import { inAppBrowser, isIos, isStandalone } from '@/lib/platform'

/**
 * Va abans d'entrar perquè a iOS l'app instal·lada té un magatzem propi. Es pot saltar.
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
 * `beforeinstallprompt` salta un cop i abans de muntar React: es captura en importar el
 * mòdul.
 */
interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

/**
 * Separat d'`everOffered`: el diàleg es gasta i això no pot decidir quina pantalla
 * surt.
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
 * Chrome pot disparar l'esdeveniment després de muntar. Llegeix
 * `offersNativeInstall()`: cal saber quin navegador és, no si queda diàleg.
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
 * A iOS va abans del login; a la resta, només amb diàleg natiu. Mai dins d'altres apps
 * ni amb codi d'invitació, que es perdria en obrir la icona.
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
 * Només a l'iPhone amb Safari, on qui ha entrat amb invitació no l'ha vista. Comparteix
 * el repòs amb la pantalla i espera que el codi es bescanviï.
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
