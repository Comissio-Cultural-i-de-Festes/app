import { beforeAll, describe, expect, it } from 'vitest'

import { type Client, as } from './helpers'

/**
 * Les formes que realment reben les pantalles d'inici i de rànquing.
 *
 * Aquests no són tests de polítiques. Són aquí perquè és l'únic nivell que passa
 * per PostgREST, i tot el que s'afirma a sota és un fet sobre PostgREST que cap
 * SQL no pot demostrar: si una fila incrustada arriba com a objecte o com a array,
 * si les columnes d'una RPC tenen els noms que espera qui crida, o si un filtre
 * sobre una vista s'aplica abans o després de la política.
 *
 * Equivocar-se en la forma de l'embed és silenciós. `row.profiles?.nombre` sobre
 * un array és `undefined`, així que els avatars es renderitzen com a marcadors
 * de posició i la línia «s'han apuntat avui» simplement no apareix, sense cap
 * error enlloc.
 */

const EVENT_REVEALED = '00000000-0000-4000-8000-0000000000e1'

let member: Client

beforeAll(async () => {
  member = await as('alfa')
})

describe('the home screen queries', () => {
  it('embeds the profile as one object, not a list of one', async () => {
    // Clau forana amb nom, no un `profiles(...)` a seques: attendances apunta a
    // profiles dues vegades, així que PostgREST es nega a endevinar i retorna
    // PGRST201.
    //
    // Un sol literal de cadena, no una concatenació: supabase-js llegeix la
    // llista de select a nivell de tipus, i tot el que no pot veure com a
    // literal cau a una forma de fila desconeguda.
    const { data, error } = await member
      .from('attendances')
      .select(
        'user_id, event_id, estado, created_at, profiles!attendances_user_id_fkey(nombre, avatar_url)',
      )
      .eq('event_id', EVENT_REVEALED)

    expect(error).toBeNull()
    expect(data?.length).toBeGreaterThan(0)

    const row = data?.[0]
    expect(Array.isArray(row?.profiles)).toBe(false)
    expect(typeof row?.profiles?.nombre).toBe('string')
  })

  it('embeds no profile a member is not allowed to read', async () => {
    // L'embed segueix una clau forana, i una clau forana no és una llicència: el
    // join continua subjecte a les polítiques de profiles. Si això deixa de ser
    // cert, el filtre hide_from_ranking del rànquing es podria saltar demanant
    // attendances en lloc seu.
    const { data, error } = await member
      .from('attendances')
      .select('estado, profiles!attendances_user_id_fkey(nombre)')
      .eq('event_id', EVENT_REVEALED)

    expect(error).toBeNull()
    expect(data?.every((r) => r.estado === 'si' || r.estado === 'asistio')).toBe(true)
  })

  it('lists upcoming published events with their detail columns', async () => {
    const { data, error } = await member
      .from('events_public')
      .select('id, titulo, starts_at, revelat, plazas, descripcion, ubicacion')
      .eq('published', true)
      .gte('starts_at', new Date(Date.now() - 6 * 3_600_000).toISOString())
      .order('starts_at', { ascending: true })

    expect(error).toBeNull()
    expect(data?.length).toBeGreaterThan(0)

    // La pantalla llegeix `revelat` i espera que les columnes de detall no hi
    // siguin, en lloc d'estar buidades per un CASE. Les dues meitats han de
    // complir-se.
    const hidden = data?.find((e) => e.revelat === false)
    expect(hidden).toBeDefined()
    expect(hidden?.titulo).toBeNull()
    expect(hidden?.descripcion).toBeNull()
    expect(hidden?.ubicacion).toBeNull()

    const shown = data?.find((e) => e.revelat === true)
    expect(shown?.descripcion).not.toBeNull()
  })

  it('finds something that already happened, for the recap', async () => {
    const { data, error } = await member
      .from('events_public')
      .select('id, titulo, puntos')
      .eq('published', true)
      .lt('starts_at', new Date().toISOString())
      .order('starts_at', { ascending: false })
      .limit(1)

    expect(error).toBeNull()
    expect(data?.[0]?.titulo).toBeTruthy()
  })
})

describe('answering from the home screen', () => {
  // Un soci i un esdeveniment que cap altre fitxer d'aquesta suite toca, així que
  // aquest pot escriure sense moure el terra de la resta.
  const EVENT = '00000000-0000-4000-8000-0000000000e6'

  it('saves an answer and then changes it, in one row', async () => {
    const hotel = await as('hotel')

    const first = await hotel.rpc('set_attendance', { p_event_id: EVENT, p_estado: 'si' })
    expect(first.error).toBeNull()

    const second = await hotel.rpc('set_attendance', { p_event_id: EVENT, p_estado: 'potser' })
    expect(second.error).toBeNull()

    const { data } = await hotel
      .from('attendances')
      .select('estado')
      .eq('event_id', EVENT)
      .eq('user_id', (await hotel.auth.getUser()).data.user?.id ?? '')

    expect(data).toEqual([{ estado: 'potser' }])
  })

  it('is why the obvious upsert is not used: PostgREST writes every column', async () => {
    // Aquest és l'error amb què la pantalla va sortir durant una tarda. `.upsert()`
    // genera `on conflict do update set user_id = …, event_id = …, estado =
    // …` — tot el cos — i el client només té concedit UPDATE sobre `estado`,
    // perquè moure la teva fila a l'user_id d'una altra persona és exactament
    // el que existeixen per impedir els grants de columna. Els privilegis es
    // comproven abans que les polítiques, així que falla amb 42501 i cap
    // política no arriba a consultar-se.
    //
    // Fixat aquí i no només corregit, perquè `.upsert()` és el que qualsevol
    // agafaria la pròxima vegada, i res més del build s'hi oposaria.
    const hotel = await as('hotel')
    const userId = (await hotel.auth.getUser()).data.user?.id ?? ''

    const { error } = await hotel
      .from('attendances')
      .upsert(
        { user_id: userId, event_id: EVENT, estado: 'si' },
        { onConflict: 'user_id,event_id' },
      )

    expect(error?.code).toBe('42501')
  })

  it('refuses to mark somebody as having attended', async () => {
    const hotel = await as('hotel')
    const { error } = await hotel.rpc('set_attendance', {
      p_event_id: EVENT,
      p_estado: 'asistio',
    })

    expect(error).not.toBeNull()
  })

  it('refuses to answer on somebody else’s behalf', async () => {
    // No hi ha cap paràmetre que digui de qui és la resposta, i això és el punt:
    // la funció llegeix auth.uid() i no hi ha res que manipular.
    const hotel = await as('hotel')
    const { error } = await hotel.from('attendances').insert({
      user_id: '00000000-0000-4000-8000-000000000001',
      event_id: EVENT,
      estado: 'si',
    })

    expect(error).not.toBeNull()
  })
})

describe('the profile screen queries', () => {
  it("gives an admin their own points and not the association's", async () => {
    // points_log té dues polítiques de select: les teves pròpies files, i tot el
    // llibre per a un admin. Confiar en la seguretat a nivell de fila per acotar
    // «els meus punts» funciona perfectament per a un soci normal, però mostra a
    // algú de la junta tots els punts atorgats com si fossin seus — que és
    // exactament el que feia la pantalla de perfil fins que es va afegir el filtre.
    const junta = await as('junta_alfa')
    const me = (await junta.auth.getUser()).data.user?.id ?? ''

    const scoped = await junta.from('points_log').select('user_id, puntos').eq('user_id', me)

    const unscoped = await junta.from('points_log').select('user_id, puntos')

    expect(scoped.error).toBeNull()
    expect(scoped.data?.every((r) => r.user_id === me)).toBe(true)
    // El punt del test: sense el filtre, la mateixa consulta retorna més.
    expect(unscoped.data?.length ?? 0).toBeGreaterThan(scoped.data?.length ?? 0)
  })

  it('gives an ordinary member only their own, filter or not', async () => {
    const alfa = await as('alfa')
    const me = (await alfa.auth.getUser()).data.user?.id ?? ''

    const { data } = await alfa.from('points_log').select('user_id')

    expect(data?.every((r) => r.user_id === me)).toBe(true)
  })

  it('scopes «les meves al calendari» by hand, because attendances cannot', async () => {
    // La mateixa forma que el cas de points_log de dalt, i pitjor, perquè aquí
    // l'ampliació no és només per a admins: `att_select_public_si` deixa que
    // CADA soci actiu llegeixi els «sí» de tothom, a propòsit, ja que la llista
    // de qui hi va és pública. Així que la seguretat a nivell de fila no pot
    // acotar «els meus» de cap manera, i la fila del calendari donava a qui la
    // premia tots els esdeveniments als quals algú aniria.
    const alfa = await as('alfa')
    const me = (await alfa.auth.getUser()).data.user?.id ?? ''

    const scoped = await alfa
      .from('attendances')
      .select('event_id, user_id')
      .eq('user_id', me)
      .in('estado', ['si', 'asistio'])

    const unscoped = await alfa
      .from('attendances')
      .select('event_id, user_id')
      .in('estado', ['si', 'asistio'])

    expect(scoped.error).toBeNull()
    expect(scoped.data?.every((r) => r.user_id === me)).toBe(true)
    // El punt del test. Si això deixa de ser cert, o ha canviat la política o han
    // canviat les dades de prova, i el filtre de dalt va deixar d'importar.
    expect(unscoped.data?.some((r) => r.user_id !== me)).toBe(true)
  })
})

describe('the ranking screen queries', () => {
  it('returns the periods the chips are drawn from', async () => {
    const { data, error } = await member
      .from('ranking_periods')
      .select('codi, etiqueta, starts_at, ends_at, ordre')
      .order('ordre')

    expect(error).toBeNull()
    expect(data?.map((p) => p.codi)).toContain('curs')
    // La pantalla tracta la primera fila com a predeterminada, així que l'ordre
    // importa tant com el contingut.
    expect(data?.[0]?.codi).toBe('curs')
  })

  it('returns the ranking with the column names the screen reads', async () => {
    const { data, error } = await member.rpc('ranking_period', {})

    expect(error).toBeNull()
    const row = data?.[0]
    expect(row).toMatchObject({
      user_id: expect.any(String) as unknown,
      nombre: expect.any(String) as unknown,
      punts: expect.any(Number) as unknown,
      posicio: expect.any(Number) as unknown,
    })
  })

  it('windows the ranking when given bounds, without dropping anybody', async () => {
    const all = await member.rpc('ranking_period', {})
    const lastWeek = await member.rpc('ranking_period', {
      p_from: new Date(Date.now() - 7 * 86_400_000).toISOString(),
    })

    expect(lastWeek.error).toBeNull()
    // Les mateixes persones, totals diferents. Qualsevol que faltés aquí seria un
    // soci que no va puntuar aquesta setmana, que és precisament per a qui és la
    // finestra.
    expect(lastWeek.data?.length).toBe(all.data?.length)
    expect(lastWeek.data?.reduce((n, r) => n + r.punts, 0)).toBeLessThan(
      all.data?.reduce((n, r) => n + r.punts, 0) ?? 0,
    )
  })

  it('returns schools with the member and event counts the row shows', async () => {
    const { data, error } = await member.rpc('ranking_escoles_period', {})

    expect(error).toBeNull()
    expect(data?.length).toBeGreaterThan(0)
    const row = data?.[0]
    expect(row).toMatchObject({
      escola: expect.any(String) as unknown,
      membres: expect.any(Number) as unknown,
      esdeveniments: expect.any(Number) as unknown,
      punts_totals: expect.any(Number) as unknown,
      posicio: expect.any(Number) as unknown,
    })
  })

  it('refuses the ranking to somebody who is not a member yet', async () => {
    // Un perfil pendent té una sessió vàlida, així que és un camí viu, no una
    // hipòtesi: les pantalles han de fer front a un tauler buit en lloc d'un
    // error, i el tauler ha d'estar buit i no ple.
    const pending = await as('pendent_alfa')
    const { data, error } = await pending.rpc('ranking_period', {})

    expect(error).toBeNull()
    expect(data).toEqual([])
  })
})

/**
 * El comptador d'hores, a través de Kong.
 *
 * pgTAP ja demostra l'aritmètica i les portes des de dins de la base de dades.
 * El que no pot veure és això: que `my_hores()` torna com un sol objecte i no
 * com un conjunt de files, que les seves claus s'escriuen com les llegeix la
 * targeta, i que les dues columnes noves de `events` hereten el filtre de files
 * que ja hi havia, en lloc d'obrir una porta pròpia.
 *
 * Res d'aquí afirma un total exacte. La suite escriu a la mateixa base de dades
 * i no fa rollback de res, així que un número que és correcte en un reset net és
 * el tipus d'asserció que falla tres execucions més tard per un motiu que ningú
 * no pot trobar.
 */
interface HoresRow {
  readonly event_id: string
  /** Null quan només una de les dues marques hi és i ningú ho sap encara. */
  readonly minuts: number | null
  readonly verificat: boolean
}

interface Hores {
  readonly minuts: number
  readonly minuts_provisionals: number
  readonly quantes: number
  readonly files: readonly HoresRow[]
}

describe('the hours counter', () => {
  it('gives a member their own hours, shaped the way the card reads them', async () => {
    const { data, error } = await member.rpc('my_hores')
    expect(error).toBeNull()

    const hores = data as unknown as Hores
    // Les dades de prova posen dues activitats passades dins de la finestra del
    // curs, així que un zero aquí vol dir que la finestra s'ha resolt malament,
    // no que ningú hagi anat a res.
    expect(hores.minuts).toBeGreaterThan(0)
    expect(hores.quantes).toBeGreaterThan(0)
    expect(hores.files.length).toBe(hores.quantes)
    expect(hores.minuts_provisionals).toBeLessThanOrEqual(hores.minuts)
    expect(hores.files.every((f) => typeof f.event_id === 'string')).toBe(true)
    expect(hores.files.every((f) => typeof f.verificat === 'boolean')).toBe(true)
  })

  it('counts only what the member actually turned up to', async () => {
    const { data } = await member.rpc('my_hores')
    const hores = data as unknown as Hores
    const me = (await member.auth.getUser()).data.user?.id ?? ''

    const attended = await member
      .from('attendances')
      .select('event_id')
      .eq('user_id', me)
      .eq('estado', 'asistio')

    const went = new Set((attended.data ?? []).map((r) => r.event_id))
    expect(hores.files.every((f) => went.has(f.event_id))).toBe(true)
  })

  it('refuses them to somebody who is not a member yet', async () => {
    // A diferència del rànquing, aquest llença error en lloc de no retornar res:
    // una targeta d'hores buida es llegiria com «no has fet res», que és una
    // mentida diferent i pitjor per dir a algú que encara espera que el deixin
    // entrar.
    const pending = await as('pendent_alfa')
    const { error } = await pending.rpc('my_hores')

    expect(error?.code).toBe('42501')
  })

  it('gives the whole association only to the junta', async () => {
    const mine = await member.rpc('admin_hores_socis')
    expect(mine.error).toBeNull()
    expect(mine.data).toEqual([])

    const junta = await as('junta_alfa')
    const theirs = await junta.rpc('admin_hores_socis')
    expect(theirs.error).toBeNull()
    expect((theirs.data ?? []).length).toBeGreaterThan(0)
  })

  it('publishes the two new columns without widening which rows come back', async () => {
    // Són a `events`, sobre el qual cada soci té un SELECT de taula completa, així
    // que són públiques per disseny. El que val la pena demostrar és que no han
    // arribat amb una fila: un esdeveniment no publicat i una reunió de l'àmbit
    // de la junta han de continuar mancant.
    const { data, error } = await member
      .from('events_public')
      .select('id, minuts_memoria, a_la_uni')

    expect(error).toBeNull()
    const ids = new Set((data ?? []).map((r) => r.id))
    expect(ids.has('00000000-0000-4000-8000-0000000000e3')).toBe(false)
    expect(ids.has('00000000-0000-4000-8000-0000000000e9')).toBe(false)
    expect((data ?? []).every((r) => typeof r.minuts_memoria === 'number')).toBe(true)
  })

  it('denies a member the UPDATE outright, rather than filtering it away', async () => {
    // El grant es va posar a la migració 19, així que és 42501 i no un 200 amb un
    // array buit. Afirmar el codi és la diferència entre un test que demostra
    // alguna cosa i un que seguiria passant sense cap protecció en absolut.
    const { error } = await member
      .from('events')
      .update({ minuts_memoria: 999 })
      .eq('id', '00000000-0000-4000-8000-0000000000e1')

    expect(error?.code).toBe('42501')
  })
})
