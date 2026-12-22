import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'

import { AdjustPointsBlock } from './AdjustPointsBlock'
import type * as Api from './memberPointsApi'

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { resolvedLanguage: 'ca' } }),
}))
const adjust = vi.fn<(ajust: Api.Ajust) => Promise<void>>()
vi.mock('./memberPointsApi', async (original) => ({
  ...(await original<typeof Api>()),
  fetchAjustEvents: () => Promise.resolve([]),
  adjustPoints: (ajust: Api.Ajust) => adjust(ajust),
}))

const escriu = (camp: string, value: string) =>
  fireEvent.change(
    screen.getByLabelText(`junta.soci.adjust.${camp}`, { selector: 'input, textarea' }),
    { target: { value } },
  )
const desa = async (vegades: number) => {
  fireEvent.click(screen.getByRole('button', { name: 'junta.soci.adjust.save' }))
  await waitFor(() => {
    expect(adjust).toHaveBeenCalledTimes(vegades)
  })
}
const id = (i: number) => adjust.mock.calls[i]?.[0].requestId

beforeEach(() => {
  adjust.mockReset()
  render(
    <QueryClientProvider client={new QueryClient()}>
      <AdjustPointsBlock userId="alfa" nombre="Alfa" />
    </QueryClientProvider>,
  )
})

it('reintentar porta el mateix identificador, i un altre ajust en porta un altre', async () => {
  adjust.mockRejectedValueOnce(new Error('Failed to fetch')).mockResolvedValue()
  escriu('points', '5')
  escriu('note', 'Va muntar')
  await desa(1)
  await screen.findByRole('alert')
  await desa(2)
  expect(id(1)).toBe(id(0))
  expect(await screen.findByText('junta.soci.adjust.done')).toBeInTheDocument()

  escriu('points', '5')
  escriu('note', 'Va desmuntar')
  await desa(3)
  expect(id(2)).not.toBe(id(0))
})

it('si canvien els punts després d’una fallada, és un altre ajust', async () => {
  adjust.mockRejectedValueOnce(new Error('Failed to fetch')).mockResolvedValue()
  escriu('points', '5')
  escriu('note', 'Va muntar')
  await desa(1)
  await screen.findByRole('alert')
  escriu('points', '10')
  await desa(2)
  expect(id(1)).not.toBe(id(0))
})
