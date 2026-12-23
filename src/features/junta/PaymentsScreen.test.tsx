import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { EventRow } from '@/lib/schema'

import type * as EventApiType from '@/features/event/api'
import type * as MeetingApiType from '@/features/event/meetingApi'
import { formatDateTime } from '@/i18n/format'

import type * as EventsApiType from './eventsApi'
import type * as PaymentsApiType from './paymentsApi'
import type { AttendeeRow } from './paymentsApi'

/**
 * Els tres estats de la pantalla de pagaments que no són «aquí tens la llista».
 *
 * Tots tres eren arreglaments sense cap prova al darrere: es podien revertir
 * sencers i les proves seguien verdes, que és el mateix que no tenir-ne. Els
 * tres diuen una cosa sobre gent i diners amb el que encara no se sap, i és
 * exactament on una pantalla es pot equivocar sense que es noti:
 *
 *   - amb la consulta d'apuntats en vol o petada, `rows` arriba buida i a la
 *     branca de franc aquell número ÉS la gent: «QUI VE / 0 / que han dit que
 *     sí» és un zero indistingible de la veritat;
 *   - amb un id que ja no és a la llista de la junta, «encara no hi ha res al
 *     calendari» ho desmenteix el selector de set esdeveniments de just a sobre;
 *   - i aquell selector, amb un `value` que no és cap de les seves opcions,
 *     ensenya la PRIMERA com si estigués triada, o sigui que el títol de dalt
 *     i el cos de sota parlen de dos esdeveniments diferents.
 *
 * Es munta la pantalla sencera i no cap tros: les tres decisions són `if`s dins
 * de la JSX i el que es prova és què es llegeix, no quina branca s'ha pres.
 */

const EVENT_A = '00000000-0000-4000-8000-00000000ea01'
const EVENT_B = '00000000-0000-4000-8000-00000000ea02'
const FORA = '00000000-0000-4000-8000-00000000ea99'

/** Una fila d'`events_public` sencera, perquè `EventRow` no admet forats. */
const BASE: EventRow = {
  a_la_uni: false,
  abast: 'tots',
  acta: null,
  cal_confirmacio: true,
  cover_url: null,
  created_at: '2026-09-01T10:00:00.000Z',
  created_by: null,
  descripcion: null,
  ends_at: null,
  hores_verificat_at: null,
  hores_verificat_per: null,
  id: EVENT_A,
  minuts_memoria: 0,
  plazas: null,
  precio_cents: 0,
  published: true,
  puntos: 10,
  reveal_at: null,
  revelat: true,
  starts_at: '2026-09-25T19:00:00.000Z',
  tancada_at: null,
  te_cotxes: false,
  teaser: null,
  tipo: 'festa',
  titulo: 'Festa Alfa',
  transport_info: null,
  ubicacion: null,
}

const LLISTA: readonly EventRow[] = [
  BASE,
  { ...BASE, id: EVENT_B, titulo: 'Sopar Bravo', starts_at: '2026-09-27T20:00:00.000Z' },
]

/** Qui hi ha a la URL, per prova. */
let params: { readonly eventId?: string } = {}
/** Què torna la llista d'esdeveniments, per prova. */
let events: () => Promise<EventRow[]> = () => Promise.resolve([...LLISTA])
/** Què torna la llista d'apuntats, per prova. */
const attendees = vi.fn<(id: string) => Promise<AttendeeRow[]>>()
/** Què troba la pantalla quan va a buscar un esdeveniment que no és a la llista. */
let single: (id: string) => Promise<EventRow | null> = () => Promise.resolve(null)
const navigate = vi.fn()
const setPaid = vi.fn()
const fetchRoster = vi.fn()

vi.mock('react-i18next', () => ({
  // Les claus, sense traduir: el que es prova és quina frase es tria.
  useTranslation: () => ({ t: (key: string) => key, i18n: { resolvedLanguage: 'ca' } }),
}))

vi.mock('react-router', () => ({
  useParams: () => params,
  useNavigate: () => navigate,
  useLocation: () => ({ pathname: '/junta/pagaments', search: '' }),
  Link: ({ children }: { readonly children: ReactNode }) => <a href="#">{children}</a>,
}))

vi.mock('@/features/event/api', async (importOriginal) => {
  const real = await importOriginal<typeof EventApiType>()
  return { ...real, fetchEvent: (id: string) => single(id) }
})

vi.mock('@/features/event/meetingApi', async (importOriginal) => ({
  ...(await importOriginal<typeof MeetingApiType>()),
  fetchRoster: (id: string) => fetchRoster(id) as unknown,
}))

vi.mock('./eventsApi', async (importOriginal) => {
  const real = await importOriginal<typeof EventsApiType>()
  return { ...real, fetchJuntaEvents: () => events() }
})

vi.mock('./paymentsApi', async (importOriginal) => {
  const real = await importOriginal<typeof PaymentsApiType>()
  return {
    ...real,
    fetchAttendees: attendees,
    fetchRequests: () => Promise.resolve([]),
    fetchQueue: () => Promise.resolve([]),
    setPaid,
  }
})

const { PaymentsScreen } = await import('./PaymentsScreen')

function munta() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<PaymentsScreen />, {
    wrapper: ({ children }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  })
}

beforeEach(() => {
  params = {}
  events = () => Promise.resolve([...LLISTA])
  attendees.mockReset().mockResolvedValue([])
  single = () => Promise.resolve(null)
  navigate.mockReset()
  setPaid.mockReset().mockResolvedValue(undefined)
})

describe('la capçalera de pagaments', () => {
  it('no canta un zero que encara no ha comptat', async () => {
    // Mai no torna: la consulta d'apuntats es queda en vol, que és el cas del
    // metro i el de la festa amb dos-cents mòbils a la mateixa antena.
    attendees.mockImplementation(() => new Promise<AttendeeRow[]>(() => undefined))
    munta()

    // El títol sí que hi és: el decideix el preu, que ja ha arribat amb
    // l'esdeveniment, i per això la prova no passa només perquè no hi hagi res.
    await screen.findByText('junta.payments.whoComes')

    expect(screen.queryByText('junta.payments.saidYes')).toBeNull()
    expect(screen.queryByText('0')).toBeNull()
    // I es veu que està carregant, que és l'altra meitat: amagar el número
    // sense dir que allò arribarà seria una pantalla mig buida sense motiu.
    expect(document.querySelector('[aria-busy="true"]')).not.toBeNull()
  })

  it('ni tampoc quan la consulta ha petat', async () => {
    attendees.mockRejectedValue(new Error('sense xarxa'))
    munta()

    await screen.findByText('junta.payments.whoComes')
    await screen.findByRole('alert')

    expect(screen.queryByText('junta.payments.saidYes')).toBeNull()
    expect(screen.queryByText('0')).toBeNull()
    // Amb error no hi va silueta: una silueta promet que allò arribarà.
    expect(document.querySelector('[aria-busy="true"]')).toBeNull()
  })

  it('i el diu quan ja el té', async () => {
    attendees.mockResolvedValue([
      { id: 'a1', user_id: 'u1', pagado: false, estado: 'si', profiles: null },
      { id: 'a2', user_id: 'u2', pagado: false, estado: 'si', profiles: null },
    ])
    munta()

    // Si no fos per aquesta, les dues de sobre passarien amb la capçalera
    // esborrada del tot.
    expect(await screen.findByText('junta.payments.saidYes')).toBeInTheDocument()
    expect(screen.getByText('2')).toBeInTheDocument()
  })
})

describe('un esdeveniment que ja no surt a la llista de la junta', () => {
  it('es va a buscar i es tria, perquè s’hi arriba des de la seva fitxa', async () => {
    // L'issue #28: Pagaments penja de la fitxa de cada esdeveniment, i la
    // llista només arriba vuit hores enrere. La festa de la setmana passada
    // s'ha de poder cobrar igual.
    params = { eventId: FORA }
    single = (id) =>
      Promise.resolve({
        ...BASE,
        id,
        titulo: 'Festa de la setmana passada',
        starts_at: '2026-09-18T19:00:00.000Z',
      })
    munta()

    await waitFor(() => {
      const select = screen.getAllByRole('combobox')[0] as HTMLSelectElement
      expect(select.value).toBe(FORA)
    })
    const select = screen.getAllByRole('combobox')[0] as HTMLSelectElement
    expect(select.selectedOptions[0]?.textContent).toContain('Festa de la setmana passada')
    // Al seu lloc del calendari: és la més antiga, o sigui la primera.
    expect(select.options[0]?.value).toBe(FORA)
    expect(screen.queryByText('junta.payments.notInList')).toBeNull()
  })

  it('no és un calendari buit', async () => {
    params = { eventId: FORA }
    munta()

    expect(await screen.findByText('junta.payments.notInList')).toBeInTheDocument()
    expect(screen.queryByText('junta.noEvents')).toBeNull()
    expect(attendees).not.toHaveBeenCalled()
  })

  it('i un calendari buit ho continua sent', async () => {
    events = () => Promise.resolve([])
    munta()

    expect(await screen.findByText('junta.noEvents')).toBeInTheDocument()
    expect(screen.queryByText('junta.payments.notInList')).toBeNull()
  })

  it('i el selector de dalt no ensenya el primer esdeveniment com si l’haguessin triat', async () => {
    params = { eventId: FORA }
    munta()

    await screen.findByText('junta.payments.notInList')

    // Hi ha dos selectors, el del capçal de mòbil i el de la fila de portàtil,
    // i els dos han de dir el mateix: el que es prova és el component, i l'un
    // amagat per CSS no el fa menys llegible per a qui el troba.
    const selectors = await screen.findAllByRole('combobox')
    expect(selectors.length).toBeGreaterThan(0)

    for (const node of selectors) {
      const select = node as HTMLSelectElement
      // Sense opció buida, el navegador tria la primera tot sol i el `value`
      // del `select` passa a ser l'id de la Festa Alfa.
      expect(select.value).toBe('')
      const triat = select.selectedOptions[0]
      expect(triat?.textContent).toContain('junta.payments.pickPrompt')
      expect(triat?.textContent).not.toContain('Festa Alfa')
    }
  })

  it('i amb un esdeveniment de debò el selector sí que el porta triat', async () => {
    params = { eventId: EVENT_B }
    munta()

    // La germana de sobre: sense aquesta, un selector que no triés mai res
    // passaria igual.
    await waitFor(() => {
      const select = screen.getAllByRole('combobox')[0] as HTMLSelectElement
      expect(select.value).toBe(EVENT_B)
    })
    const select = screen.getAllByRole('combobox')[0] as HTMLSelectElement
    expect(select.selectedOptions[0]?.textContent).toContain('Sopar Bravo')
    expect(screen.queryByText('junta.payments.pickPrompt')).toBeNull()
  })
})

describe('la identificació del registre seleccionat', () => {
  it('mostra el títol complet abans de cobrar i en canviar de registre cobra la fila nova', async () => {
    const prefix = 'Festa de prova amb el mateix títol llarg fins a la darrera paraula'
    const first = { ...BASE, precio_cents: 1500, titulo: `${prefix} Alfa` }
    const second = {
      ...first,
      id: EVENT_B,
      titulo: `${prefix} Bravo`,
      starts_at: '2026-09-25T20:00:00.000Z',
    }
    const firstDate = formatDateTime(new Date(first.starts_at), 'ca')
    const secondDate = formatDateTime(new Date(second.starts_at), 'ca')
    events = () => Promise.resolve([first, second])
    const alice = {
      id: 'attendance-alfa',
      user_id: 'u1',
      pagado: false,
      estado: 'si' as const,
      profiles: null,
    }
    const bob = { ...alice, id: 'attendance-bravo' }
    const rows = new Map([
      [EVENT_A, alice],
      [EVENT_B, bob],
    ])
    attendees.mockImplementation((eventId) => {
      const row = rows.get(eventId)
      return Promise.resolve(row === undefined ? [] : [{ ...row }])
    })
    setPaid.mockImplementation((attendanceId: string, paid: boolean) => {
      const row = [...rows.values()].find((entry) => entry.id === attendanceId)
      if (!row) return Promise.reject(new Error('Assistència de prova no trobada'))
      row.pagado = paid
      return Promise.resolve()
    })

    const { rerender } = munta()
    const a = await screen.findByText(`${firstDate} · ${first.titulo}`, { selector: 'p' })
    const firstPay = await screen.findByRole('button', { name: /junta.payments.pending/ })
    expect(a.compareDocumentPosition(firstPay) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()

    const [picker] = screen.getAllByRole('combobox', { name: 'junta.payments.pickEvent' })
    if (picker === undefined) throw new Error('Falta el selector de pagaments')
    fireEvent.change(picker, { target: { value: EVENT_B } })
    expect(navigate).toHaveBeenCalledWith(`/junta/pagaments/${EVENT_B}`, { replace: true })

    params = { eventId: EVENT_B }
    rerender(<PaymentsScreen />)
    expect(
      await screen.findByText(`${secondDate} · ${second.titulo}`, { selector: 'p' }),
    ).toBeVisible()
    expect(screen.queryByText(`${firstDate} · ${first.titulo}`, { selector: 'p' })).toBeNull()
    fireEvent.click(await screen.findByRole('button', { name: /junta.payments.pending/ }))

    await waitFor(() => expect(setPaid).toHaveBeenCalledExactlyOnceWith(bob.id, true))
    expect(await screen.findByRole('button', { name: /junta.payments.paid/ })).toBeVisible()
    params = { eventId: EVENT_A }
    rerender(<PaymentsScreen />)
    expect(await screen.findByRole('button', { name: /junta.payments.pending/ })).toBeVisible()
    expect([alice.pagado, bob.pagado]).toEqual([false, true])
  })

  it('identifica un esdeveniment amb el títol ocult amb la data i els interrogants', async () => {
    events = () => Promise.resolve([{ ...BASE, titulo: null, revelat: false }])
    munta()

    const date = formatDateTime(new Date(BASE.starts_at), 'ca')
    expect(await screen.findByText(`${date} · ? ? ?`, { selector: 'p' })).toBeVisible()
    expect(screen.queryByText('Festa Alfa', { exact: false })).toBeNull()
  })
})

const person = (id: string, nombre: string, pagado: boolean): AttendeeRow => ({
  id,
  user_id: id,
  pagado,
  estado: 'si',
  profiles: { nombre, avatar_url: null, escola: null, curs: null, extern: false },
})

describe('qui ha pagat', () => {
  beforeEach(() => {
    events = () => Promise.resolve([{ ...BASE, precio_cents: 300 }])
    attendees.mockResolvedValue([person('a', 'Àlex Puig', true), person('b', 'Berta Roca', false)])
  })

  it('es pot buscar pel nom sense accents i quedar-se amb qui falta', async () => {
    munta()
    await screen.findByText('Àlex Puig')

    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'alex' } })
    expect(screen.queryByText('Berta Roca')).toBeNull()

    fireEvent.change(screen.getByRole('searchbox'), { target: { value: '' } })
    fireEvent.click(screen.getByRole('button', { name: 'junta.payments.filterMissing' }))
    expect(screen.getByText('Berta Roca')).toBeInTheDocument()
    expect(screen.queryByText('Àlex Puig')).toBeNull()
  })

  it('si no es pot desar, l’error surt a la fila que s’ha tocat', async () => {
    setPaid.mockRejectedValue(new Error('500'))
    munta()

    fireEvent.click(await screen.findByRole('button', { name: /Berta Roca/ }))

    const error = await screen.findByRole('alert')
    expect(error.closest('li')).toHaveTextContent('Berta Roca')
  })
})

describe('sense diners', () => {
  it('una activitat gratuïta només diu qui ve', async () => {
    attendees.mockResolvedValue([person('a', 'Àlex Puig', false)])
    munta()

    await screen.findByText('Àlex Puig')
    expect(screen.getByRole('heading', { name: 'junta.payments.whoComes' })).toBeInTheDocument()
    expect(screen.queryByText(/junta.payments.(bizum|pending|filter|title)/)).toBeNull()
  })

  it('d’una reunió surt qui ha dit que hi serà, i ningú més', async () => {
    params = { eventId: FORA }
    single = (id) => Promise.resolve({ ...BASE, id, tipo: 'reunio' })
    fetchRoster.mockResolvedValue([
      { user_id: 'a', nombre: 'Àlex Puig', avatar_url: null, estado: 'si' },
      { user_id: 'b', nombre: 'Berta Roca', avatar_url: null, estado: 'no' },
    ])
    munta()

    await screen.findByText('Àlex Puig')
    expect(screen.queryByText('Berta Roca')).toBeNull()
    expect(attendees).not.toHaveBeenCalled()
  })
})
