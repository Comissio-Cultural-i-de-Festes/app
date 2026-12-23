import { describe, expect, it, vi } from 'vitest'

const crides: string[][] = []
vi.mock('@/lib/supabase', () => {
  const consulta: Record<string, unknown> = {
    then: (fet: (r: unknown) => void) => {
      fet({ data: [], error: null })
    },
  }
  for (const nom of ['select', 'lt', 'eq', 'neq', 'order', 'limit']) {
    consulta[nom] = (...args: unknown[]) => {
      crides.push([nom, ...args.map(String)])
      return consulta
    }
  }
  return { supabase: { from: () => consulta } }
})

const { fetchTemplates, fromLocalInput, movedEnd, retypedEnd, toLocalInput } =
  await import('./eventFormApi')

/** `datetime-local` no té zona horària: mal convertit, a Mataró sortiria dues hores desplaçat. */

const TZ = 'Europe/Madrid'

describe('the event form clock', () => {
  it('shows a summer evening at the hour it actually starts', () => {
    // 21:00 a Madrid al setembre són les 19:00 UTC.
    expect(toLocalInput('2026-09-19T19:00:00.000Z', TZ)).toBe('2026-09-19T21:00')
  })

  it('and a winter one, an hour closer to UTC', () => {
    expect(toLocalInput('2026-12-19T20:00:00.000Z', TZ)).toBe('2026-12-19T21:00')
  })

  it('turns what was typed back into the right instant, in summer', () => {
    expect(fromLocalInput('2026-09-19T21:00', TZ)).toBe('2026-09-19T19:00:00.000Z')
  })

  it('and in winter', () => {
    expect(fromLocalInput('2026-12-19T21:00', TZ)).toBe('2026-12-19T20:00:00.000Z')
  })

  it('round-trips whatever it is given', () => {
    for (const iso of [
      '2026-01-01T23:30:00.000Z',
      '2026-06-21T00:15:00.000Z',
      '2026-10-24T22:00:00.000Z',
      '2027-03-27T23:59:00.000Z',
    ]) {
      expect(fromLocalInput(toLocalInput(iso, TZ), TZ)).toBe(iso)
    }
  })

  it('treats an empty field as no date rather than as the epoch', () => {
    expect(toLocalInput(null, TZ)).toBe('')
    expect(fromLocalInput('', TZ)).toBeNull()
  })

  it('refuses nonsense instead of inventing a date', () => {
    expect(fromLocalInput('not a date', TZ)).toBeNull()
  })
})

describe('d’on es pot copiar', () => {
  it('els tres últims que ja han passat, sense reunions', async () => {
    crides.length = 0
    await fetchTemplates(false)

    expect(crides).toContainEqual(['neq', 'tipo', 'reunio'])
    expect(crides).toContainEqual(['limit', '3'])
    expect(crides.find(([nom]) => nom === 'lt')?.[1]).toBe('starts_at')
  })

  it('o només reunions, si es convoca una reunió', async () => {
    crides.length = 0
    await fetchTemplates(true)

    expect(crides).toContainEqual(['eq', 'tipo', 'reunio'])
  })
})

describe('el final segueix l’inici', () => {
  it('una reunió sense final dura hora i mitja', () => {
    expect(movedEnd('', '', '2030-01-10T18:00', 'reunio')).toBe('2030-01-10T19:30')
  })

  it('amb l’inici a mig escriure, el final no es toca', () => {
    expect(movedEnd('2030-01-10T18:00', '2030-01-10T20:00', '', 'fiesta')).toBe('2030-01-10T20:00')
  })

  it('un final ja escrit i posterior es respecta', () => {
    expect(movedEnd('', '2030-01-12T20:00', '2030-01-10T18:00', 'fiesta')).toBe('2030-01-12T20:00')
  })

  it('el d’una casa rural no s’inventa, però si ja hi era es mou amb ella', () => {
    expect(movedEnd('', '', '2030-01-10T18:00', 'casa_rural')).toBe('')
    expect(movedEnd('2030-01-10T18:00', '2030-01-12T17:00', '2030-02-10T18:00', 'casa_rural')).toBe(
      '2030-02-12T17:00',
    )
  })

  it('en canviar de tipus només es toca el que s’havia posat sol', () => {
    const inici = '2030-01-10T18:00'
    expect(retypedEnd(inici, '2030-01-10T22:00', 'fiesta', 'casa_rural')).toBe('')
    expect(retypedEnd(inici, '2030-01-10T22:00', 'fiesta', 'reunio')).toBe('2030-01-10T19:30')
    expect(retypedEnd(inici, '2030-01-10T23:15', 'fiesta', 'casa_rural')).toBe('2030-01-10T23:15')
  })
})
