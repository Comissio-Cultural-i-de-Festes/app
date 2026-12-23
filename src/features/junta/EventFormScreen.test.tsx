import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type * as Storage from '@/lib/storage'

import type * as EventFormApi from './eventFormApi'
import type { EventDraft, Geo } from './eventFormApi'

// Un desat a mitges no pot fer que el segon intent creï un altre esdeveniment.

const saveEvent = vi.fn<(draft: EventDraft, requestId: string) => Promise<string>>()
const saveGeo = vi.fn<(id: string, geo: Geo | null) => Promise<void>>()
const uploadCover = vi.fn<() => Promise<string>>()
const fetchTemplates = vi.fn()
const fetchEvent = vi.fn()
const setPublished = vi.fn<() => Promise<void>>()
const fetchSignedUp = vi.fn<() => Promise<number>>()
const fetchCheckedIn = vi.fn<() => Promise<number>>()
const fetchGeo = vi.fn<() => Promise<Geo | null>>()
const navigate = vi.fn()
const decide = vi.fn<(...args: unknown[]) => Promise<string>>()
let query = ''
let params: { id?: string } = {}
let arribaAmb: unknown = null

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { resolvedLanguage: 'ca' } }),
}))
vi.mock('react-router', () => ({
  useParams: () => params,
  useSearchParams: () => [new URLSearchParams(query)],
  useNavigate: () => navigate,
  useLocation: () => ({ pathname: '/', search: '', key: 'default', state: arribaAmb }),
  Link: ({ to, children }: { readonly to: string; readonly children: ReactNode }) => (
    <a href={to}>{children}</a>
  ),
}))
vi.mock('@/lib/storage', async (importOriginal) => ({
  ...(await importOriginal<typeof Storage>()),
  uploadCover: () => uploadCover(),
}))
vi.mock('@/ui/Cover/useCovers', () => ({ useCovers: () => ({ data: undefined }) }))
vi.mock('@/features/event/viatgerApi', () => ({
  viatgerKeys: { demana: (id: string) => ['viatger', id] },
  fetchDemanaViatger: () => Promise.resolve(false),
}))
vi.mock('./GeoPicker', () => ({
  DEFAULT_RADIUS: 150,
  GeoAvancat: () => null,
  GeoPicker: (p: {
    readonly where: string
    readonly onWhere: (text: string) => void
    readonly onChange: (geo: Geo) => void
  }) => (
    <>
      <input aria-label="lloc" value={p.where} onChange={(e) => p.onWhere(e.target.value)} />
      <button type="button" onClick={() => p.onChange({ lat: 41.5, lng: 2.4, radi_m: 100 })}>
        punt
      </button>
    </>
  ),
}))
vi.mock('@/features/event/api', () => ({
  eventKeys: { one: (id: string) => ['event', id] },
  fetchEvent: () => fetchEvent() as unknown,
}))
vi.mock('@/features/proposals/api', () => ({
  proposalKeys: { list: () => ['proposals'] },
  fetchProposals: () =>
    Promise.resolve([{ id: 'i1', titol: 'Torneig', descripcio: 'Al hall', estat: 'oberta' }]),
  decide: (...args: unknown[]) => decide(...args),
}))
vi.mock('./HoresStrip', () => ({ HoresStrip: () => null }))
vi.mock('./EinesBlock', () => ({ EinesBlock: () => null }))
vi.mock('./DemanaViatgerBlock', () => ({ DemanaViatgerBlock: () => null }))
vi.mock('./eventFormApi', async (importOriginal) => ({
  ...(await importOriginal<typeof EventFormApi>()),
  fetchTemplates: () => fetchTemplates() as unknown,
  fetchPointValues: () => Promise.resolve([]),
  dropOldCovers: () => undefined,
  fetchGeo: () => fetchGeo(),
  fetchCheckedIn: () => fetchCheckedIn(),
  fetchMemberCount: () => Promise.resolve(3),
  setPublished,
  fetchSignedUp: () => fetchSignedUp(),
  saveEvent,
  saveGeo,
}))

const { jaEsDit, queHaPassat } = await import('./dit')
const { EventFormScreen } = await import('./EventFormScreen')

function munta() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const view = render(
    <QueryClientProvider client={client}>
      <EventFormScreen />
    </QueryClientProvider>,
  )
  const omple = (label: string, value: string) =>
    fireEvent.change(screen.getByLabelText(label, { selector: 'input' }), { target: { value } })
  omple('junta.form.name', 'Festa Alfa')
  omple('junta.form.starts', '2030-01-10T21:00')
  omple('junta.form.ends', '2030-01-11T02:00')
  return view
}

async function publica(vegades: number) {
  fireEvent.click(screen.getByRole('button', { name: 'junta.form.publish' }))
  await waitFor(() => expect(saveEvent.mock.calls.length).toBeGreaterThanOrEqual(vegades))
  await screen.findByRole('alert')
}

beforeEach(() => {
  saveEvent.mockReset().mockResolvedValue('nou-1')
  saveGeo.mockReset().mockResolvedValue(undefined)
  uploadCover.mockReset().mockResolvedValue('nou-1/portada.webp')
  fetchTemplates.mockReset().mockResolvedValue([])
  setPublished.mockReset().mockResolvedValue(undefined)
  fetchSignedUp.mockReset().mockResolvedValue(0)
  fetchCheckedIn.mockReset().mockResolvedValue(0)
  fetchGeo.mockReset().mockResolvedValue(null)
  navigate.mockReset()
  decide.mockReset().mockResolvedValue('acceptada')
  query = ''
  params = {}
  arribaAmb = null
  URL.createObjectURL = () => 'blob:portada'
  URL.revokeObjectURL = () => undefined
})

describe('tornar a publicar després d’un desat a mitges', () => {
  it('actualitza quan el que ha fallat és la portada', async () => {
    uploadCover.mockRejectedValue(new Error('sense xarxa'))
    const { container } = munta()
    fireEvent.change(container.querySelector('input[type=file]')!, {
      target: { files: [new File(['x'], 'p.jpg', { type: 'image/jpeg' })] },
    })

    await publica(1)
    await publica(2)

    expect(saveEvent.mock.calls.map(([d]) => d.id)).toEqual([null, 'nou-1'])
  })

  it('si s’ha perdut la resposta, repeteix la mateixa petició', async () => {
    saveEvent.mockRejectedValue(new TypeError('Failed to fetch'))
    munta()

    await publica(1)
    await publica(2)

    const [primer, segon] = saveEvent.mock.calls
    expect([primer?.[0].id, segon?.[0].id]).toEqual([null, null])
    expect(primer?.[1]).toMatch(/^[0-9a-f-]{36}$/)
    expect(segon?.[1]).toBe(primer?.[1])
  })

  it('actualitza quan el que ha fallat és el mapa', async () => {
    saveGeo.mockRejectedValue(new Error('sense xarxa'))
    munta()
    fireEvent.click(screen.getByRole('button', { name: 'punt' }))

    await publica(1)
    await publica(2)

    expect(saveEvent.mock.calls.map(([d]) => d.id)).toEqual([null, 'nou-1'])
  })

  it('actualitza també després de copiar-ne un d’anterior', async () => {
    fetchTemplates.mockResolvedValue([
      {
        id: 'vell',
        titulo: 'Sopar',
        tipo: 'fiesta',
        starts_at: '2025-01-10T20:00:00Z',
        ends_at: '2025-01-10T23:00:00Z',
        reveal_at: null,
        ubicacion: null,
        descripcion: null,
        plazas: null,
        precio_cents: 0,
        puntos: 5,
        teaser: null,
        transport_info: null,
        cover_url: null,
        cal_confirmacio: false,
        te_cotxes: false,
        abast: 'comi',
      },
    ])
    saveGeo.mockRejectedValue(new Error('sense xarxa'))
    munta()
    fireEvent.click(screen.getByRole('button', { name: 'punt' }))
    await publica(1)

    fireEvent.click(await screen.findByRole('button', { name: /Sopar/ }))
    toca('junta.form.copyCta')
    escriu('junta.form.starts', '2030-01-10T21:00')
    escriu('junta.form.ends', '2030-01-11T02:00')
    // El punt triat abans se'n va amb el lloc que s'ha substituït.
    toca('punt')
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'junta.form.publish' })).toBeEnabled(),
    )
    await publica(2)

    expect(saveEvent.mock.calls.map(([d]) => d.id)).toEqual([null, 'nou-1'])
  })
})

const toca = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))
const escriu = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label, { selector: 'input' }), { target: { value } })

describe('els valors que no poden ser', () => {
  it.each([
    ['junta.form.places', '0', 'junta.form.placesBad'],
    ['junta.form.price', '-5', 'junta.form.priceBad'],
    ['junta.form.points', '-50', 'junta.form.pointsBad'],
  ])('%s = %s avisa al camp i no deixa publicar', (label, value, avis) => {
    munta()
    escriu(label, value)

    expect(screen.getByLabelText(label, { selector: 'input' })).toBeInvalid()
    expect(screen.getByLabelText(label, { selector: 'input' })).toHaveAccessibleDescription(avis)
    expect(screen.getByRole('button', { name: 'junta.form.publish' })).toBeDisabled()
  })

  it('una data passada es confirma abans de publicar', async () => {
    munta()
    escriu('junta.form.starts', '2020-01-10T21:00')
    escriu('junta.form.ends', '2020-01-11T02:00')

    toca('junta.form.publish')
    expect(saveEvent).not.toHaveBeenCalled()

    toca('junta.form.pastCta')
    await waitFor(() => expect(saveEvent).toHaveBeenCalled())
  })

  it('una reunió que era casa rural no s’emporta places, preu, confirmació ni cotxes', async () => {
    munta()
    escriu('junta.form.places', '8')
    escriu('junta.form.price', '5')
    toca('eventType.casa_rural')
    toca('eventType.reunio')
    toca('junta.form.publish')

    await waitFor(() => expect(saveEvent).toHaveBeenCalled())
    expect(saveEvent.mock.calls[0]?.[0]).toMatchObject({
      plazas: null,
      precio_cents: 0,
      cal_confirmacio: false,
      te_cotxes: false,
    })
  })
})

describe('el que s’ha escrit no es perd sense preguntar', () => {
  it('sortir amb canvis demana confirmació', () => {
    munta()
    const surt = screen.getAllByRole('link', { name: /junta.form.leaveIt/ })[0]!

    expect(fireEvent.click(surt)).toBe(false)
    expect(screen.getByRole('button', { name: 'junta.form.leaveCta' })).toBeInTheDocument()
  })

  it('el menú de la junta, fora del formulari, també pregunta', () => {
    render(<a href="/junta/socis">Socis</a>)
    munta()

    expect(fireEvent.click(screen.getByRole('link', { name: 'Socis' }))).toBe(false)
    expect(screen.getByRole('button', { name: 'junta.form.leaveCta' })).toBeInTheDocument()
  })
})

const fila = (mes: Record<string, unknown> = {}) => ({
  id: 'e1',
  titulo: 'Sopar',
  tipo: 'fiesta',
  starts_at: '2020-01-10T20:00:00Z',
  ends_at: '2020-01-10T23:00:00Z',
  reveal_at: null,
  published: false,
  ubicacion: null,
  descripcion: null,
  teaser: null,
  transport_info: null,
  cover_url: null,
  plazas: null,
  precio_cents: 0,
  puntos: 5,
  cal_confirmacio: false,
  te_cotxes: false,
  abast: 'comi',
  ...mes,
})

function obreEditor() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <EventFormScreen />
    </QueryClientProvider>,
  )
}

const trobaNom = async (name: string) => {
  await screen.findByRole('button', { name })
  return name
}

describe('un esborrany amb la data passada', () => {
  async function obre() {
    params = { id: 'e1' }
    fetchEvent.mockResolvedValue(fila())
    obreEditor()
    await screen.findByRole('switch', { name: /junta.form.draft/ })
  }

  it('el botó de publicar pregunta', async () => {
    await obre()
    toca('junta.form.publish')

    expect(screen.getByRole('button', { name: 'junta.form.pastCta' })).toBeInTheDocument()
    expect(saveEvent).not.toHaveBeenCalled()
  })

  it('l’interruptor també', async () => {
    await obre()
    fireEvent.click(screen.getByRole('switch', { name: /junta.form.draft/ }))

    expect(screen.getByText('junta.form.pastSure')).toBeInTheDocument()
    expect(setPublished).not.toHaveBeenCalled()

    toca('junta.form.pastCta')
    await waitFor(() => expect(setPublished).toHaveBeenCalled())
  })
})

describe('una reunió només de la junta', () => {
  it('no diu enlloc que la veurà tothom, i no ofereix el que no té', () => {
    munta()
    toca('eventType.reunio')

    expect(screen.getByText('junta.form.onlyJunta')).toBeInTheDocument()
    expect(screen.queryByText('junta.form.publishNow')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('junta.form.transport')).not.toBeInTheDocument()
    expect(screen.queryByRole('switch', { name: /junta.form.reveal/ })).not.toBeInTheDocument()
  })
})

describe('esborrar', () => {
  it('pregunta, i el botó que esborra no és com el que ho deixa estar', async () => {
    params = { id: 'e1' }
    fetchEvent.mockResolvedValue(fila())
    obreEditor()

    toca(await trobaNom('junta.form.delete'))
    const esborra = screen.getByRole('button', { name: 'junta.form.deleteConfirm' })
    const deixa = screen.getByRole('button', { name: 'actions.cancel' })
    expect(esborra.className).not.toBe(deixa.className)
  })
})

describe('ajornar i anul·lar un pla amb gent apuntada', () => {
  async function obre() {
    params = { id: 'e1' }
    fetchEvent.mockResolvedValue(
      fila({
        published: true,
        starts_at: '2031-01-10T20:00:00Z',
        ends_at: '2031-01-10T23:00:00Z',
      }),
    )
    fetchSignedUp.mockResolvedValue(9)
    obreEditor()
    await screen.findByRole('switch', { name: /junta.form.live/ })
  }

  it('abans de desar la data nova diu que l’app no els avisa', async () => {
    await obre()
    escriu('junta.form.starts', '2031-02-10T21:00')
    escriu('junta.form.ends', '2031-02-10T23:00')

    toca('junta.form.saveChanges')

    expect(await screen.findByText('junta.form.tell')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'junta.form.copyMessage' })).toBeInTheDocument()
    expect(saveEvent).not.toHaveBeenCalled()

    toca('junta.form.saveChanges')
    await waitFor(() => expect(saveEvent).toHaveBeenCalled())
  })

  it('en anul·lar-lo també', async () => {
    await obre()
    fireEvent.click(screen.getByRole('switch', { name: /junta.form.live/ }))

    expect(await screen.findByText('junta.form.tell')).toBeInTheDocument()
    toca('junta.form.unpublish')
    await waitFor(() => expect(setPublished).toHaveBeenCalled())
  })
})

describe('en tornar es diu què ha passat', () => {
  beforeEach(jaEsDit)

  it('en publicar, amb l’enllaç a la fitxa', async () => {
    munta()
    toca('junta.form.publish')

    await waitFor(() =>
      expect(queHaPassat()).toEqual({
        text: 'junta.form.saidPublished',
        to: '/esdeveniment/nou-1',
      }),
    )
  })

  it('en desar un esborrany, amb l’enllaç a l’editor', async () => {
    munta()
    toca('junta.form.saveDraft')

    await waitFor(() =>
      expect(queHaPassat()).toEqual({
        text: 'junta.form.saidSaved',
        to: '/junta/esdeveniment/nou-1',
      }),
    )
  })
})

describe('repetir un pla que ja ha passat', () => {
  async function obreVell() {
    params = { id: 'e1' }
    fetchEvent.mockResolvedValue(fila({ published: true }))
    obreEditor()
    await screen.findByRole('switch', { name: /junta.form.live/ })
  }

  it('té l’enllaç per repetir-lo', async () => {
    await obreVell()

    expect(screen.getByRole('link', { name: 'junta.form.repeat' })).toHaveAttribute(
      'href',
      '/junta/esdeveniment/nou?copia=e1',
    )
  })

  it('moure’l al futur amb gent fitxada es pregunta, i s’hi pot repetir', async () => {
    fetchCheckedIn.mockResolvedValue(24)
    await obreVell()
    escriu('junta.form.starts', '2031-02-10T21:00')
    escriu('junta.form.ends', '2031-02-10T23:00')
    toca('junta.form.saveChanges')

    expect(await screen.findByText('junta.form.moveAsk')).toBeInTheDocument()
    expect(saveEvent).not.toHaveBeenCalled()
    toca('junta.form.repeat')
    // Amb la data que s'acaba d'escriure, i com un pla nou.
    expect(navigate).toHaveBeenCalledWith('/junta/esdeveniment/nou?copia=e1', {
      state: {
        form: expect.objectContaining({ id: null, starts_at: '2031-02-10T21:00' }) as unknown,
      },
    })
  })

  it('en repetir-lo no es perd el que ja s’havia escrit', async () => {
    await obreVell()
    escriu('junta.form.name', 'Sopar segon')
    escriu('junta.form.starts', '2031-02-10T21:00')
    fetchCheckedIn.mockResolvedValue(24)
    toca('junta.form.saveChanges')
    await screen.findByText('junta.form.moveAsk')
    toca('junta.form.repeat')
    arribaAmb = (navigate.mock.calls[0]?.[1] as { state: unknown }).state
    cleanup()

    params = { id: 'nou' }
    query = 'copia=e1'
    obreEditor()
    expect(await screen.findByDisplayValue('Sopar segon')).toBeInTheDocument()
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'junta.form.publish' })).toBeEnabled(),
    )
    toca('junta.form.publish')
    await waitFor(() => expect(saveEvent.mock.calls[0]?.[0]).toMatchObject({ id: null }))
  })

  it('en un altre lloc, el punt del mapa vell no es copia', async () => {
    query = 'copia=e1'
    fetchEvent.mockResolvedValue(fila({ ubicacion: 'Sala Alfa' }))
    fetchGeo.mockResolvedValue({ lat: 41.5, lng: 2.4, radi_m: 90 })
    obreEditor()
    await screen.findByDisplayValue('Sala Alfa')
    fireEvent.change(screen.getByDisplayValue('Sala Alfa'), { target: { value: 'Pavelló Beta' } })
    escriu('junta.form.starts', '2031-01-10T21:00')
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'junta.form.publish' })).toBeEnabled(),
    )
    toca('junta.form.publish')

    await waitFor(() => expect(saveEvent).toHaveBeenCalled())
    await waitFor(() => expect(queHaPassat()?.text).toContain('junta.form.saidPublished'))
    expect(saveGeo).not.toHaveBeenCalled()
  })

  it('la còpia surt omplerta amb tot menys les dates, i amb el punt del mapa', async () => {
    query = 'copia=e1'
    fetchEvent.mockResolvedValue(fila({ ubicacion: 'Sala Alfa', plazas: 40, precio_cents: 500 }))
    fetchGeo.mockResolvedValue({ lat: 41.5, lng: 2.4, radi_m: 90 })
    obreEditor()

    const valor = (label: string) =>
      screen.getByLabelText<HTMLInputElement>(label, { selector: 'input' }).value
    await screen.findByDisplayValue('Sopar')
    expect(valor('junta.form.places')).toBe('40')
    expect(valor('junta.form.price')).toBe('5')
    expect(valor('junta.form.starts')).toBe('')
    expect(valor('junta.form.ends')).toBe('')

    escriu('junta.form.starts', '2031-01-10T21:00')
    escriu('junta.form.ends', '2031-01-10T23:00')
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'junta.form.publish' })).toBeEnabled(),
    )
    toca('junta.form.publish')

    await waitFor(() =>
      expect(saveGeo).toHaveBeenCalledWith('nou-1', { lat: 41.5, lng: 2.4, radi_m: 90 }),
    )
    expect(saveEvent.mock.calls[0]?.[0]).toMatchObject({ id: null, plazas: 40 })
  })
})

describe('els punts per defecte', () => {
  it('en canviar de tipus no s’arrosseguen els de l’altre', () => {
    munta()
    escriu('junta.form.points', '30')
    toca('eventType.casa_rural')

    expect(screen.getByLabelText('junta.form.points', { selector: 'input' })).toHaveValue(null)
  })
})

describe('d’una idea a un pla', () => {
  beforeEach(jaEsDit)

  async function obre() {
    query = 'idea=i1'
    obreEditor()
    await screen.findByDisplayValue('Torneig')
    expect(screen.getByDisplayValue('Al hall')).toBeInTheDocument()
    escriu('junta.form.starts', '2031-01-10T21:00')
    escriu('junta.form.ends', '2031-01-10T23:00')
    toca('junta.form.publish')
  }

  it('surt amb el text posat i, en desar, s’accepta amb el pla nou', async () => {
    await obre()

    await waitFor(() => expect(decide).toHaveBeenCalledWith('i1', true, '', 'nou-1'))
  })

  it('un esborrany no l’accepta, i es diu', async () => {
    query = 'idea=i1'
    obreEditor()
    await screen.findByDisplayValue('Torneig')
    escriu('junta.form.starts', '2031-01-10T21:00')
    toca('junta.form.saveDraft')

    await waitFor(() => expect(queHaPassat()?.text).toContain('junta.form.ideaLater'))
    expect(decide).not.toHaveBeenCalled()
  })

  it('si acceptar-la falla, el pla es queda i es diu', async () => {
    decide.mockRejectedValue(new Error('sense xarxa'))
    await obre()

    await waitFor(() => expect(queHaPassat()?.text).toContain('junta.form.ideaStillOpen'))
  })
})

describe('el formulari curt', () => {
  const mes = () => screen.getByRole('button', { name: 'junta.form.more' })
  const valor = (label: string) =>
    screen.getByLabelText<HTMLInputElement>(label, { selector: 'input' }).value

  it('en crear, el que no cal és plegat', () => {
    munta()

    expect(mes()).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('switch', { name: /junta.form.reveal/ })).not.toBeInTheDocument()
    fireEvent.click(mes())
    expect(screen.getByRole('switch', { name: /junta.form.reveal/ })).toBeInTheDocument()
  })

  it('surt obert si a dins hi ha un valor que no és el de sèrie', async () => {
    params = { id: 'e1' }
    fetchEvent.mockResolvedValue(fila({ transport_info: 'L’últim tren' }))
    obreEditor()

    await screen.findByDisplayValue('Sopar')
    expect(mes()).toHaveAttribute('aria-expanded', 'true')
  })

  it('la durada també es conserva si l’inici es buida mentre s’escriu', () => {
    munta()
    escriu('junta.form.starts', '')
    escriu('junta.form.starts', '2030-03-01T22:00')

    expect(valor('junta.form.ends')).toBe('2030-03-02T03:00')
  })

  it('l’hora de destapar es pot buidar i el pla continua tapat', () => {
    munta()
    fireEvent.click(mes())
    fireEvent.click(screen.getByRole('switch', { name: /junta.form.reveal/ }))
    escriu('junta.form.revealAt', '')

    expect(screen.getByRole('switch', { name: /junta.form.reveal/ })).toBeChecked()
    expect(screen.getByRole('button', { name: 'junta.form.publish' })).toBeDisabled()
  })

  it('tornar al tipus que tenia en recupera els punts i les opcions', async () => {
    params = { id: 'e1' }
    fetchEvent.mockResolvedValue(
      fila({
        published: true,
        puntos: 15,
        cal_confirmacio: false,
        ends_at: '2020-01-11T00:00:00Z',
      }),
    )
    obreEditor()
    await screen.findByDisplayValue('Sopar')
    toca('eventType.casa_rural')
    toca('eventType.fiesta')
    toca('junta.form.saveChanges')

    await waitFor(() =>
      expect(saveEvent.mock.calls[0]?.[0]).toMatchObject({
        puntos: 15,
        cal_confirmacio: false,
        ends_at: '2020-01-11T00:00:00.000Z',
      }),
    )
  })

  it('en moure l’inici, el final conserva la durada', () => {
    munta()
    escriu('junta.form.starts', '2030-03-01T22:00')

    expect(valor('junta.form.ends')).toBe('2030-03-02T03:00')
  })

  it('sense final, el posa quatre hores després', () => {
    munta()
    escriu('junta.form.ends', '')
    escriu('junta.form.starts', '2030-03-01T22:00')

    expect(valor('junta.form.ends')).toBe('2030-03-02T02:00')
  })
})
