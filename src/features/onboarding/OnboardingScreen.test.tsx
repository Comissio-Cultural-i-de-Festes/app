import { QueryClient, QueryClientProvider, onlineManager } from '@tanstack/react-query'
import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, expect, it, vi } from 'vitest'

import { UserIdContext } from '@/features/session/context'

import { OnboardingScreen } from './OnboardingScreen'

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { resolvedLanguage: 'ca' } }),
}))
vi.mock('@/lib/supabase', () => ({ supabase: {} }))
vi.mock('@/features/legal/LegalLinks', () => ({ LegalLinks: () => null }))
vi.mock('@/features/session/useMyProfile', () => ({
  useMyProfile: () => ({ data: { estat: 'pendent', nombre: 'Zelaf' } }),
}))
vi.mock('./api', () => ({
  onboardingKeys: { degrees: (e: string | null) => ['graus', e] },
  fetchDegrees: () => Promise.resolve([]),
  looksLikePhone: () => true,
  saveFirstRun: () => Promise.reject(new TypeError('Failed to fetch')),
}))

afterEach(() => {
  onlineManager.setOnline(true)
})

it('sense xarxa, l’alta diu què ha passat i el botó torna', async () => {
  onlineManager.setOnline(false)
  render(
    <QueryClientProvider client={new QueryClient()}>
      <UserIdContext value="alfa">
        <MemoryRouter>
          <OnboardingScreen />
        </MemoryRouter>
      </UserIdContext>
    </QueryClientProvider>,
  )
  fireEvent.click(screen.getByRole('button', { name: /onboarding\.school\.fora/ }))
  fireEvent.click(screen.getByRole('button', { name: 'onboarding.cta.readyPending' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('errors.')
  expect(screen.getByRole('button', { name: 'onboarding.cta.readyPending' })).toBeEnabled()
})
