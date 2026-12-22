import { render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'

/** La configuració sola tria la il·lustració, encara que dues còpies
 * comparteixin nom. */
afterEach(() => {
  vi.unstubAllEnvs()
  vi.resetModules()
})

it.each(['CI', 'Campus Alfa', 'Comi'])(
  'uses the configured name %s without artwork',
  async (name) => {
    vi.stubEnv('VITE_APP_SHORT_NAME', name)
    vi.stubEnv('VITE_APP_LOGO', '')
    const { Wordmark } = await import('./Logo')
    render(<Wordmark size={52} />)
    expect(screen.getByText(name)).toBeVisible()
    expect(screen.queryByRole('img')).toBeNull()
  },
)

it('names the inline original once, leaving the OS simulation decorative', async () => {
  vi.stubEnv('VITE_APP_SHORT_NAME', 'Prova')
  vi.stubEnv('VITE_APP_LOGO', 'comi')
  const { Wordmark, LogoMark } = await import('./Logo')
  render(
    <>
      <Wordmark size={52} />
      <LogoMark size={62} />
    </>,
  )
  const image = screen.getByRole('img', { name: 'Prova' })
  expect(image.style.getPropertyValue('--mark')).toMatch(/^url\("data:image\/svg\+xml/)
  expect(screen.getAllByRole('img')).toHaveLength(1)
})
