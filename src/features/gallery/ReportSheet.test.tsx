import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'

import { ReportSheet } from './ReportSheet'

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }))

it('el motiu triat porta marca i no és vermell com el botó d’enviar', () => {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ReportSheet photoId="f1" onClose={() => undefined} />
    </QueryClientProvider>,
  )
  const altre = screen.getByRole('button', { name: 'gallery.report.altra' })
  fireEvent.click(altre)
  expect(altre).toHaveAttribute('aria-pressed', 'true')
  expect(altre).toHaveTextContent('✓')
  expect(altre.className).not.toContain('bg-brand')
  expect(screen.getByRole('button', { name: 'gallery.report.hi_surto' })).not.toHaveTextContent('✓')
})
