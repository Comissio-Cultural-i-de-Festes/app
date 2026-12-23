import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'

import type { PushOutcome, PushState } from '@/features/event/push'

import { AvisosMobilRow } from './AvisosMobilRow'

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}))

const push = vi.hoisted(() => ({
  state: vi.fn<() => PushState | null>(),
  subscribe: vi.fn<() => Promise<PushOutcome>>(),
  ensure: vi.fn<() => Promise<boolean>>(),
}))
vi.mock('@/features/event/push', () => ({
  pushState: push.state,
  subscribeToPush: push.subscribe,
  ensureSubscriptionSaved: push.ensure,
}))

beforeEach(() => {
  push.ensure.mockReset().mockResolvedValue(true)
  push.subscribe.mockReset()
})

const sub = 'profile.settings.push.'

it('si el mòbil no en pot rebre, la fila no surt', () => {
  push.state.mockReturnValue(null)
  const { container } = render(<AvisosMobilRow />)
  expect(container).toBeEmptyDOMElement()
})

it('sense activar, en tocar-la es demanen', async () => {
  push.state.mockReturnValue('default')
  push.subscribe.mockImplementation(() => {
    push.state.mockReturnValue('granted')
    return Promise.resolve({ ok: true })
  })
  render(<AvisosMobilRow />)
  expect(screen.getByText(`${sub}off`)).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button'))
  expect(await screen.findByText(`${sub}on`)).toBeInTheDocument()
  expect(push.subscribe).toHaveBeenCalledTimes(1)
})

it('bloquejats es diu i no es pot tocar', () => {
  push.state.mockReturnValue('denied')
  render(<AvisosMobilRow />)
  expect(screen.getByText(`${sub}blocked`)).toBeInTheDocument()
  expect(screen.queryByRole('button')).toBeNull()
})

it('amb el permís donat però sense desar, no diu que estan activats', async () => {
  push.state.mockReturnValue('granted')
  push.ensure.mockResolvedValue(false)
  render(<AvisosMobilRow />)
  expect(await screen.findByText(`${sub}off`)).toBeInTheDocument()
})
