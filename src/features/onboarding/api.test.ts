import { beforeEach, describe, expect, it, vi } from 'vitest'

import { saveFirstRun } from './api'

/**
 * `profiles_extern_sense_escola`: `extern` i `escola` han d'anar al mateix `update`, o l'alta falla
 * amb 23514.
 */

const updates: Record<string, unknown>[] = []

vi.mock('@/lib/supabase', () => {
  const chain = {
    update: (values: Record<string, unknown>) => {
      updates.push(values)
      return chain
    },
    eq: () => chain,
    select: () => Promise.resolve({ data: [{ id: 'u-1' }], error: null }),
  }
  return { supabase: { from: () => chain } }
})

beforeEach(() => {
  updates.length = 0
})

const rest = { grau: null, curs: null, instagram: null, telefon: null }

describe('saveFirstRun', () => {
  it('amb una escola, la desa i no és extern', async () => {
    await saveFirstRun('u-1', { ...rest, escola: 'salut', grau: 'Infermeria', curs: 2 })
    expect(updates[0]).toMatchObject({
      escola: 'salut',
      extern: false,
      grau: 'Infermeria',
      curs: 2,
    })
  })

  it('«vinc de fora» desa extern i deixa l’escola a null', async () => {
    await saveFirstRun('u-1', { ...rest, escola: 'fora' })
    expect(updates[0]).toMatchObject({ escola: null, extern: true, grau: null, curs: null })
  })
})
