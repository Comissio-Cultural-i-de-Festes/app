import { expect, it, vi } from 'vitest'

import { whatsappHref } from './dashboardApi'

vi.mock('@/lib/supabase', () => ({ supabase: {} }))

it.each([
  ['612 34 56 78', 'https://wa.me/34612345678'],
  ['712-345-678', 'https://wa.me/34712345678'],
  ['+34 612 34 56 78', 'https://wa.me/34612345678'],
  ['+33 6 12 34 56 78', 'https://wa.me/33612345678'],
  // Ja porta prefix, encara que faci nou xifres.
  ['+612345678', 'https://wa.me/612345678'],
  ['', null],
  [null, null],
])('%s → %s', (telefon, href) => {
  expect(whatsappHref(telefon)).toBe(href)
})
