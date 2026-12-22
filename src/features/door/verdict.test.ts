import { describe, expect, it } from 'vitest'

import { SCAN_PRESENTATION } from '@/design/states'

import type { CheckInResult } from './api'
import { displacedWorthSaying, verdictText } from './verdict'

/**
 * Les paraules de la targeta del veredicte.
 *
 * El que hi ha en joc és el que es llegeix en mig segon amb una cua al davant.
 * «No ha pagat» sota el nom d'algú que ve a una activitat de franc és una
 * acusació que ningú no pot respondre: no hi havia res a pagar, i qui té el
 * telèfon no té manera de saber-ho des d'aquí.
 */

const PLA = { gone: false, undoNote: null }

function scan(over: Partial<CheckInResult> = {}): CheckInResult {
  return { status: 'ok', nombre: 'Nom', pagado: false, points_awarded: 0, ...over }
}

describe('la línia de detall', () => {
  it('diu que no ha pagat quan l’activitat té preu', () => {
    const w = verdictText(SCAN_PRESENTATION.ok, scan(), { ...PLA, priceCents: 1500 })
    expect(w.detail.map((p) => p.key)).toContain('door.notPaid')
  })

  it('i calla quan és de franc', () => {
    const w = verdictText(SCAN_PRESENTATION.ok, scan(), { ...PLA, priceCents: 0 })
    expect(w.detail.map((p) => p.key)).not.toContain('door.notPaid')
  })

  it('i calla també mentre no se sap el preu, en comptes d’inventar-se un deute', () => {
    const w = verdictText(SCAN_PRESENTATION.ok, scan(), { ...PLA, priceCents: null })
    expect(w.detail.map((p) => p.key)).not.toContain('door.notPaid')
  })

  it('no diu res de diners a qui ja consta com a pagat', () => {
    const w = verdictText(SCAN_PRESENTATION.ok, scan({ pagado: true }), {
      ...PLA,
      priceCents: 1500,
    })
    expect(w.detail.map((p) => p.key)).not.toContain('door.notPaid')
  })

  it('els punts hi surten amb el seu nombre, i només si n’hi ha', () => {
    const amb = verdictText(SCAN_PRESENTATION.ok, scan({ points_awarded: 10 }), {
      ...PLA,
      priceCents: 0,
    })
    expect(amb.detail).toContainEqual({ key: 'units.points', params: { count: 10 } })

    const sense = verdictText(SCAN_PRESENTATION.ok, scan({ points_awarded: 0 }), {
      ...PLA,
      priceCents: 0,
    })
    expect(sense.detail.map((p) => p.key)).not.toContain('units.points')
  })

  it('i l’escola quan es coneix', () => {
    const w = verdictText(SCAN_PRESENTATION.ok, scan({ escola: 'salut' }), {
      ...PLA,
      priceCents: 0,
    })
    expect(w.detail.map((p) => p.key)).toContain('escolaShort.salut')
  })
})

describe('la capçalera de qui es presenta sense estar apuntat', () => {
  const walkin = scan({ status: 'ok_walkin_review' })

  it('parla de pagar quan hi ha preu', () => {
    const w = verdictText(SCAN_PRESENTATION.ok_walkin_review, walkin, {
      ...PLA,
      priceCents: 3000,
    })
    expect(w.headlineKey).toBe('scanner.okWalkinReview')
    expect(w.actionKey).toBe('scanner.action.okWalkinReview')
  })

  it('i parla de places quan és de franc, que és el que el fa saltar', () => {
    const w = verdictText(SCAN_PRESENTATION.ok_walkin_review, walkin, { ...PLA, priceCents: 0 })
    expect(w.headlineKey).toBe('scanner.okWalkinReviewFree')
    expect(w.actionKey).toBe('scanner.action.okWalkinReviewFree')
  })

  // LES DUES MEITATS ALHORA. Primer el `null` es quedava la còpia de diners i
  // una porta gratuïta amb la xarxa lenta acusava d'un deute inexistent;
  // després se li va prestar la de la gratuïta i llavors una porta DE PAGAMENT
  // amb la consulta caiguda deixava de dir que s'ha de cobrar. Cap de les dues
  // frases de sempre no és certa aquí, perquè totes dues afirmen un fet de
  // l'esdeveniment que no consta. La tercera pregunta en comptes d'afirmar.
  it('i mentre no se sap el preu diu la seva, que no és cap de les altres dues', () => {
    const w = verdictText(SCAN_PRESENTATION.ok_walkin_review, walkin, { ...PLA, priceCents: null })
    expect(w.headlineKey).toBe('scanner.okWalkinReviewUnknown')
    expect(w.actionKey).toBe('scanner.action.okWalkinReviewUnknown')
  })

  // I que no sigui cap de les dues, escrit a part: prestar-li'n una és
  // exactament l'error que s'ha comès dues vegades seguides en aquest fitxer, i
  // l'asserció de sobre no diria per què és un error si la clau canviés de nom.
  it('i no li presta ni la frase de pagament ni la de franc', () => {
    const w = verdictText(SCAN_PRESENTATION.ok_walkin_review, walkin, { ...PLA, priceCents: null })
    const paid = verdictText(SCAN_PRESENTATION.ok_walkin_review, walkin, {
      ...PLA,
      priceCents: 3000,
    })
    const free = verdictText(SCAN_PRESENTATION.ok_walkin_review, walkin, { ...PLA, priceCents: 0 })
    expect(w.headlineKey).not.toBe(paid.headlineKey)
    expect(w.headlineKey).not.toBe(free.headlineKey)
    // I diu alguna cosa: la clau de la presentació és la de pagament, o sigui
    // que «no substituir res» aquí tornaria a ser acusar.
    expect(w.headlineKey).not.toBe(SCAN_PRESENTATION.ok_walkin_review.messageKey)
  })

  it('cap altre estat no té versió gratuïta', () => {
    const w = verdictText(SCAN_PRESENTATION.ok_walkin, scan({ status: 'ok_walkin' }), {
      ...PLA,
      priceCents: 0,
    })
    expect(w.headlineKey).toBe('scanner.okWalkin')
  })
})

describe('quan el fitxatge s’ha desfet', () => {
  it('la targeta deixa de dir que és dins i no queda cap detall al darrere', () => {
    const w = verdictText(SCAN_PRESENTATION.ok, scan({ points_awarded: 10, escola: 'salut' }), {
      gone: true,
      undoNote: 'door.undone',
      priceCents: 1500,
    })
    expect(w.headlineKey).toBe('door.undone')
    expect(w.actionKey).toBeNull()
    expect(w.detail).toEqual([])
  })

  it('i sense nota del desfer es queda la frase de l’estat, sense la línia d’acció', () => {
    const w = verdictText(SCAN_PRESENTATION.ok, scan(), {
      gone: true,
      undoNote: null,
      priceCents: 1500,
    })
    expect(w.headlineKey).toBe('scanner.ok')
    expect(w.actionKey).toBeNull()
  })
})

describe('quan encara no hi ha resposta del servidor', () => {
  it('no hi ha detall, perquè no se sap res de ningú', () => {
    const w = verdictText(SCAN_PRESENTATION.error, null, { ...PLA, priceCents: 1500 })
    expect(w.detail).toEqual([])
    expect(w.headlineKey).toBe('scanner.error')
  })
})

describe('una resposta que arriba quan ja s’ha escanejat algú altre', () => {
  // La targeta és de qui hi ha ara. El que arriba tard i demana alguna cosa
  // —no és de la comi, ja havia entrat, no estava apuntat— no es pot perdre.
  const request = { clientRequestId: 'r', eventId: 'e', qrToken: 'q', userId: null }
  const sent = (status: CheckInResult['status']) =>
    ({ kind: 'sent', request, result: scan({ status }) }) as const

  it('es diu si demana fer alguna cosa', () => {
    for (const status of [
      'not_a_member',
      'member_inactive',
      'already_checked_in',
      'ok_walkin_review',
      'event_not_open',
    ] as const) {
      expect(displacedWorthSaying(sent(status)), status).toBe(true)
    }
  })

  it('també una entrada normal: ningú no n’ha vist la targeta', () => {
    expect(displacedWorthSaying(sent('ok'))).toBe(true)
    expect(displacedWorthSaying(sent('ok_walkin'))).toBe(true)
  })

  it('i calla si no ha arribat: ja surt al comptador de la cua', () => {
    expect(displacedWorthSaying({ kind: 'queued', request, unanswered: true })).toBe(false)
    expect(displacedWorthSaying({ kind: 'failed', request })).toBe(false)
  })

  it('però no calla si no s’ha desat enlloc: no surt a cap comptador i no anirà sola', () => {
    expect(displacedWorthSaying({ kind: 'unsaved', request })).toBe(true)
  })

  it('ni si el servidor l’ha refusat: no ha entrat i no queda a la cua', () => {
    expect(displacedWorthSaying({ kind: 'failed', request, refused: true })).toBe(true)
  })
})
