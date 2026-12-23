import { describe, expect, it } from 'vitest'

import { groupLink } from './env'

describe('l’enllaç del grup', () => {
  it('sense el codi d’un grup no n’hi ha', () => {
    expect(groupLink(undefined)).toBeNull()
    expect(groupLink('https://chat.whatsapp.com')).toBeNull()
    expect(groupLink('https://chat.whatsapp.com/')).toBeNull()
  })

  it('amb el codi, o amb una altra adreça, es deixa com és', () => {
    expect(groupLink('https://chat.whatsapp.com/AbC123')).toBe('https://chat.whatsapp.com/AbC123')
    expect(groupLink('https://example.test/grup')).toBe('https://example.test/grup')
  })
})
