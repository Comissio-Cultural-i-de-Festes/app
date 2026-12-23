import { act, renderHook } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'

import { useShareEvent } from './useShareEvent'

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, o?: Record<string, string>) =>
      [key, ...(o === undefined ? [] : Object.values(o))].join('|'),
    i18n: { resolvedLanguage: 'ca' },
  }),
}))

const share = vi.fn<(data: { text: string }) => Promise<void>>(() => Promise.resolve())
Object.defineProperty(navigator, 'share', { configurable: true, value: share })
afterEach(() => share.mockClear())

const EVENT = {
  id: 'e1',
  titulo: 'Nit de micro' as string | null,
  starts_at: '2030-05-10T20:00:00Z',
  ubicacion: 'Sala Inventada' as string | null,
}

async function text(event: typeof EVENT): Promise<string> {
  const { result } = renderHook(() => useShareEvent(event))
  await act(async () => {
    result.current.share()
    await Promise.resolve()
  })
  return share.mock.calls.at(-1)![0].text
}

it('el text porta el dia, l’hora i el lloc', async () => {
  const sent = await text(EVENT)
  expect(sent).toMatch(/^event\.shareText\|Nit de micro\|divendres.*10 de maig.*22:00\|Sala/)
  expect(sent).toContain('/esdeveniment/e1')
})

it('sense lloc no en posa', async () => {
  expect(await text({ ...EVENT, ubicacion: ' ' })).toMatch(/^event\.shareTextNoPlace\|/)
})

it('d’un pla tapat no en diu el lloc', async () => {
  const sent = await text({ ...EVENT, titulo: null })
  expect(sent).toMatch(/^event\.shareTextNoPlace\|/)
  expect(sent).not.toContain('Sala Inventada')
})
