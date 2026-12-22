import { randomUUID } from 'node:crypto'

import { afterAll, beforeAll, expect, it } from 'vitest'

import { anonClient, as, type Client, F, rpc, serviceClient, stack } from './helpers'

/**
 * Aquestes dades de prova són descartables. El test de pagament llegeix de nou
 * les dues files d'assistència reals.
 */
let junta: Client
let alfa: Client
let bravo: Client
const events: string[] = []
const start = new Date(Date.now() + 60 * 60_000).toISOString()
const prefix = 'Trobada de prova amb el mateix prefix'

beforeAll(async () => {
  if (!['localhost', '127.0.0.1'].includes(new URL(stack.apiUrl).hostname)) {
    throw new Error('Aquesta prova requereix Supabase local')
  }
  const accounts = await Promise.all([as('junta_alfa'), as('alfa'), as('bravo')])
  junta = accounts[0]
  alfa = accounts[1]
  bravo = accounts[2]
})

afterAll(async () => {
  for (const id of events) {
    // La RPC d'esborrat habitual protegeix el llibre de punts, inclosa una
    // fitxada de zero punts. Només s'eliminen les entrades sintètiques del llibre
    // de les dades de prova creades per aquesta suite.
    const ledger = await serviceClient().from('points_log').delete().eq('event_id', id)
    expect(ledger.error).toBeNull()
    const { error } = await rpc(junta, 'admin_delete_event', { p_event_id: id })
    expect(error).toBeNull()
  }
})

async function festival(suffix: string, confirm = false) {
  const { data, error } = await rpc<string>(junta, 'admin_save_event', {
    p_titulo: `${prefix} ${suffix}`,
    p_tipo: 'fiesta',
    p_starts_at: start,
    p_ends_at: new Date(Date.parse(start) + 2 * 60 * 60_000).toISOString(),
    p_plazas: 1,
    p_precio_cents: 500,
    p_puntos: 0,
    p_published: true,
    p_cal_confirmacio: confirm,
  })
  expect(error).toBeNull()
  if (data === null) throw new Error('Falta el registre de prova')
  events.push(data)
  return data
}

async function join(client: Client, eventId: string, expected: string) {
  const { data, error } = await rpc<{ estado: string }>(client, 'set_attendance', {
    p_event_id: eventId,
    p_estado: 'si',
  })
  expect(error).toBeNull()
  expect(data?.estado).toBe(expected)
}

it('confirma una sola plaça i desa la segona resposta a la cua', async () => {
  const eventId = await festival('Alfa')
  const otherSession = anonClient()
  const signIn = await otherSession.auth.signInWithPassword({
    email: 'alfa@example.test',
    password: 'test-password-0000',
  })
  expect(signIn.error).toBeNull()
  await Promise.all([join(alfa, eventId, 'si'), join(otherSession, eventId, 'si')])
  await join(bravo, eventId, 'espera')
  const rows = await junta.from('attendances').select('user_id, estado').eq('event_id', eventId)
  expect(rows.error).toBeNull()
  expect(rows.data).toEqual(
    expect.arrayContaining([
      { user_id: F.alfa, estado: 'si' },
      { user_id: F.bravo, estado: 'espera' },
    ]),
  )
  expect(rows.data).toHaveLength(2)
})

it('aprova el soci i marca només l’assistència del segon esdeveniment', async () => {
  const first = await festival('Blau', true)
  const second = await festival('Verd')
  await join(alfa, first, 'sollicitat')
  const approved = await rpc(junta, 'admin_decide_attendance', {
    p_event_id: first,
    p_user_id: F.alfa,
    p_accepta: true,
  })
  expect(approved.error).toBeNull()
  expect(approved.data).toMatchObject({ estat: 'si' })
  await join(alfa, first, 'si')
  await join(alfa, second, 'si')

  const load = () =>
    serviceClient()
      .from('attendances')
      .select('id, event_id, estado, pagado')
      .in('event_id', [first, second])
  const before = await load()
  expect(before.error).toBeNull()
  const a = before.data?.find((row) => row.event_id === first)
  const b = before.data?.find((row) => row.event_id === second)
  if (a === undefined || b === undefined) throw new Error('Falten les assistències de prova')
  expect(a.estado).toBe('si')
  expect(new Set([a.id, b.id, first, second]).size).toBe(4)

  const args = { p_attendance_id: b.id, p_pagado: true }
  expect((await rpc(alfa, 'admin_set_paid', args)).error?.code).toBe('42501')
  expect((await rpc(junta, 'admin_set_paid', args)).error).toBeNull()
  const after = await load()
  expect(after.error).toBeNull()
  expect(after.data).toHaveLength(2)
  expect(after.data).toEqual(
    expect.arrayContaining([
      { ...a, pagado: false },
      { ...b, pagado: true },
    ]),
  )
})

it('la porta llegeix el context amb el compte autoritzat i reenvia la mateixa clau una sola vegada', async () => {
  const eventId = await festival('Porta')
  await join(alfa, eventId, 'si')
  const identity = await junta
    .from('events_public')
    .select('id, titulo, starts_at')
    .eq('id', eventId)
    .single()
  expect(identity.error).toBeNull()
  expect(identity.data).toMatchObject({ id: eventId, titulo: `${prefix} Porta` })
  expect(Date.parse(identity.data?.starts_at ?? '')).toBe(Date.parse(start))
  const args = { p_event_id: eventId, p_user_id: F.alfa, p_client_request_id: randomUUID() }
  expect((await rpc(alfa, 'check_in', args)).error?.code).toBe('42501')
  const scan = await rpc(junta, 'check_in', args)
  expect(scan.error).toBeNull()
  expect(scan.data).toMatchObject({ status: 'ok' })
  const replay = await rpc(junta, 'check_in', args)
  expect(replay.error).toBeNull()
  expect(replay.data).toMatchObject({ status: 'ok', points_awarded: 0 })
  const rows = await junta.from('attendances').select('estado').eq('event_id', eventId)
  expect(rows.error).toBeNull()
  expect(rows.data).toEqual([{ estado: 'asistio' }])
})

it('refusa repetir una plaça antiga quan el compte ja no és actiu', async () => {
  const eventId = await festival('Permisos')
  const insert = await serviceClient()
    .from('attendances')
    .insert([
      { event_id: eventId, user_id: F.pendent, estado: 'si' },
      { event_id: eventId, user_id: F.baixa, estado: 'si' },
    ])
  expect(insert.error).toBeNull()

  for (const handle of ['pendent_alfa', 'baixa_alfa']) {
    const { error } = await rpc(await as(handle), 'set_attendance', {
      p_event_id: eventId,
      p_estado: 'si',
    })
    expect(error?.code).toBe('42501')
  }
})

it('refusa repetir una plaça si la junta ha despublicat l’esdeveniment', async () => {
  const eventId = await festival('Despublicat')
  await join(alfa, eventId, 'si')
  const { error } = await rpc(junta, 'admin_set_published', {
    p_event_id: eventId,
    p_published: false,
  })
  expect(error).toBeNull()
  const repeat = await rpc(alfa, 'set_attendance', { p_event_id: eventId, p_estado: 'si' })
  expect(repeat.error?.code).toBe('42501')
})
