import { render, waitFor } from '@testing-library/react'
import { expect, it } from 'vitest'

import { brand } from '@/config/brand'
import { Titol } from '@/ui/Cartell/Titol'

import { useTitolDePagina } from './useTitolDePagina'

function Pagina({ h1 }: { readonly h1: React.ReactNode }) {
  useTitolDePagina()
  return <main>{h1}</main>
}

it('la pestanya es diu com la pantalla, també amb un títol de cartell', async () => {
  const view = render(<Pagina h1={<h1>Idees</h1>} />)
  expect(document.title).toBe(`Idees · ${brand.shortName}`)

  view.rerender(<Pagina h1={<Titol key="b" as="h1" text="Nit de micro obert" />} />)
  await waitFor(() => {
    expect(document.title).toBe(`Nit de micro obert · ${brand.shortName}`)
  })

  view.rerender(<Pagina h1={null} />)
  await waitFor(() => {
    expect(document.title).toBe(brand.name)
  })
})
