import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  SNOOZE_DONE_MS,
  SNOOZE_LATER_MS,
  clearInstallSnooze,
  hasNativeInstallPrompt,
  offersNativeInstall,
  promptNativeInstall,
  shouldOfferInstallCard,
  shouldPromptInstall,
  snoozeInstall,
} from './installGate'

vi.mock('@/lib/platform', () => ({
  isIos: () => mockIsIos,
  inAppBrowser: () => (mockInApp ? 'instagram' : null),
  isStandalone: () => mockIsStandalone,
}))

let mockIsIos = true
let mockIsStandalone = false
let mockInApp = false

const NOW = new Date('2026-09-01T20:00:00Z').getTime()

/** El que Chrome dispara, retallat al que el mòdul en fa servir. */
function offerNativeDialog(outcome: 'accepted' | 'dismissed'): void {
  const e = new Event('beforeinstallprompt', { cancelable: true }) as Event & {
    prompt: () => Promise<void>
    userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
  }
  e.prompt = () => Promise.resolve()
  e.userChoice = Promise.resolve({ outcome })
  window.dispatchEvent(e)
}

beforeEach(() => {
  mockIsIos = true
  mockIsStandalone = false
  mockInApp = false
  localStorage.clear()
})

afterEach(() => {
  clearInstallSnooze()
})

describe('when the install screen appears', () => {
  it('never inside an in-app browser: there is no Safari there to follow its steps', () => {
    mockInApp = true
    expect(shouldPromptInstall(NOW)).toBe(false)
  })

  it('waits a week after "not now" and a month after "already done"', () => {
    // Fixats, perquè les proves de sota passarien amb qualsevol valor.
    const day = 24 * 60 * 60 * 1000
    expect(SNOOZE_LATER_MS).toBe(7 * day)
    expect(SNOOZE_DONE_MS).toBe(30 * day)
  })

  it('appears on iOS in Safari, which is the whole point of it', () => {
    expect(shouldPromptInstall(NOW)).toBe(true)
  })

  it('never appears once the app is running from the icon', () => {
    mockIsStandalone = true
    expect(shouldPromptInstall(NOW)).toBe(false)
  })

  it('never appears anywhere but iOS', () => {
    // Android i l'escriptori tenen les seves pròpies maneres d'instal·lar, i les
    // dues maquetes de la pantalla són de Safari en concret.
    mockIsIos = false
    expect(shouldPromptInstall(NOW)).toBe(false)
  })

  it('goes quiet for a week after "not now", then comes back', () => {
    snoozeInstall(SNOOZE_LATER_MS, NOW)

    expect(shouldPromptInstall(NOW)).toBe(false)
    expect(shouldPromptInstall(NOW + SNOOZE_LATER_MS - 1000)).toBe(false)
    // Passada una setmana torna a sortir.
    expect(shouldPromptInstall(NOW + SNOOZE_LATER_MS + 1000)).toBe(true)
  })

  it('goes quiet for longer after "already done"', () => {
    // No ho podem verificar des de Safari. Si és cert, la icona és standalone i ja
    // no pregunta mai més, així que creure-la no costa res.
    snoozeInstall(SNOOZE_DONE_MS, NOW)
    expect(shouldPromptInstall(NOW + SNOOZE_LATER_MS + 1000)).toBe(false)
    expect(shouldPromptInstall(NOW + SNOOZE_DONE_MS + 1000)).toBe(true)
  })

  it('still appears when storage is unavailable', () => {
    // Navegació privada o dades bloquejades: la pantalla s'ha de mostrar igualment.
    const getItem = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked')
    })

    expect(() => {
      snoozeInstall(SNOOZE_LATER_MS, NOW)
    }).not.toThrow()
    expect(shouldPromptInstall(NOW)).toBe(true)

    getItem.mockRestore()
    setItem.mockRestore()
  })

  it('ignores a snooze value that is not a number', () => {
    localStorage.setItem('comi.install.snoozedUntil', 'whenever')
    expect(shouldPromptInstall(NOW)).toBe(true)
  })

  it('steps aside on iOS when the link carries an invitation', () => {
    // Instal·lar abans de bescanviar perdria el codi, que només és a la URL.
    expect(shouldPromptInstall(NOW, { invited: true })).toBe(false)
    expect(shouldPromptInstall(NOW, { invited: false })).toBe(true)
  })

  it('steps aside on Android too: the dialog can open the icon, and the icon has no code', async () => {
    // En acceptar el diàleg natiu l'app pot arrencar sense `?codi=`.
    mockIsIos = false
    offerNativeDialog('dismissed')
    expect(shouldPromptInstall(NOW, { invited: true })).toBe(false)
    expect(shouldPromptInstall(NOW, { invited: false })).toBe(true)
    await promptNativeInstall()
  })
})

describe('the install card on the home screen', () => {
  it('appears on iOS in Safari, once somebody is already in', () => {
    expect(shouldOfferInstallCard(NOW)).toBe(true)
  })

  it('never from the icon, which is where it would send them', () => {
    mockIsStandalone = true
    expect(shouldOfferInstallCard(NOW)).toBe(false)
  })

  it('never inside an in-app browser', () => {
    mockInApp = true
    expect(shouldOfferInstallCard(NOW)).toBe(false)
  })

  it('never while the code from the link is still waiting to be redeemed', () => {
    expect(shouldOfferInstallCard(NOW, { invited: true })).toBe(false)
  })

  it('never off iOS: Android has its own dialog and its own menu entry', () => {
    // Els passos de la targeta són del Safari. A Android, amb o sense diàleg,
    // ensenyar-los seria explicar com es fa en un altre mòbil.
    mockIsIos = false
    expect(shouldOfferInstallCard(NOW)).toBe(false)
  })

  it('shares the snooze with the screen: "not now" is a week, "already done" a month', () => {
    // La pantalla i la targeta comparteixen el repòs.
    snoozeInstall(SNOOZE_LATER_MS, NOW)
    expect(shouldOfferInstallCard(NOW + 1000)).toBe(false)
    expect(shouldOfferInstallCard(NOW + SNOOZE_LATER_MS + 1000)).toBe(true)

    snoozeInstall(SNOOZE_DONE_MS, NOW)
    expect(shouldOfferInstallCard(NOW + SNOOZE_LATER_MS + 1000)).toBe(false)
    expect(shouldOfferInstallCard(NOW + SNOOZE_DONE_MS + 1000)).toBe(true)
  })
})

describe('the native install dialog', () => {
  const offerOne = offerNativeDialog

  it('separates having a dialog in hand from being a browser that offers one', async () => {
    // Gastar el `deferred` no vol dir que el navegador deixi d'instal·lar: un Android no ha de
    // veure els passos del Safari.
    offerOne('dismissed')
    expect(hasNativeInstallPrompt()).toBe(true)
    expect(offersNativeInstall()).toBe(true)

    await promptNativeInstall()

    expect(hasNativeInstallPrompt(), 'el diàleg es gasta').toBe(false)
    expect(offersNativeInstall(), 'el navegador no deixa de ser qui és').toBe(true)
  })

  it('will not open a dialog it no longer has', async () => {
    expect(await promptNativeInstall()).toBe(false)
  })
})
