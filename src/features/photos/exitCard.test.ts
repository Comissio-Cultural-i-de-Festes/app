import { beforeEach, describe, expect, it } from 'vitest'

import { CARD_WINDOW_MS, dismissExitCard, shouldOfferExitPhoto, wasDismissed } from './exitCard'

const ENDED = new Date('2026-09-12T02:00:00Z')
const AT_END = ENDED.getTime()
const EV = '00000000-0000-4000-8000-0000000000e1'
const OTHER = '00000000-0000-4000-8000-0000000000e2'

beforeEach(() => {
  localStorage.clear()
})

describe('when the home screen offers the exit photograph', () => {
  it('waits until the party is over', () => {
    // El cas que val la pena fixar: una targeta que diu «ahir a la nit» mostrada a
    // algú que encara és dins de la festa.
    expect(shouldOfferExitPhoto(ENDED, false, EV, AT_END - 60_000)).toBe(false)
    expect(shouldOfferExitPhoto(ENDED, false, EV, AT_END)).toBe(true)
  })

  it('is gone by the following night', () => {
    expect(shouldOfferExitPhoto(ENDED, false, EV, AT_END + CARD_WINDOW_MS - 1)).toBe(true)
    expect(shouldOfferExitPhoto(ENDED, false, EV, AT_END + CARD_WINDOW_MS)).toBe(false)
  })

  it('does not ask for one that is already taken', () => {
    expect(shouldOfferExitPhoto(ENDED, true, EV, AT_END + 3_600_000)).toBe(false)
  })

  it('remembers "ara no" per event and not for everything', () => {
    dismissExitCard(EV)
    expect(wasDismissed(EV)).toBe(true)
    expect(shouldOfferExitPhoto(ENDED, false, EV, AT_END + 3_600_000)).toBe(false)
    // La propera festa ha de poder tornar a preguntar.
    expect(shouldOfferExitPhoto(ENDED, false, OTHER, AT_END + 3_600_000)).toBe(true)
  })

  it('shows the card rather than hiding it when storage is unreadable', () => {
    localStorage.setItem('comi.exitPhoto.dismissed', 'not json at all')
    expect(shouldOfferExitPhoto(ENDED, false, EV, AT_END + 3_600_000)).toBe(true)
  })
})
