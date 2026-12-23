import { describe, expect, it } from 'vitest'

import { type DoorOutcome, presentationOf } from './api'
import { verdictText } from './verdict'

/**
 * Un escaneig en cua no té `result`: en una activitat de franc no s’ha de demanar que
 * ningú pagui.
 */

const PLA = { gone: false, undoNote: null }

const encuat: DoorOutcome = {
  kind: 'queued',
  request: {
    clientRequestId: '00000000-0000-4000-8000-0000000000cc',
    eventId: '00000000-0000-4000-8000-0000000000e1',
    qrToken: 'inventat',
    userId: null,
  },
}

describe('un escaneig encuat a una activitat de franc', () => {
  it('diu que s’ha desat, que és l’única cosa que se sap', () => {
    const w = verdictText(presentationOf(encuat), null, { ...PLA, priceCents: 0 })
    expect(w.headlineKey).toBe('scanner.unchecked')
    expect(w.detail).toEqual([])
  })

  it('i no demana que ningú pagui, perquè no hi ha res a pagar', () => {
    const w = verdictText(presentationOf(encuat), null, { ...PLA, priceCents: 0 })
    expect(w.actionKey).not.toBe('scanner.action.okWalkinReview')
  })
})
