import { describe, expect, it } from 'vitest'

import ca from '@/i18n/locales/ca.json'
import en from '@/i18n/locales/en.json'
import es from '@/i18n/locales/es.json'

/** L'.ics només es baixa: cap text pot prometre que s'actualitza sol ni que ja és al calendari. */

const AUTO_UPDATE = /s'actualitza|se actualiza|\bit updates\b/i
const UNTESTED_PROMISE = /duplic|posa al dia|pone al d[ií]a|brought up to date/i
const CLAIMS_IT_IS_THERE = /és al teu calendari|está en tu calendario|is in your calendar/i

const locales = { ca, es, en } as const

describe.each(Object.entries(locales))('calendar copy (%s)', (_name, locale) => {
  const c = locale.event.calendar
  // Totes les frases que en parlen: les de la fila i la del resguard.
  const said = [...Object.values(c), locale.resguard.calendar]

  it('does not promise that a downloaded file updates itself', () => {
    for (const text of said) {
      expect(text).not.toMatch(AUTO_UPDATE)
    }
  })

  it('does not promise what re-opening the file does to the entry', () => {
    for (const text of said) {
      expect(text).not.toMatch(UNTESTED_PROMISE)
    }
  })

  it('does not claim the event is in the calendar', () => {
    for (const text of said) {
      expect(text).not.toMatch(CLAIMS_IT_IS_THERE)
    }
  })
})
