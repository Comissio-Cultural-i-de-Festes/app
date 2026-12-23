import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { QueuedScan } from '@/lib/queue'

import type * as DoorApi from './api'
import { HeldScans } from './HeldScans'

const discard = vi.hoisted(() => vi.fn<(id: string) => Promise<void>>())

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: 'ca' } }),
}))
vi.mock('./api', async (importOriginal) => ({
  ...(await importOriginal<typeof DoorApi>()),
  discardHeld: discard,
}))

const held = (id: string): QueuedScan => ({
  clientRequestId: id,
  eventId: 'e',
  qrToken: 'q',
  userId: null,
  at: 1,
  tries: 1,
  held: { kind: 'refused', code: '22P02' },
})

function paint(rows: readonly QueuedScan[]) {
  return render(
    <HeldScans rows={rows} names={new Map()} priceCents={0} onChange={() => undefined} />,
  )
}

beforeEach(() => {
  discard.mockReset().mockResolvedValue(undefined)
})

describe('els escanejos per mirar', () => {
  it('són una línia fins que s’obren', () => {
    paint([held('a'), held('b')])
    expect(screen.getAllByRole('button')).toHaveLength(1)
    fireEvent.click(screen.getByRole('button', { name: /door\.held/ }))
    expect(screen.getAllByRole('listitem')).toHaveLength(2)
  })

  it('«Descarta’ls tots» demana confirmació i no s’emporta els que arriben després', async () => {
    const view = paint([held('a'), held('b')])
    fireEvent.click(screen.getByRole('button', { name: /door\.held/ }))
    fireEvent.click(screen.getByRole('button', { name: 'door.heldDropAll' }))
    expect(discard).not.toHaveBeenCalled()

    view.rerender(
      <HeldScans
        rows={[held('a'), held('b'), held('c')]}
        names={new Map()}
        priceCents={0}
        onChange={() => undefined}
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: 'door.heldDropAll' }))

    await waitFor(() => {
      expect(discard.mock.calls.map(([id]) => id)).toEqual(['a', 'b'])
    })
  })
})
