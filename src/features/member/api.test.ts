import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * La base serveix a la junta les seves reunions i qui les tapa al perfil públic és
 * `fetchMemberNights`: per això es prova al client.
 * `abast` ha de ser al `select`, o el filtre no treu res.
 */

let selectDemanat = ''
let files: unknown[] = []

vi.mock('@/lib/supabase', () => {
  // El doble ha de ser un thenable, com el constructor de supabase-js.
  const builder = {
    select(columnes: string) {
      selectDemanat = columnes
      return builder
    },
    eq() {
      return builder
    },
    then(onFulfilled: (r: { data: unknown; error: null }) => unknown) {
      return Promise.resolve({ data: files, error: null }).then(onFulfilled)
    },
  }
  return {
    supabase: { from: () => builder, rpc: () => Promise.resolve({ data: null, error: null }) },
    rpc: () => Promise.resolve({ data: null, error: null }),
  }
})

const { fetchMemberNights } = await import('./api')

const JUNTA = '00000000-0000-4000-8000-00000000fa01'
const COMI = '00000000-0000-4000-8000-00000000fa02'

/** Tal com arriba quan qui mira és de la junta: l'incrustat ve sencer. */
function fila(event_id: string, abast: 'comi' | 'junta', titulo: string) {
  return {
    event_id,
    events: {
      abast,
      starts_at: '2026-09-01T18:00:00Z',
      tipo: 'reunio',
      event_details: { ends_at: '2026-09-01T20:00:00Z' },
      event_title: { titulo },
    },
  }
}

beforeEach(() => {
  selectDemanat = ''
  files = []
})

describe('les nits del perfil públic, mirades per algú de la junta', () => {
  it('no hi posa la reunió de junta encara que la base la serveixi sencera', async () => {
    files = [fila(JUNTA, 'junta', 'Reunio tancada inventada')]

    expect(await fetchMemberNights('qui-sigui')).toEqual([])
  })

  it('i sí la de la comi: el buit de sobre no és que no torni res', async () => {
    files = [fila(COMI, 'comi', 'Trobada oberta inventada')]

    const nits = await fetchMemberNights('qui-sigui')

    expect(nits.map((n) => n.event_id)).toEqual([COMI])
  })

  it('no en deixa escapar el títol, que és la meitat del que es filtrava', async () => {
    files = [fila(JUNTA, 'junta', 'Reunio tancada inventada'), fila(COMI, 'comi', 'Oberta')]

    const nits = await fetchMemberNights('qui-sigui')

    expect(nits.map((n) => n.titol)).toEqual(['Oberta'])
  })

  it('continua traient la fila que la política ja ha buidat a un soci ras', async () => {
    // Per a qui no és de la junta, `events` arriba a null.
    files = [{ event_id: JUNTA, events: null }, fila(COMI, 'comi', 'Oberta')]

    expect((await fetchMemberNights('qui-sigui')).map((n) => n.event_id)).toEqual([COMI])
  })

  it('demana `abast` a la base, sense la qual el filtre és un no-op silenciós', async () => {
    await fetchMemberNights('qui-sigui')

    expect(selectDemanat).toContain('abast')
    // I el control positiu de la cadena: que no s'hagi quedat buida perquè el
    // doble no ha arribat a rebre cap `select`.
    expect(selectDemanat).toContain('starts_at')
  })
})
