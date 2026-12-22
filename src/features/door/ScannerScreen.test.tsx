import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { SCAN_PRESENTATION, type CheckInStatus } from '@/design/states'

import { NotSaved } from '@/lib/queue'

import type { CheckInResult, ScanRequest } from './api'
import type * as DoorApi from './api'
import { ScanGlyph } from './icons'
import { ScannerScreen } from './ScannerScreen'
import type { CameraError } from './useCamera'

/** El decodificador passa un valor mentre l'escàner manté a la vista
 *  l'últim veredicte. */
const EVENT = '00000000-0000-4000-8000-0000000000e1'
const TITLE = 'Trobada de prova amb un nom molt llarg que acaba a la Porta Inventada'
const TOKEN = 'QR sintètic de prova'
const scan = vi.hoisted(() => vi.fn<(request: ScanRequest) => Promise<CheckInResult>>())
const undo = vi.hoisted(() => vi.fn<(target: unknown) => Promise<void>>())
const eventData = vi.hoisted(() => ({ available: true }))
const retry = vi.fn()
let capture: ((value: string) => void) | undefined
let cameraError: CameraError | null = null

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { resolvedLanguage: 'ca' } }),
}))

vi.mock('@/features/event/api', () => ({
  eventKeys: { one: (id: string) => ['event', id] as const },
  fetchEvent: () =>
    Promise.resolve(
      eventData.available
        ? { id: EVENT, titulo: TITLE, starts_at: '2026-10-17T19:00:00Z', precio_cents: 500 }
        : null,
    ),
}))

vi.mock('./api', async (importOriginal) => {
  const actual = await importOriginal<typeof DoorApi>()
  return { ...actual, fetchRoster: () => Promise.resolve([]), scan, undo }
})

vi.mock('./useCamera', () => ({
  useCamera: (_ref: unknown, onCode: (value: string) => void) => {
    capture = onCode
    return { error: cameraError, retry }
  },
}))

vi.mock('./useQueue', () => ({
  queueNotice: () => null,
  useQueue: () => ({ held: [], refresh: () => undefined }),
  useSettled: () => undefined,
}))

async function openScanner(available = true) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[`/junta/escaner/${EVENT}`]}>
        <Routes>
          <Route path="/junta/escaner/:eventId" element={<ScannerScreen />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
  if (available) await screen.findByText(TITLE)
}

beforeEach(() => {
  eventData.available = true
  capture = undefined
  cameraError = null
  scan.mockReset()
  undo.mockReset().mockResolvedValue(undefined)
  retry.mockReset()
})

describe('veredictes de l’escàner', () => {
  it.each(Object.keys(SCAN_PRESENTATION) as CheckInStatus[])(
    'mostra el text i la icona per a %s',
    async (status) => {
      const { icon, messageKey } = SCAN_PRESENTATION[status]
      scan.mockResolvedValue({ status, nombre: 'Persona Inventada' })
      await openScanner()

      act(() => capture?.(TOKEN))

      await screen.findByText(messageKey)
      const verdict = screen.getByRole('status')
      const expected = render(<ScanGlyph icon={icon} />)
      expect(verdict.querySelector('svg')?.innerHTML).toBe(
        expected.container.querySelector('svg')?.innerHTML,
      )
    },
  )

  it('ignora el mateix QR durant el refredament i avisa si torna a llegir algú que ja és dins', async () => {
    const now = vi.spyOn(Date, 'now').mockReturnValue(5_000)
    scan
      .mockResolvedValueOnce({ status: 'ok' })
      .mockResolvedValueOnce({ status: 'already_checked_in' })
    await openScanner()

    act(() => {
      capture?.(TOKEN)
      capture?.(TOKEN)
    })
    await screen.findByText('scanner.ok')
    expect(scan).toHaveBeenCalledTimes(1)

    now.mockReturnValue(8_000)
    act(() => capture?.(TOKEN))
    await screen.findByText('scanner.alreadyCheckedIn')
    expect(scan).toHaveBeenCalledTimes(2)
    now.mockRestore()
  })

  it('amb el mòbil aguantat al davant, el «fitxat» no es torna «ja fet servir»', async () => {
    const now = vi.spyOn(Date, 'now').mockReturnValue(5_000)
    scan.mockResolvedValue({ status: 'ok' })
    await openScanner()

    for (let at = 5_000; at < 15_000; at += 200) {
      now.mockReturnValue(at)
      act(() => capture?.(TOKEN))
    }
    await screen.findByText('scanner.ok')
    expect(scan).toHaveBeenCalledTimes(1)
    now.mockRestore()
  })

  it('una lectura que no s’ha pogut desar es torna a provar amb el mòbil al davant', async () => {
    const now = vi.spyOn(Date, 'now').mockReturnValue(5_000)
    scan.mockRejectedValue(new NotSaved(null))
    await openScanner()

    act(() => capture?.(TOKEN))
    await screen.findByText('scanner.notSaved')
    for (let at = 5_200; at <= 7_400; at += 200) {
      now.mockReturnValue(at)
      act(() => capture?.(TOKEN))
    }
    expect(scan).toHaveBeenCalledTimes(2)
    now.mockRestore()
  })

  it('un «no» que ha arribat tard no s’esborra en llegir el QR següent, i marxa sol', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    let arriba: (result: CheckInResult) => void = () => undefined
    scan
      .mockReturnValueOnce(new Promise((resolve) => (arriba = resolve)))
      .mockResolvedValue({ status: 'ok' })
    await openScanner()

    act(() => capture?.('QR A'))
    act(() => capture?.('QR B'))
    await act(async () => {
      arriba({ status: 'not_a_member' })
      await Promise.resolve()
    })
    await screen.findByText('door.displacedUnknown')

    act(() => capture?.('QR C'))
    expect(screen.getByText('door.displacedUnknown')).toBeInTheDocument()
    await screen.findByText('scanner.ok')

    act(() => {
      vi.advanceTimersByTime(30_000)
    })
    expect(screen.queryByText('door.displacedUnknown')).not.toBeInTheDocument()
    vi.useRealTimers()
  })

  it('«Desfés» treu la persona que diu la targeta', async () => {
    const USER = '00000000-0000-4000-8000-0000000000a1'
    scan.mockResolvedValue({ status: 'ok', nombre: 'Persona Inventada', user_id: USER })
    await openScanner()
    expect(screen.queryByRole('button', { name: 'actions.undo' })).toBeNull()

    act(() => capture?.(TOKEN))
    await screen.findByText('scanner.ok')
    fireEvent.click(screen.getByRole('button', { name: 'actions.undo' }))

    expect(undo).toHaveBeenCalledExactlyOnceWith({ kind: 'row', eventId: EVENT, userId: USER })
    expect(await screen.findByText('door.undone')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'actions.undo' })).toBeDisabled()
  })

  it('ofereix reintent i alta manual quan el permís de càmera està denegat', async () => {
    cameraError = 'denied'
    await openScanner()

    expect(screen.getByRole('alert')).toHaveTextContent('door.camera.denied')
    expect(screen.queryByText('door.aim')).toBeNull()
    expect(screen.getByRole('link', { name: 'door.manual' })).toHaveAttribute(
      'href',
      `/junta/alta/${EVENT}`,
    )
    fireEvent.click(screen.getByRole('button', { name: 'actions.retry' }))
    expect(retry).toHaveBeenCalledOnce()
  })
})

it('no accepta lectures quan no pot identificar l’esdeveniment', async () => {
  eventData.available = false
  await openScanner(false)
  scan.mockResolvedValue({ status: 'ok' })
  act(() => capture?.(TOKEN))
  expect(scan).not.toHaveBeenCalled()
  expect(await screen.findByRole('alert')).toHaveTextContent('door.eventUnavailable')
})
