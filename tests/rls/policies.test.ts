import { beforeAll, describe, expect, it } from 'vitest'

import { anonClient, as, F, rpc, serviceClient } from './helpers'

/**
 * Una nota sobre què afirmen aquests tests, perquè és fàcil escriure una versió
 * d'aquest fitxer que passi per sempre, independentment de les polítiques.
 *
 * Un UPDATE filtrat per RLS retorna HTTP 200 amb un array buit. Un privilegi
 * revocat retorna 42501. `expect(data).toHaveLength(0)` passa en tots dos casos,
 * i seguirà passant el dia que algú esborri la protecció.
 *
 * Així doncs: quan la resposta és «mai», l'esquema ho fa complir amb un grant i
 * el test afirma el codi d'error. Quan depèn de la fila, és una política i el
 * test comprova una fila permesa i una de denegada alhora, perquè una política
 * massa àmplia falli.
 */

describe('points_log is unreachable from a client', () => {
  it('a member gets a hard denial, not a silent no-op, on insert', async () => {
    const member = await as('alfa')
    const { error } = await member
      .from('points_log')
      .insert({ user_id: F.alfa, motivo: 'manual', puntos: 9999 })

    expect(error?.code).toBe('42501')
  })

  it('and on update, even of their own row', async () => {
    const member = await as('alfa')
    const { error } = await member.from('points_log').update({ puntos: 9999 }).eq('user_id', F.alfa)

    expect(error?.code).toBe('42501')
  })

  it('an admin cannot delete from the ledger either — corrections are new rows', async () => {
    const admin = await as('junta_alfa')
    const { error } = await admin.from('points_log').delete().eq('user_id', F.alfa)

    expect(error?.code).toBe('42501')
  })

  it('a member reads their own rows and nobody else’s', async () => {
    const member = await as('alfa')
    const { data, error } = await member.from('points_log').select('user_id')

    expect(error).toBeNull()
    expect(data?.every((r) => r.user_id === F.alfa)).toBe(true)
  })
})

describe('un ajust a mà, pel camí que fa servir la pantalla', () => {
  /**
   * Les regles de la migració 72 vistes des de fora, que és l'única vista que
   * compta: `award_points` té el grant per a `authenticated` sencer, o sigui
   * que qualsevol de la junta la pot cridar des de la consola del navegador
   * amb els paràmetres que vulgui. El que la pgTAP prova des de dins, això ho
   * prova a través de Kong i PostgREST amb un token de debò.
   *
   * Cada cas que escriu deixa una fila —`points_log` és append-only i aquesta
   * suite no desfà res—, així que cap asserció compta files: es llegeix la
   * fila per l'id que torna la RPC, i la nota porta la marca de temps de la
   * passada perquè dues execucions no es trepitgin.
   */
  const marca = () => `prova rls ${String(Date.now())}`

  it('la junta ajusta amb nota, i la nota arriba a la fila', async () => {
    const admin = await as('junta_alfa')
    const nota = marca()
    const { data: id, error } = await rpc<string>(admin, 'award_points', {
      p_user_id: F.alfa,
      p_event_id: null,
      p_motivo: 'manual',
      p_puntos: 7,
      p_nota: `  ${nota}  `,
    })

    expect(error).toBeNull()
    expect(id).toBeTruthy()

    const { data } = await admin
      .from('points_log')
      .select('motivo, puntos, nota, event_id')
      .eq('id', id ?? '')
      .single()

    expect(data?.motivo).toBe('manual')
    expect(data?.puntos).toBe(7)
    // Retallada, i sense esdeveniment: `event_id` és nullable a posta.
    expect(data?.nota).toBe(nota)
    expect(data?.event_id).toBeNull()
  })

  it('i sense nota no passa, que és la garantia sencera', async () => {
    const admin = await as('junta_alfa')
    const { error } = await rpc(admin, 'award_points', {
      p_user_id: F.alfa,
      p_event_id: null,
      p_motivo: 'manual',
      p_puntos: 7,
      p_nota: null,
    })

    expect(error?.code).toBe('22023')
  })

  it('ni amb una nota de tres espais', async () => {
    const admin = await as('junta_alfa')
    const { error } = await rpc(admin, 'award_points', {
      p_user_id: F.alfa,
      p_event_id: null,
      p_motivo: 'manual',
      p_puntos: 7,
      p_nota: '   ',
    })

    expect(error?.code).toBe('22023')
  })

  it('un admin resta per manual, i no per un motiu de la porta', async () => {
    const admin = await as('junta_alfa')

    const resta = await rpc<string>(admin, 'award_points', {
      p_user_id: F.alfa,
      p_event_id: null,
      p_motivo: 'manual',
      p_puntos: -7,
      p_nota: marca(),
    })
    expect(resta.error).toBeNull()

    // La meitat que hauria de fallar si la verja s'obrís del tot.
    const porta = await rpc(admin, 'award_points', {
      p_user_id: F.alfa,
      p_event_id: null,
      p_motivo: 'montaje',
      p_puntos: -7,
      p_nota: marca(),
    })
    expect(porta.error?.code).toBe('42501')
  })

  it('i qui no és de la junta no ajusta res, encara que porti la nota escrita', async () => {
    const member = await as('alfa')
    const { error } = await rpc(member, 'award_points', {
      p_user_id: F.bravo,
      p_event_id: null,
      p_motivo: 'manual',
      p_puntos: 7,
      p_nota: marca(),
    })

    expect(error?.code).toBe('42501')
  })

  it('el llibre major d’un altre el llegeix la junta i ningú més', async () => {
    // És la consulta de `/junta/socis/:id`, i el filtre explícit no és
    // decoració: sense ell, `plog_select_admin` tornaria el llibre major de
    // l'associació sencera com si fos d'aquesta persona.
    const admin = await as('junta_alfa')
    const seus = await admin.from('points_log').select('user_id').eq('user_id', F.alfa)
    expect(seus.error).toBeNull()
    expect(seus.data?.length).toBeGreaterThan(0)
    expect(seus.data?.every((r) => r.user_id === F.alfa)).toBe(true)

    // I el control negatiu, al costat: un soci demanant el mateix no en treu
    // cap fila. Sense les dues meitats juntes, una política massa ampla
    // passaria igual.
    const member = await as('bravo')
    const alienes = await member.from('points_log').select('user_id').eq('user_id', F.alfa)
    expect(alienes.data).toEqual([])
  })
})

describe('l’escala de punts i el motiu de cotxe que en va sortir', () => {
  /**
   * La issue #2 —un sol motiu per haver portat gent— vista des de fora de la
   * base de dades, que és l’únic lloc des d’on es pot explotar el que tancava.
   *
   * `point_values` té grant de taula sencer per a `authenticated` i
   * `award_points` té grant d’execució per a `authenticated` sencer: qui vulgui
   * saltar-se la pantalla només ha d’obrir la consola del navegador. Per això
   * la garantia de la migració 76 —que `conduir` ja no es pot crear— només val
   * del tot si es comprova per aquí, amb un token de debò i passant per Kong i
   * PostgREST. La pgTAP ho prova des de dins; això és l’altra meitat.
   *
   * Cap cas d’aquest bloc deixa l’escala canviada: els que escriuen hi tornen a
   * posar el valor que ja hi havia. La suite no desfà res i la base és
   * compartida.
   */

  it('la porta es baixa tres motius, i cap d’ells és conduir', async () => {
    // La consulta literal de `fetchPointValues`, no una d’equivalent.
    const member = await as('alfa')
    const { data, error } = await member
      .from('point_values')
      .select('mena, clau, punts, ordre')
      .order('ordre')

    expect(error).toBeNull()

    const motius = (data ?? []).filter((r) => r.mena === 'motiu')
    expect(motius.map((r) => r.clau)).toEqual(['montaje', 'trajo_gente', 'propuso'])
    expect(motius.some((r) => r.clau === 'conduir')).toBe(false)

    // I el que val portar gent és un número de la taula, no de cap pantalla.
    const portar = motius.find((r) => r.clau === 'trajo_gente')
    expect(typeof portar?.punts).toBe('number')
    expect(portar?.punts).toBeGreaterThan(0)
  })

  it('i anon no en veu res, que l’escala és de dins', async () => {
    const { data, error } = await anonClient().from('point_values').select('clau')

    // Filtrada o refusada, però mai amb files: les dues respostes són bones.
    expect(data ?? []).toEqual([])
    if (error !== null) expect(error.code).toBe('42501')
  })

  it('un soci no pot inventar-se una fila de l’escala', async () => {
    // `WITH CHECK` refusat és 42501, no zero files: si això passés, qualsevol
    // soci podria dibuixar un botó nou a la porta.
    const member = await as('alfa')
    const { error } = await member
      .from('point_values')
      .insert({ mena: 'motiu', clau: 'prova_rls', punts: 500, ordre: 9 })

    expect(error?.code).toBe('42501')
  })

  it('ni canviar el preu d’una que hi és, i la fila ho demostra', async () => {
    // Aquí el refusàs és silenciós —`USING` filtra i PostgREST contesta 200 amb
    // zero files—, o sigui que comptar files no provaria res. Es llegeix el
    // número abans i després.
    const admin = await as('junta_alfa')
    const abans = await admin
      .from('point_values')
      .select('punts')
      .eq('mena', 'motiu')
      .eq('clau', 'trajo_gente')
      .single()
    expect(abans.error).toBeNull()

    const member = await as('alfa')
    const { data } = await member
      .from('point_values')
      .update({ punts: 1 })
      .eq('mena', 'motiu')
      .eq('clau', 'trajo_gente')
      .select()
    expect(data ?? []).toEqual([])

    const despres = await admin
      .from('point_values')
      .select('punts')
      .eq('mena', 'motiu')
      .eq('clau', 'trajo_gente')
      .single()
    expect(despres.data?.punts).toBe(abans.data?.punts)
  })

  it('la junta no pot tornar a dibuixar el botó de conduir des de /junta/barem', async () => {
    const admin = await as('junta_alfa')
    const { error } = await rpc(admin, 'admin_set_point_value', {
      p_mena: 'motiu',
      p_clau: 'conduir',
      p_punts: 25,
    })

    // P0002: la RPC es nega a inserir una fila que no hi era. Afegir un motiu
    // és una fila, un CHECK i un allowlist, i una pantalla només pot fer la
    // primera — ho diu la migració 25.
    expect(error?.code).toBe('P0002')
  })

  it('però sí reajustar el que val portar gent, que és el control positiu', async () => {
    // Es torna a escriure el valor que ja hi ha: sense això, el refusàs d’abans
    // passaria igual el dia que la RPC petés sempre, i amb un valor nou aquesta
    // suite deixaria l’escala moguda per a qui la corri després.
    const admin = await as('junta_alfa')
    const abans = await admin
      .from('point_values')
      .select('punts')
      .eq('mena', 'motiu')
      .eq('clau', 'trajo_gente')
      .single()
    const punts = abans.data?.punts ?? 20

    const { error } = await rpc(admin, 'admin_set_point_value', {
      p_mena: 'motiu',
      p_clau: 'trajo_gente',
      p_punts: punts,
    })
    expect(error).toBeNull()

    const despres = await admin
      .from('point_values')
      .select('punts')
      .eq('mena', 'motiu')
      .eq('clau', 'trajo_gente')
      .single()
    expect(despres.data?.punts).toBe(punts)
  })

  it('i un soci no toca l’escala ni per la RPC', async () => {
    const member = await as('alfa')
    const { error } = await rpc(member, 'admin_set_point_value', {
      p_mena: 'motiu',
      p_clau: 'trajo_gente',
      p_punts: 1,
    })

    expect(error?.code).toBe('42501')
  })

  it('conduir ja no es pot donar ni obrint la consola del navegador', async () => {
    // La garantia de la migració 76. 22023 és «motiu invàlid»; 42501 seria «no
    // ets de la junta», i aquesta crida la fa algú que sí que ho és.
    const admin = await as('junta_alfa')
    const { error } = await rpc(admin, 'award_points', {
      p_user_id: F.bravo,
      p_event_id: F.e1,
      p_motivo: 'conduir',
      p_puntos: 25,
    })

    expect(error?.code).toBe('22023')
  })

  it('i portar gent sí, amb el número de l’escala i no cap de la pantalla', async () => {
    // El control positiu del refusàs d’abans, i alhora el camí sencer del botó
    // que queda: la fila que entra es llegeix per l’id que torna la RPC, perquè
    // `points_log` és append-only i aquesta suite no desfà res.
    const admin = await as('junta_alfa')
    const escala = await admin
      .from('point_values')
      .select('punts')
      .eq('mena', 'motiu')
      .eq('clau', 'trajo_gente')
      .single()
    const punts = escala.data?.punts ?? 20

    const { data: id, error } = await rpc<string>(admin, 'award_points', {
      p_user_id: F.bravo,
      p_event_id: F.e1,
      p_motivo: 'trajo_gente',
      p_puntos: punts,
    })
    expect(error).toBeNull()
    expect(id).toBeTruthy()

    const { data } = await admin
      .from('points_log')
      .select('motivo, puntos, user_id')
      .eq('id', id ?? '')
      .single()

    expect(data?.motivo).toBe('trajo_gente')
    expect(data?.puntos).toBe(punts)
    expect(data?.user_id).toBe(F.bravo)
  })

  it('i el soci veu la fila de desembre amb el motiu vell al seu llibre major', async () => {
    // El CHECK de `points_log` no s’ha retallat, i per això una fila de
    // `conduir` d’abans de la 71 continua sent llegible pel seu amo. La posa el
    // `service_role`, que és l’únic camí que queda per escriure-la ara que ni
    // la RPC ni cap grant ho permeten — i és exactament el que la fa un bon
    // substitut de la fila de desembre.
    const service = serviceClient()
    const { data: posada, error: posar } = await service
      .from('points_log')
      .insert({
        user_id: F.bravo,
        event_id: F.e1,
        motivo: 'conduir',
        puntos: 25,
        granted_by: F.juntaAlfa,
      })
      .select('id')
      .single()
    expect(posar).toBeNull()

    const soci = await as('bravo')
    const { data } = await soci
      .from('points_log')
      .select('motivo, puntos')
      .eq('id', posada?.id ?? '')
      .single()

    expect(data?.motivo).toBe('conduir')
    expect(data?.puntos).toBe(25)
  })
})

describe('identity cannot be self-assigned', () => {
  it('a member cannot promote themselves', async () => {
    const member = await as('alfa')
    const { error } = await member.from('profiles').update({ role: 'owner' }).eq('id', F.alfa)

    expect(error?.code).toBe('42501')
  })

  it('nor smuggle a role change alongside a legitimate edit', async () => {
    const member = await as('alfa')
    const { error } = await member
      .from('profiles')
      .update({ nombre: 'Alfa', role: 'admin' })
      .eq('id', F.alfa)

    expect(error?.code).toBe('42501')

    const { data } = await serviceClient().from('profiles').select('role').eq('id', F.alfa).single()
    expect(data?.role).toBe('member')
  })

  it('and can still edit the fields that are theirs', async () => {
    const member = await as('alfa')
    const { data, error } = await member
      .from('profiles')
      .update({ hide_from_ranking: false })
      .eq('id', F.alfa)
      .select('id, hide_from_ranking')

    expect(error).toBeNull()
    expect(data).toHaveLength(1)
  })

  it('select(*) on profiles works and carries nothing sensitive', async () => {
    // Per això la credencial i el número de telèfon són a les seves pròpies taules.
    // Revocar-los a nivell de columna els protegia igual, però feia fallar `*`,
    // i una garantia que es manifesta com un error de permisos en una consulta
    // normal és una garantia que algú acaba traient.
    const member = await as('alfa')
    const { data, error } = await member
      .from('profiles')
      .select('*')
      .limit(1)
      .returns<Record<string, unknown>[]>()

    expect(error).toBeNull()
    const columns = Object.keys(data?.[0] ?? {})
    expect(columns).not.toContain('qr_token')
    expect(columns).not.toContain('telefon')
    expect(columns).toContain('nombre')
  })
})

/**
 * L'Instagram: públic a posta, i només un nom d'usuari.
 *
 * El pgTAP 450 prova el mateix des de dins de la base de dades. Aquí importa
 * perquè aquesta és la capa que veu què torna PostgREST de debò: que el
 * `grant update (instagram)` arriba fins al client, que el `CHECK` surt com un
 * 23514 i no com un 200 amb zero files, i que la columna nova viatja dins del
 * `select` que fa l'app.
 *
 * EL NOM ÉS DIFERENT A CADA EXECUCIÓ. Aquesta suite escriu sobre la base de
 * dades i no desfà res: amb una constant, la segona passada comprovaria el que
 * hi havia deixat la primera i passaria encara que l'escriptura hagués deixat
 * de funcionar.
 */
describe('the Instagram handle is public on purpose, and is only a handle', () => {
  const handle = `alfa_${String(Date.now())}`.slice(0, 30)
  let nombre = ''

  beforeAll(async () => {
    const { data } = await serviceClient()
      .from('profiles')
      .select('nombre')
      .eq('id', F.alfa)
      .single()
    nombre = data?.nombre ?? ''
  })

  it('a member writes it in the same update as their name, the way the screen does', async () => {
    const member = await as('alfa')
    const { data, error } = await member
      .from('profiles')
      .update({ nombre, instagram: handle })
      .eq('id', F.alfa)
      .select('id, instagram')

    expect(error).toBeNull()
    expect(data).toEqual([{ id: F.alfa, instagram: handle }])
  })

  it('and another active member reads it, which is the whole point of the column', async () => {
    const other = await as('bravo')
    const { data, error } = await other
      .from('profiles')
      .select('instagram')
      .eq('id', F.alfa)
      .single()

    expect(error).toBeNull()
    expect(data?.instagram).toBe(handle)
  })

  it('a URL is refused by the database, not by the form', async () => {
    // Aquesta és la que motiva el CHECK: si hi cabés, l'app dibuixaria un
    // enllaç tocable cap allà a la pantalla de tots els altres socis.
    const member = await as('alfa')
    const { error } = await member
      .from('profiles')
      .update({ instagram: 'https://instagram.com/algu' })
      .eq('id', F.alfa)

    expect(error?.code).toBe('23514')
  })

  it.each([
    ['@algu', 'the at sign the app strips before sending'],
    ['javascript:alert(1)', 'a scheme that is not a name'],
    ['dos noms', 'a space'],
    ['a'.repeat(31), 'thirty-one characters'],
    ['', 'the empty string, because removing it means null'],
  ])('refuses %s — %s', async (value) => {
    const member = await as('alfa')
    const { error } = await member.from('profiles').update({ instagram: value }).eq('id', F.alfa)

    expect(error?.code).toBe('23514')
  })

  it('removing it writes null, and null is accepted', async () => {
    const member = await as('alfa')
    const { data, error } = await member
      .from('profiles')
      .update({ instagram: null })
      .eq('id', F.alfa)
      .select('id, instagram')

    expect(error).toBeNull()
    expect(data).toEqual([{ id: F.alfa, instagram: null }])

    // I es torna a deixar posat, perquè la resta del fitxer no depengui de
    // l'ordre en què vitest hagi decidit executar aquests casos.
    await member.from('profiles').update({ instagram: handle }).eq('id', F.alfa)
  })

  it('cannot be smuggled alongside a role change — that is a grant, not a policy', async () => {
    const member = await as('alfa')
    const { error } = await member
      .from('profiles')
      .update({ instagram: handle, role: 'owner' })
      .eq('id', F.alfa)

    expect(error?.code).toBe('42501')
  })

  it('and a member cannot write somebody else’s', async () => {
    // EL VALOR D'ABANS, CAPTURAT. Deia `not.toBe('segrestat')`, i això passava
    // de dues maneres sense provar res: si la lectura de servei fallava,
    // `theirs` quedava a `undefined` i `undefined` tampoc no és 'segrestat';
    // i encara que anés bé, descartar UN valor concret no és comprovar que la
    // fila no s'ha mogut —hi cabria qualsevol altra escriptura—. El pgTAP 450
    // ja ho fa així amb una taula temporal; aquí faltava.
    const { data: abans, error: errAbans } = await serviceClient()
      .from('profiles')
      .select('instagram')
      .eq('id', F.bravo)
      .single()
    expect(errAbans).toBeNull()

    const member = await as('alfa')
    const { data, error } = await member
      .from('profiles')
      .update({ instagram: 'segrestat' })
      .eq('id', F.bravo)
      .select('id')

    // Filtrat per la política, o sigui zero files i un 200 — no un error. Per
    // això l'assercio és sobre la fila de debò i no sobre `data`.
    expect(error).toBeNull()
    expect(data).toEqual([])

    const { data: theirs, error: errTheirs } = await serviceClient()
      .from('profiles')
      .select('instagram')
      .eq('id', F.bravo)
      .single()
    expect(errTheirs).toBeNull()
    expect(theirs?.instagram).toBe(abans?.instagram ?? null)
  })
})

describe('the two things that are not the association’s business', () => {
  it('a QR token is readable by its owner and nobody else', async () => {
    const member = await as('alfa')

    const { data: mine, error } = await member.from('profile_secret').select('id, qr_token')
    expect(error).toBeNull()
    expect(mine).toHaveLength(1)
    expect(mine?.[0]?.id).toBe(F.alfa)

    const { data: theirs } = await member.from('profile_secret').select('*').eq('id', F.bravo)
    expect(theirs).toEqual([])

    const { data: viaRpc } = await rpc<string>(member, 'my_qr')
    expect(viaRpc).toBe(mine?.[0]?.qr_token)
  })

  it('and not even by an admin', async () => {
    // No hi ha cap política d'admin sobre profile_secret, a propòsit. La junta
    // mai no necessita un token — check_in() el resol dins d'una funció definer —
    // i un sol compte d'admin compromès no ha de donar 300 credencials
    // falsificables.
    const admin = await as('junta_alfa')
    const { data } = await admin.from('profile_secret').select('id')

    expect(data?.map((r) => String(r.id))).toEqual([F.juntaAlfa])
  })

  it('a phone number is for its owner and the junta, not the association', async () => {
    const svc = serviceClient()
    await svc.from('profile_contact').upsert({ id: F.bravo, telefon: '+1 555 0142' })

    const member = await as('alfa')
    const { data: seen } = await member.from('profile_contact').select('id').eq('id', F.bravo)
    expect(seen).toEqual([])

    const admin = await as('junta_alfa')
    const { data: junta } = await admin
      .from('profile_contact')
      .select('id, telefon')
      .eq('id', F.bravo)
    expect(junta).toHaveLength(1)
    expect(junta?.[0]?.telefon).toBe('+1 555 0142')

    await svc.from('profile_contact').update({ telefon: null }).eq('id', F.bravo)
  })

  it('and a member can set their own', async () => {
    // Update, no upsert: la fila la crea el trigger de registre, així que sempre hi
    // és, i INSERT no es concedeix a propòsit.
    const member = await as('alfa')
    const { data, error } = await member
      .from('profile_contact')
      .update({ telefon: '+1 555 0101' })
      .eq('id', F.alfa)
      .select('id, telefon')

    expect(error).toBeNull()
    expect(data?.[0]?.telefon).toBe('+1 555 0101')

    // La d'una altra persona queda filtrada per la política, així que no coincideix
    // amb cap fila.
    const { data: theirs } = await member
      .from('profile_contact')
      .update({ telefon: '+1 555 0199' })
      .eq('id', F.bravo)
      .select('id')
    expect(theirs).toEqual([])

    await serviceClient().from('profile_contact').update({ telefon: null }).eq('id', F.alfa)
  })
})

describe('scheduled content is filtered by the server clock', () => {
  it('an event before reveal_at surfaces as a teaser with the details nulled', async () => {
    const member = await as('alfa')
    const { data, error } = await member
      .from('events_public')
      .select('titulo, teaser, revelat, descripcion, ubicacion')
      .eq('id', F.e2)
      .single()

    expect(error).toBeNull()
    expect(data?.teaser).toBeTruthy()
    expect(data?.revelat).toBe(false)
    // El títol també, des de la migració 44. Fins llavors arribava sempre:
    // era una columna de `events`, que té un grant de taula sencera.
    expect(data?.titulo).toBeNull()
    expect(data?.descripcion).toBeNull()
    expect(data?.ubicacion).toBeNull()
  })

  it('and no other door reaches the title either', async () => {
    // Aquesta és la prova que la vista no era la frontera. Abans de la
    // migració 44 el títol es podia demanar directament a `events`, i dos
    // llocs del client ho feien; ara la columna no hi és i la taula que la té
    // està filtrada.
    const member = await as('alfa')

    const direct = await member.from('event_title').select('titulo').eq('event_id', F.e2)
    expect(direct.data).toEqual([])

    // I la junta sí, perquè ha de poder llegir el que està preparant.
    const admin = await as('junta_alfa')
    const theirs = await admin.from('event_title').select('titulo').eq('event_id', F.e2)
    expect(theirs.data).toHaveLength(1)
    expect(theirs.data?.[0]?.titulo).toBeTruthy()
  })

  it('and the embed the profile really uses cannot go round it', async () => {
    // `points_log → events → event_title`, que és la consulta del registre de
    // punts del perfil. Un salt més que abans perquè `points_log` no té clau
    // forana cap al títol; hi arriba per `events`, i la política del final és
    // la que decideix.
    const svc = serviceClient()

    // Una fila de punts sobre cada esdeveniment, o la prova no mira res:
    // sense cap fila que hi apunti, no trobar el títol és no haver preguntat.
    // Les posa la prova i no el seed —quin esdeveniment té punts al seed
    // canvia, i una prova que ho dóna per fet passa en una base bruta i falla
    // en una neta. Idempotents pel `client_request_id`, que té índex únic
    // parcial: la segona passada les refusa i tant li fa.
    for (const [eventId, request] of [
      [F.e2, '00000000-0000-4000-8000-0000000044e2'],
      [F.e1, '00000000-0000-4000-8000-0000000044e1'],
    ] as const) {
      await svc.from('points_log').insert({
        user_id: F.alfa,
        event_id: eventId,
        motivo: 'manual',
        puntos: 1,
        client_request_id: request,
      })
    }

    const { data: secret } = await svc
      .from('event_title')
      .select('titulo')
      .eq('event_id', F.e2)
      .single()
    const hidden = secret?.titulo ?? ''
    expect(hidden).not.toBe('')

    const member = await as('alfa')
    const points = await member
      .from('points_log')
      .select('id, motivo, event_id, events(event_title(titulo))')
      .eq('user_id', F.alfa)

    expect(points.error).toBeNull()
    const onHidden = points.data?.filter((r) => r.event_id === F.e2)
    expect(onHidden?.length).toBeGreaterThan(0)
    expect(JSON.stringify(points.data)).not.toContain(hidden)

    // I el camí funciona: el títol d'un esdeveniment revelat sí que hi arriba.
    // Sense aquesta meitat, l'anterior passaria igual el dia que l'embed es
    // trenqui del tot i no torni mai res.
    const { data: shown } = await svc
      .from('event_title')
      .select('titulo')
      .eq('event_id', F.e1)
      .single()
    const visible = shown?.titulo ?? ''
    expect(visible).not.toBe('')

    const onRevealed = await member
      .from('points_log')
      .select('id, event_id, events(event_title(titulo))')
      .eq('user_id', F.alfa)
      .eq('event_id', F.e1)
    expect(onRevealed.data?.length).toBeGreaterThan(0)
    expect(JSON.stringify(onRevealed.data)).toContain(visible)
  })

  it('and the detail row is genuinely absent, not just hidden by the view', async () => {
    const member = await as('alfa')
    const { data } = await member.from('event_details').select('*').eq('event_id', F.e2)
    expect(data).toEqual([])

    const admin = await as('junta_alfa')
    const { data: adminSees } = await admin.from('event_details').select('*').eq('event_id', F.e2)
    expect(adminSees).toHaveLength(1)
  })

  it('an unpublished event does not exist for a member', async () => {
    const member = await as('alfa')
    const { data } = await member.from('events').select('id').eq('id', F.e3)
    expect(data).toEqual([])
  })
})

describe('attendance visibility survives PostgREST, not just SQL', () => {
  it('an embed does not leak the maybes and the nos', async () => {
    // La forma que pgTAP mai no pot veure. RLS s'aplica taula per taula dins d'un
    // embed, però val la pena demostrar-ho en lloc de suposar-ho.
    const member = await as('alfa')
    const { data, error } = await member
      .from('events')
      .select('id, attendances(user_id, estado)')
      .eq('id', F.e1)
      .single()

    expect(error).toBeNull()
    const rows = (data?.attendances ?? []) as { user_id: string; estado: string }[]
    const others = rows.filter((r) => r.user_id !== F.alfa)

    expect(others.every((r) => r.estado === 'si' || r.estado === 'asistio')).toBe(true)
    expect(others.map((r) => r.user_id)).not.toContain(F.charlie)
    expect(others.map((r) => r.user_id)).not.toContain(F.delta)
  })

  it('an exact count is the filtered count, not the real one', async () => {
    // `select('id')` i no `select('*')`: la migració 34 va treure el SELECT de
    // taula completa d'attendances i el va tornar columna per columna, perquè cap
    // soci pugui llistar la ruta d'emmagatzematge de la cara de qualsevol altre.
    // Un asterisc d'un soci és ara un error de privilegi en lloc d'un recompte
    // filtrat.
    const member = await as('alfa')
    const { count } = await member
      .from('attendances')
      .select('id', { count: 'exact', head: true })
      .eq('event_id', F.e1)

    const { count: actual } = await serviceClient()
      .from('attendances')
      .select('*', { count: 'exact', head: true })
      .eq('event_id', F.e1)

    // No és un número absolut: la suite de fitxades s'executa primer i converteix
    // un parell de files en 'asistio'. El que ha de passar és que el recompte
    // està filtrat, i que no hi ha res fora de la llista pública dins d'ell.
    expect(actual).toBeGreaterThan(count ?? 0)

    const { data: visible } = await member.from('attendances').select('estado').eq('event_id', F.e1)
    expect(visible?.every((r) => r.estado === 'si' || r.estado === 'asistio')).toBe(true)
    expect(visible).toHaveLength(count ?? -1)
  })
})

describe('the ranking publishes aggregates without publishing the ledger', () => {
  it('a member can read it', async () => {
    const member = await as('alfa')
    const { data, error } = await member.from('ranking').select('user_id, punts')

    expect(error).toBeNull()
    expect(data?.length).toBeGreaterThan(0)
  })

  it('and it leaves out anyone who opted out', async () => {
    const member = await as('alfa')
    const { data } = await member.from('ranking').select('user_id')
    const ids = (data ?? []).map((r) => String(r.user_id))
    expect(ids).not.toContain(F.hidden)
  })

  it('while their individual rows stay private', async () => {
    const member = await as('alfa')
    const { data } = await member.from('points_log').select('id').eq('user_id', F.hidden)
    expect(data).toEqual([])
  })
})

describe('anon', () => {
  it('reads nothing', async () => {
    const anon = anonClient()
    // Escrit un per un en lloc de fer un bucle sobre una llista de noms: el client
    // està tipat, així que cada nom aquí es comprova contra l'esquema real, i una
    // taula reanomenada de sota seu fa que aquest test deixi de compilar en lloc
    // de passar en silenci perquè la petició retorna 404.
    const reads = [
      ['profiles', anon.from('profiles').select('*').limit(1)],
      ['events', anon.from('events').select('*').limit(1)],
      ['attendances', anon.from('attendances').select('*').limit(1)],
      ['points_log', anon.from('points_log').select('*').limit(1)],
      ['ranking', anon.from('ranking').select('*').limit(1)],
      ['ranking_periods', anon.from('ranking_periods').select('*').limit(1)],
    ] as const

    for (const [table, read] of reads) {
      const { error } = await read
      expect(error, `anon could read ${table}`).not.toBeNull()
    }
  })

  it('may check an invitation code, and gets the same answer for invalid and spent', async () => {
    const anon = anonClient()
    interface Preview {
      valid: boolean
      expires_at?: string | null
    }
    const valid = await rpc<Preview>(anon, 'invite_preview', { p_codi: 'ALFA-7F3K' })
    const revoked = await rpc<Preview>(anon, 'invite_preview', { p_codi: 'ALFA-REVK' })
    const expired = await rpc<Preview>(anon, 'invite_preview', { p_codi: 'ALFA-OLD1' })
    const missing = await rpc<Preview>(anon, 'invite_preview', { p_codi: 'NO-EXISTEIX' })

    // Un codi vàlid també porta la seva caducitat, perquè la pantalla d'invitació la
    // mostra. Sense fuga: qui crida ja té el codi.
    expect(valid.data).toMatchObject({ valid: true })

    // Les respostes negatives no porten res en absolut, i són byte a byte idèntiques
    // entre si. Aquesta és la propietat que impedeix sondejar un codi per veure si
    // alguna vegada va ser real, o si acaba de caducar.
    expect(revoked.data).toEqual({ valid: false })
    expect(expired.data).toEqual({ valid: false })
    expect(missing.data).toEqual({ valid: false })
  })

  it('cannot redeem one', async () => {
    const { error } = await anonClient().rpc('redeem_invite', { p_codi: 'ALFA-7F3K' })
    expect(error).not.toBeNull()
  })
})

describe('a door photo can only be signed by whose face it is', () => {
  // La paret sobre la qual descansa tot el díptic, i la que pgTAP no pot veure:
  // signar una URL és una crida HTTP a l'API d'emmagatzematge, no un SELECT que
  // algú pugui executar.
  const BUCKET = 'door-photos'
  const mine = `sortida/${F.e1}/${F.alfa}/rls.jpg`
  const theirs = `sortida/${F.e1}/${F.bravo}/rls.jpg`

  beforeAll(async () => {
    const svc = serviceClient()
    const body = new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xd9])], { type: 'image/jpeg' })
    for (const path of [mine, theirs]) {
      await svc.storage.from(BUCKET).upload(path, body, {
        contentType: 'image/jpeg',
        upsert: true,
      })
    }
  })

  it('signs your own', async () => {
    const member = await as('alfa')
    const { data, error } = await member.storage.from(BUCKET).createSignedUrl(mine, 60)
    expect(error).toBeNull()
    expect(data?.signedUrl).toContain(encodeURIComponent(BUCKET))
  })

  it("and refuses somebody else's", async () => {
    const member = await as('alfa')
    const { data, error } = await member.storage.from(BUCKET).createSignedUrl(theirs, 60)
    expect(error).not.toBeNull()
    expect(data).toBeNull()
  })

  it('and hides the exit half from the junta, which the camera screen promises', async () => {
    // «Aquesta foto no la veu ningú més. Ni la junta, ni el grup, ni el
    // rànquing» s'imprimeix a la pantalla que fa la foto. Una promesa feta allà
    // ha de complir-se aquí.
    const junta = await as('junta_alfa')
    for (const path of [mine, theirs]) {
      const { error } = await junta.storage.from(BUCKET).createSignedUrl(path, 60)
      expect(error).not.toBeNull()
    }
  })

  it('while the junta signs the entry half, which is what makes a walk-in checkable', async () => {
    const svc = serviceClient()
    const door = `entrada/${F.e1}/${F.bravo}/rls.jpg`
    const body = new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xd9])], { type: 'image/jpeg' })
    await svc.storage.from(BUCKET).upload(door, body, {
      contentType: 'image/jpeg',
      upsert: true,
    })

    const junta = await as('junta_alfa')
    const { error } = await junta.storage.from(BUCKET).createSignedUrl(door, 60)
    expect(error).toBeNull()

    // I un soci encara no pot mirar la foto de porta d'un altre.
    const member = await as('alfa')
    const denied = await member.storage.from(BUCKET).createSignedUrl(door, 60)
    expect(denied.error).not.toBeNull()
  })

  it('lets you upload your own entry photo now that you are the one taking it', async () => {
    // La migració 36 va moure `entrada/` de la junta al soci: l'escàner ja no
    // dispara sol, així que la carpeta pertany a qui és la seva cara.
    const member = await as('alfa')
    const body = new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xd9])], { type: 'image/jpeg' })

    // Un nom nou a cada passada, com fa l'app: aquesta suite escriu a la
    // mateixa base i no fa rollback, i `upsert` no és sortida perquè seria un
    // UPDATE i el bucket no en té política —a posta, perquè cada foto és un
    // fitxer nou amb la seva hora i no se'n substitueix cap.
    const stamp = `${String(Date.now())}${String(Math.floor(Math.random() * 1000))}`
    const own = await member.storage
      .from(BUCKET)
      .upload(`entrada/${F.e1}/${F.alfa}/${stamp}.jpg`, body, { contentType: 'image/jpeg' })
    expect(own.error).toBeNull()

    const other = await member.storage
      .from(BUCKET)
      .upload(`entrada/${F.e1}/${F.bravo}/${stamp}.jpg`, body, { contentType: 'image/jpeg' })
    expect(other.error).not.toBeNull()
  })

  it('lets you delete your own exit photo and nobody else do it', async () => {
    // L'única cosa que pgTAP no pot tocar: `storage.protect_delete()` refusa
    // qualsevol DELETE directe, així que la política només s'executa darrere de
    // l'API.
    const bravo = await as('bravo')
    const refused = await bravo.storage.from(BUCKET).remove([mine])
    // L'API informa d'un esborrat refusat com un resultat buit en lloc d'un error,
    // així que el que s'ha d'afirmar és que l'objecte encara hi és.
    expect(refused.data?.length ?? 0).toBe(0)

    const member = await as('alfa')
    const { data } = await member.storage.from(BUCKET).remove([mine])
    expect(data?.length).toBe(1)

    const gone = await member.storage.from(BUCKET).createSignedUrl(mine, 60)
    expect(gone.error).not.toBeNull()
  })
})

describe('ratxes i insígnies', () => {
  interface Streak {
    actual: number
    millor: number
    perduda: number
    trencada_el: string | null
    compten: number
    hi_has_anat: number
  }

  it('a member gets their own streak and a pending profile gets a hard denial', async () => {
    const member = await as('alfa')
    const { data, error } = await rpc<Streak>(member, 'my_streak')

    expect(error).toBeNull()
    expect(typeof data?.actual).toBe('number')
    expect(typeof data?.millor).toBe('number')
    // L'invariant que ha de complir qualsevol historial possible: no pots estar en
    // una ratxa més llarga ara mateix que la ratxa més llarga que has tingut mai.
    expect(data!.actual).toBeLessThanOrEqual(data!.millor)
    expect(data!.hi_has_anat).toBeLessThanOrEqual(data!.compten)

    const pendent = await as('pendent_alfa')
    const denied = await rpc<Streak>(pendent, 'my_streak')
    expect(denied.error?.code).toBe('42501')
  })

  it('anon cannot ask for a streak at all', async () => {
    const { error } = await rpc<Streak>(anonClient(), 'my_streak')
    expect(error).not.toBeNull()
  })

  it('hands out what you already earned, and hands it out once', async () => {
    const member = await as('alfa')
    const first = await member.rpc('my_badges')
    expect(first.error).toBeNull()
    expect(first.data?.map((b) => b.codi)).toContain('primera')

    // La idempotència és la raó perquè això es pugui cridar a cada obertura de
    // pantalla. També fa que aquest test es pugui tornar a executar, cosa que
    // importa: aquesta suite escriu a la mateixa base de dades i no fa rollback
    // de res.
    const second = await member.rpc('my_badges')
    expect(second.data?.length).toBe(first.data?.length)
  })

  it('cannot be given to yourself, or marked seen by hand', async () => {
    const member = await as('alfa')

    const insert = await member.from('badges').insert({ user_id: F.alfa, codi: 'vint_i_cinc' })
    expect(insert.error?.code).toBe('42501')

    const update = await member.from('badges').update({ seen_at: null }).eq('user_id', F.alfa)
    expect(update.error?.code).toBe('42501')

    const remove = await member.from('badges').delete().eq('user_id', F.alfa)
    expect(remove.error?.code).toBe('42501')
  })

  it('counts who else has one without opening the table', async () => {
    // El full diu «la tenen 23 de 97». `badges` només és llegible per a un mateix,
    // així que si això comença a retornar res, el recompte desapareix de la
    // pantalla en silenci en lloc de donar error — d'aquí que s'afirmi la forma
    // i no només l'absència d'error.
    interface Holders {
      codi: string
      quants: number
      total: number
      cares: string[] | null
    }
    const member = await as('alfa')
    await member.rpc('my_badges')

    const { data, error } = await rpc<Holders[]>(member, 'badge_holders')
    expect(error).toBeNull()

    const first = data?.find((h) => h.codi === 'primera')
    expect(first?.quants).toBeGreaterThan(0)
    expect(first?.total).toBeGreaterThanOrEqual(first?.quants ?? 0)

    const anon = await rpc<Holders[]>(anonClient(), 'badge_holders')
    expect(anon.error).not.toBeNull()
  })

  it('shows you yours and nobody else’s, and the junta everyone’s', async () => {
    const bravo = await as('bravo')
    await bravo.rpc('my_badges')

    const member = await as('alfa')
    await member.rpc('my_badges')

    const { data, error } = await member.from('badges').select('user_id')
    expect(error).toBeNull()
    expect(data?.length).toBeGreaterThan(0)
    expect(data?.every((r) => r.user_id === F.alfa)).toBe(true)

    const admin = await as('junta_alfa')
    const seen = await admin.from('badges').select('user_id')
    expect(seen.data?.some((r) => r.user_id === F.bravo)).toBe(true)
  })
})

describe('galeria', () => {
  const BUCKET = 'event-photos'
  const jpeg = () => new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xd9])], { type: 'image/jpeg' })

  /** Una activitat on l'alfa hi va ser de debò, segons el seed. */
  let attended = ''

  beforeAll(async () => {
    const { data } = await serviceClient()
      .from('attendances')
      .select('event_id')
      .eq('user_id', F.alfa)
      .eq('estado', 'asistio')
      .limit(1)
    attended = data?.[0]?.event_id ?? ''
    expect(attended).not.toBe('')
  })

  // La que aguanta que la galeria d'una nit sigui d'aquella nit. pgTAP prova la
  // taula; això prova el bucket, que és on arriba el fitxer primer.
  it('lets somebody who was there upload, into their own folder only', async () => {
    const member = await as('alfa')
    const stamp = `${String(Date.now())}${String(Math.floor(Math.random() * 1000))}`

    const own = await member.storage
      .from(BUCKET)
      .upload(`${attended}/${F.alfa}/${stamp}.jpg`, jpeg(), { contentType: 'image/jpeg' })
    expect(own.error).toBeNull()

    const other = await member.storage
      .from(BUCKET)
      .upload(`${attended}/${F.bravo}/${stamp}.jpg`, jpeg(), { contentType: 'image/jpeg' })
    expect(other.error).not.toBeNull()

    // I la seva, la pot esborrar.
    const gone = await member.storage.from(BUCKET).remove([`${attended}/${F.alfa}/${stamp}.jpg`])
    expect(gone.data?.length).toBe(1)
  })

  it('refuses a night somebody was not at', async () => {
    // `e4` és publicada i l'alfa no hi té cap fila: no hi va anar. Aquesta és la
    // que aguanta que la galeria d'una nit sigui d'aquella nit.
    const member = await as('alfa')
    const stamp = `${String(Date.now())}${String(Math.floor(Math.random() * 1000))}`

    const denied = await member.storage
      .from(BUCKET)
      .upload(`${F.e4}/${F.alfa}/${stamp}.jpg`, jpeg(), { contentType: 'image/jpeg' })
    expect(denied.error).not.toBeNull()
  })

  it('cannot be written to by a pending profile at all', async () => {
    const pendent = await as('pendent_alfa')
    const stamp = `${String(Date.now())}${String(Math.floor(Math.random() * 1000))}`

    const denied = await pendent.storage
      .from(BUCKET)
      .upload(`${attended}/${F.pendent}/${stamp}.jpg`, jpeg(), { contentType: 'image/jpeg' })
    expect(denied.error).not.toBeNull()
  })

  // LA PORTA QUE pgTAP NO POT PROVAR. La migració 56 va tapar quatre camins cap
  // a una reunió d'àmbit junta, i aquest és l'únic que no té signatura a
  // nivell de SQL: el fitxer es servia igual que abans encara que la fila de
  // `event_photos` ja no es veiés. Les dues meitats van juntes perquè una tanca
  // massa ampla ha de fer fallar alguna cosa aquí.
  it('does not serve a junta meeting gallery to a member, and still serves it to the junta', async () => {
    const REUNIO_JUNTA = '00000000-0000-4000-8000-0000000000e9'
    const svc = serviceClient()
    const stamp = `${String(Date.now())}${String(Math.floor(Math.random() * 1000))}`
    const path = `${REUNIO_JUNTA}/${F.juntaAlfa}/${stamp}.jpg`

    const put = await svc.storage.from(BUCKET).upload(path, jpeg(), { contentType: 'image/jpeg' })
    expect(put.error).toBeNull()

    // El soci de fora no la pot signar.
    const member = await as('alfa')
    const denied = await member.storage.from(BUCKET).createSignedUrl(path, 60)
    expect(denied.error).not.toBeNull()

    // I la junta sí. Sense això, l'asserció de dalt passaria igual si el bucket
    // hagués deixat de servir res a ningú.
    const junta = await as('junta_alfa')
    const allowed = await junta.storage.from(BUCKET).createSignedUrl(path, 60)
    expect(allowed.error).toBeNull()
    expect(allowed.data?.signedUrl).toBeTruthy()

    // I la galeria d'una festa normal segueix servint-se a qualsevol soci, que
    // és la meitat que es trencaria si la tanca es passés de llarga.
    const festa = `${attended}/${F.alfa}/${stamp}.jpg`
    const posada = await svc.storage
      .from(BUCKET)
      .upload(festa, jpeg(), { contentType: 'image/jpeg' })
    expect(posada.error).toBeNull()
    const normal = await member.storage.from(BUCKET).createSignedUrl(festa, 60)
    expect(normal.error).toBeNull()

    await svc.storage.from(BUCKET).remove([path, festa])
  })

  it('keeps who reported a photo away from whoever posted it', async () => {
    // AQUEST TEST NO PROVAVA RES. Afirmava que tota fila que l'alfa veu és
    // seva, sobre una taula on ningú no havia inserit mai amb èxit: l'únic
    // intent de tota la suite era el de sota, que ha de fallar. `photo_reports`
    // quedava buida a cada passada i `[].every(...)` és cert tant si la
    // política filtra com si no.
    //
    // I l'insert tampoc: `photo_id` era `F.e1`, que és l'id d'un ESDEVENIMENT i
    // no d'una foto, així que l'error que s'afirmava podia ser el de la clau
    // forana i no el de la política. Ara la foto existeix, i el refús és el que
    // es vol.
    const svc = serviceClient()
    const stamp = `${String(Date.now())}${String(Math.floor(Math.random() * 1000))}`

    const foto = await svc
      .from('event_photos')
      .insert({
        event_id: attended,
        user_id: F.alfa,
        path: `${attended}/${F.alfa}/${stamp}.jpg`,
        thumb_path: `${attended}/${F.alfa}/${stamp}-t.jpg`,
      })
      .select('id')
      .single()
    expect(foto.error).toBeNull()
    const photoId = foto.data?.id ?? ''

    // Una denúncia que NO és de l'alfa, i que existeix de debò.
    const seva = await svc
      .from('photo_reports')
      .insert({ photo_id: photoId, user_id: F.bravo, motiu: 'hi_surto' })
      .select('id')
      .single()
    expect(seva.error).toBeNull()

    const member = await as('alfa')

    // A nom d'un altre no, i ara amb una foto que existeix, així que el que
    // refusa és `reports_insert_own` i no la clau forana.
    const insert = await member
      .from('photo_reports')
      .insert({ photo_id: photoId, user_id: F.bravo, motiu: 'hi_surto' })
    expect(insert.error).not.toBeNull()

    // I llegir la d'un altre tampoc. Això és el que abans era buit.
    const { data, error } = await member.from('photo_reports').select('id, user_id')
    expect(error).toBeNull()
    expect(data?.every((r) => r.user_id === F.alfa)).toBe(true)
    expect(data?.some((r) => r.id === seva.data?.id)).toBe(false)

    // El control que fa que l'asserció de dalt valgui: la fila hi és.
    const totes = await svc
      .from('photo_reports')
      .select('id')
      .eq('id', seva.data?.id ?? '')
    expect(totes.data?.length).toBe(1)

    // I la junta sí que la veu, que és l'altra meitat de `reports_select`.
    const junta = await as('junta_alfa')
    const vista = await junta
      .from('photo_reports')
      .select('id')
      .eq('id', seva.data?.id ?? '')
    expect(vista.error).toBeNull()
    expect(vista.data?.length).toBe(1)

    // La foto se'n porta la denúncia per CASCADE.
    await svc.from('event_photos').delete().eq('id', photoId)
  })
})

describe('an avatar is yours to change and everybody else to look at', () => {
  // El bucket de la migració 42. Com el dels díptics, això només es pot provar
  // per l'API: signar una URL és una crida HTTP a storage, i
  // `storage.protect_delete()` refusa qualsevol DELETE directe, o sigui que la
  // política d'esborrat no s'executa mai des de pgTAP.
  //
  // I la diferència amb `door-photos` és el punt de tot el fitxer: un avatar
  // el veu tothom qui ja veu el nom de la persona, i una foto de porta no la
  // veu ni la junta. Les dues meitats van juntes al mateix `describe` perquè
  // una política massa ampla ha de fer fallar alguna cosa.
  const BUCKET = 'avatars'
  const body = new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xd9])], { type: 'image/jpeg' })

  // Un nom fresc a cada passada: la suite escriu a la mateixa base i no fa
  // rollback, i l'app tampoc no reemplaça mai un objecte —cada foto nova és un
  // fitxer nou amb la seva hora.
  const stamp = () => `${String(Date.now())}${String(Math.floor(Math.random() * 1000))}`

  it('lets you write into your own folder and nowhere else', async () => {
    const member = await as('alfa')

    const own = await member.storage
      .from(BUCKET)
      .upload(`${F.alfa}/${stamp()}.jpg`, body, { contentType: 'image/jpeg' })
    expect(own.error).toBeNull()

    const theirs = await member.storage
      .from(BUCKET)
      .upload(`${F.bravo}/${stamp()}.jpg`, body, { contentType: 'image/jpeg' })
    expect(theirs.error).not.toBeNull()

    // I un camí sense carpeta no és de ningú: `private.avatar_owner` torna
    // null i la política refusa, que és el que ha de fer un camí mal format.
    const loose = await member.storage
      .from(BUCKET)
      .upload(`${stamp()}.jpg`, body, { contentType: 'image/jpeg' })
    expect(loose.error).not.toBeNull()
  })

  it('and lets any active member sign it, because that is what a face is for', async () => {
    const owner = await as('bravo')
    const path = `${F.bravo}/${stamp()}.jpg`
    const up = await owner.storage.from(BUCKET).upload(path, body, { contentType: 'image/jpeg' })
    expect(up.error).toBeNull()

    // Qualsevol soci, i la junta. Un avatar que només es veu ell mateix no
    // serveix de res: surt al rànquing i a la llista de qui va a cada festa.
    for (const handle of ['alfa', 'junta_alfa']) {
      const other = await as(handle)
      const { data, error } = await other.storage.from(BUCKET).createSignedUrl(path, 60)
      expect(error).toBeNull()
      expect(data?.signedUrl).toContain(encodeURIComponent(BUCKET))
    }
  })

  it('but not somebody still waiting for approval, who is on no list yet', async () => {
    const owner = await as('charlie')
    const path = `${F.charlie}/${stamp()}.jpg`
    await owner.storage.from(BUCKET).upload(path, body, { contentType: 'image/jpeg' })

    // `is_active_member` i no `is_member_or_pending`: qui espera l'alta no surt
    // a cap llista, i per tant no hi ha res que la cara de ningú il·lustri.
    const pending = await as('pendent_alfa')
    const { data, error } = await pending.storage.from(BUCKET).createSignedUrl(path, 60)
    expect(error).not.toBeNull()
    expect(data).toBeNull()

    // I no en pot pujar cap, tampoc a la seva carpeta.
    const up = await pending.storage
      .from(BUCKET)
      .upload(`${F.pendent}/${stamp()}.jpg`, body, { contentType: 'image/jpeg' })
    expect(up.error).not.toBeNull()
  })

  it('and only you can delete yours', async () => {
    const owner = await as('golf')
    const path = `${F.golf}/${stamp()}.jpg`
    await owner.storage.from(BUCKET).upload(path, body, { contentType: 'image/jpeg' })

    // Un esborrat refusat torna un resultat buit i no un error, com al díptic:
    // la prova és que l'objecte encara hi és.
    const other = await as('alfa')
    const refused = await other.storage.from(BUCKET).remove([path])
    expect(refused.data?.length ?? 0).toBe(0)

    const stillThere = await other.storage.from(BUCKET).createSignedUrl(path, 60)
    expect(stillThere.error).toBeNull()

    const { data } = await owner.storage.from(BUCKET).remove([path])
    expect(data?.length).toBe(1)

    const gone = await owner.storage.from(BUCKET).createSignedUrl(path, 60)
    expect(gone.error).not.toBeNull()
  })
})

describe('who is waiting for a reveal is a number, not a list', () => {
  // Les dues meitats van juntes: el nombre és públic —és el que fa que la
  // pantalla del teaser funcioni— i qui són no ho és. pgTAP ja asserta el
  // grant; això comprova que PostgREST no obri una porta que el SQL tanca,
  // que és exactament el que aquesta capa hi és per veure.
  const EVENT = F.e2

  it('lets you press it and see the count, and nobody see the names', async () => {
    const member = await as('alfa')

    const pressed = await rpc<{ vol: boolean; quants: number }>(member, 'set_event_interest', {
      p_event_id: EVENT,
      p_vol: true,
    })
    expect(pressed.error).toBeNull()
    expect(pressed.data?.vol).toBe(true)
    expect(pressed.data?.quants).toBeGreaterThan(0)

    // Un altre soci veu la xifra i no la llista.
    const other = await as('bravo')
    const size = await rpc<number>(other, 'event_interest_size', { p_event_id: EVENT })
    expect(size.error).toBeNull()
    expect(size.data).toBeGreaterThan(0)

    const names = await other.from('event_interest').select('user_id')
    expect(names.error?.code).toBe('42501')

    // I el seu propi estat és el seu.
    const theirs = await rpc<boolean>(other, 'my_event_interest', { p_event_id: EVENT })
    expect(theirs.data).toBe(false)

    // Es desa el que s'ha tocat: la suite escriu a la mateixa base i no fa
    // rollback, i deixar-ho premut faria que la propera passada comencés amb
    // un estat que no ha triat.
    const undone = await rpc<{ vol: boolean }>(member, 'set_event_interest', {
      p_event_id: EVENT,
      p_vol: false,
    })
    expect(undone.error).toBeNull()
  })

  it('and refuses somebody still waiting for approval', async () => {
    // `is_active_member`, no `is_member_or_pending`: qui espera l'alta no pot
    // apuntar-se a res, i «avisa'm» és el primer graó d'apuntar-se.
    const pending = await as('pendent_alfa')
    const { error } = await rpc(pending, 'set_event_interest', {
      p_event_id: EVENT,
      p_vol: true,
    })
    expect(error?.code).toBe('42501')
  })
})

describe('a junta-scoped meeting does not exist for a member', () => {
  // pgTAP ja ho asserta des de dins de la base; això comprova que PostgREST no
  // obri cap porta que el SQL tanca. És la capa que veu el que el SQL no pot:
  // una vista que hagués oblidat `security_invoker`, o un embed que arribi a la
  // taula per un altre camí.
  // Un identificador que no fa servir ningú més. Aquesta suite escriu a la
  // mateixa base i no desfà res, o sigui que un que ja sigui d'un fixture de
  // pgTAP deixa aquell fitxer sense poder tornar a inserir el seu.
  const MEETING = '00000000-0000-4000-8000-00000000fc01'

  beforeAll(async () => {
    const svc = serviceClient()
    await svc.from('events').upsert(
      {
        id: MEETING,
        tipo: 'reunio',
        abast: 'junta',
        starts_at: new Date(Date.now() + 3 * 86_400_000).toISOString(),
        puntos: 0,
        published: true,
      },
      { onConflict: 'id' },
    )
    await svc
      .from('event_title')
      .upsert(
        { event_id: MEETING, titulo: 'Reunió inventada de junta' },
        { onConflict: 'event_id' },
      )
  })

  it('is invisible through the view, the base table and the roster', async () => {
    const member = await as('alfa')

    const view = await member.from('events_public').select('id, titulo').eq('id', MEETING)
    expect(view.error).toBeNull()
    expect(view.data).toEqual([])

    const base = await member.from('events').select('id').eq('id', MEETING)
    expect(base.error).toBeNull()
    expect(base.data).toEqual([])

    // I el llistat tampoc: seria com sabria qui hi ha a la junta i qui hi va.
    const roster = await rpc<unknown[]>(member, 'meeting_roster', { p_event_id: MEETING })
    expect(roster.data ?? []).toEqual([])

    // Ni el títol, que viu a la seva taula des de la migració 44.
    const title = await member.from('event_title').select('titulo').eq('event_id', MEETING)
    expect(title.data).toEqual([])
  })

  it('and the junta sees all of it', async () => {
    const junta = await as('junta_alfa')

    const view = await junta.from('events_public').select('id, titulo, abast').eq('id', MEETING)
    expect(view.error).toBeNull()
    expect(view.data).toHaveLength(1)
    expect(view.data?.[0]?.abast).toBe('junta')
    expect(view.data?.[0]?.titulo).toBeTruthy()

    const roster = await rpc<unknown[]>(junta, 'meeting_roster', { p_event_id: MEETING })
    expect((roster.data ?? []).length).toBeGreaterThan(0)
  })

  it('and its answers are not readable either', async () => {
    // La pitjor de les portes que quedaven: `att_select_public_si` deixava
    // llegir qui havia dit que si a qualsevol esdeveniment publicat, i amb
    // l'identificador d'una reunio de junta aixo es la llista de qui hi ha a
    // la junta. El SQL no ho veia perque el predicat mira `attendances` i
    // crida un helper definer que no passa per la politica d'`events`.
    const svc = serviceClient()
    // El fixture s'asserta. Sense aixo, si la fila no s'escriu la prova
    // consulta una taula buida i passa per sempre, que es exactament el que
    // aquesta va fer el primer cop.
    const seeded = await svc
      .from('attendances')
      .upsert(
        { user_id: F.juntaAlfa, event_id: MEETING, estado: 'si' },
        { onConflict: 'user_id,event_id' },
      )
      .select('user_id')
    expect(seeded.error).toBeNull()
    expect(seeded.data).toHaveLength(1)

    const member = await as('alfa')
    const seen = await member.from('attendances').select('user_id, estado').eq('event_id', MEETING)
    expect(seen.error).toBeNull()
    expect(seen.data).toEqual([])

    // I tampoc s'hi pot respondre: seria una fila en un esdeveniment que no es
    // seu. `WITH CHECK` aixeca, no filtra.
    const answered = await member
      .from('attendances')
      .insert({ user_id: F.alfa, event_id: MEETING, estado: 'si' })
    expect(answered.error?.code).toBe('42501')
  })

  it('and only the junta can close one', async () => {
    const member = await as('alfa')
    const { error } = await rpc(member, 'admin_close_meeting', {
      p_event_id: MEETING,
      p_user_ids: [F.alfa],
    })
    expect(error?.code).toBe('42501')
  })
})

describe('a push subscription goes in through the RPC and nowhere else', () => {
  // AQUESTA PROVA NO EXISTIA I PER AIXO EL PUSH VA ARRIBAR TRENCAT A
  // PRODUCCIO. El client feia un upsert sobre `push_subscription`, i un
  // `on conflict do update` exigeix SELECT sobre la taula —Postgres l'ha de
  // llegir per resoldre el conflicte—, un SELECT que es nega a posta perque
  // les claus d'una subscripcio son la capacitat d'enviar avisos al mobil de
  // qui la va crear.
  //
  // Les proves de dins de la base miraven els grants i deien que hi havia
  // INSERT i UPDATE, cosa certa i inutil. Aquesta capa es la que ho hauria vist
  // el primer dia, perque es la que fa la peticio de debo.
  const ENDPOINT = 'https://fcm.googleapis.com/fcm/send/AUDIT-rls-' + process.pid

  it('the member can save their own through the RPC', async () => {
    const member = await as('alfa')
    const { error } = await rpc(member, 'save_push_subscription', {
      p_endpoint: ENDPOINT,
      p_p256dh: 'p-rls',
      p_auth: 'a-rls',
    })
    expect(error).toBeNull()

    // I ha quedat atribuida a qui la va desar, no a qui digui el client.
    const svc = serviceClient()
    const { data } = await svc
      .from('push_subscription')
      .select('user_id, p256dh')
      .eq('endpoint', ENDPOINT)
    expect(data).toHaveLength(1)
    expect(data?.[0]?.user_id).toBe(F.alfa)
  })

  it('but not through the table, which is how it used to be attempted', async () => {
    const member = await as('alfa')

    // El cami vell, exactament: un upsert amb `on_conflict`.
    const upsert = await member
      .from('push_subscription')
      .upsert(
        { endpoint: ENDPOINT, user_id: F.alfa, p256dh: 'p-directe', auth: 'a-directe' },
        { onConflict: 'endpoint' },
      )
    expect(upsert.error?.code).toBe('42501')

    // I un insert pelat tampoc.
    const insert = await member
      .from('push_subscription')
      .insert({ endpoint: ENDPOINT + '-2', user_id: F.alfa, p256dh: 'p', auth: 'a' })
    expect(insert.error?.code).toBe('42501')
  })

  it('and cannot read anyone\u2019s keys, including their own', async () => {
    const member = await as('alfa')
    const { error } = await member.from('push_subscription').select('endpoint')
    // 42501 i no una llista buida: el que ho impedeix es el privilegi que no
    // s'ha donat, no cap politica que filtri.
    expect(error?.code).toBe('42501')
  })
})

describe('els avisos de la junta, vistos des de fora', () => {
  // AQUESTA CAPA VEU UNA COSA QUE LA PGTAP NO POT VEURE: que la fitxa d'un
  // altre no arriba pel cable. Dins de la base, `avisos_select_self_or_admin`
  // i un `where user_id = ...` donen el mateix resultat i no es distingeixen;
  // aqui la peticio es fa de debo, amb el token de qui la fa.
  //
  // RERUNNABLE, com tota aquesta suite: no fa rollback, o sigui que cada cas
  // es marca amb el pid i mai no dona per fet que la taula estigui buida.
  const MARCA = `rls-${String(process.pid)}`

  it('un soci no pot escriure a avisos de cap de les tres maneres', async () => {
    const member = await as('alfa')

    const insert = await member
      .from('avisos')
      .insert({ user_id: F.alfa, tipus: 'no_va_venir', gravetat: 1, nota: `${MARCA} insert` })
    // 42501 i no una llista buida: el que ho impedeix es el privilegi que no
    // s'ha donat, no cap politica que filtri. Una prova que esperes
    // `toHaveLength(0)` passaria per sempre.
    expect(insert.error?.code).toBe('42501')

    const update = await member
      .from('avisos')
      .update({ nota: `${MARCA} update` })
      .eq('user_id', F.alfa)
    expect(update.error?.code).toBe('42501')

    const del = await member.from('avisos').delete().eq('user_id', F.alfa)
    expect(del.error?.code).toBe('42501')
  })

  it('ni cridar avisa() o retira_avis()', async () => {
    const member = await as('alfa')

    const { error } = await rpc(member, 'avisa', {
      p_user_id: F.bravo,
      p_tipus: 'no_va_venir',
      p_nota: `${MARCA} jo mateix`,
      p_punts: 0,
      p_event_id: null,
    })
    expect(error?.code).toBe('42501')

    const retirada = await rpc(member, 'retira_avis', {
      p_avis_id: '00000000-0000-4000-8000-0000000fffff',
      p_nota: `${MARCA} jo mateix`,
    })
    expect(retirada.error?.code).toBe('42501')
  })

  it('la junta avisa, i nomes el qui hi surt i la junta el veuen', async () => {
    const junta = await as('junta_alfa')
    const { data: id, error } = await rpc<string>(junta, 'avisa', {
      p_user_id: F.bravo,
      p_tipus: 'mal_gest',
      p_nota: `${MARCA} un motiu escrit`,
      p_punts: 0,
      p_event_id: null,
    })
    expect(error).toBeNull()
    expect(id).toBeTruthy()

    // Des de la 93 neix proposat i el soci no el veu fins que una segona persona
    // de la junta el valida. Aquí es valida; la regla es prova a
    // `avisos_validacio.test.ts`.
    const validat = await rpc(await as('junta_bravo'), 'valida_avis', { p_avis_id: id })
    expect(validat.error).toBeNull()

    // Qui hi surt el veu.
    const seu = await as('bravo')
    const meu = await seu
      .from('avisos')
      .select('id, nota')
      .eq('id', id ?? '')
    expect(meu.error).toBeNull()
    expect(meu.data).toHaveLength(1)

    // Un altre soci no. Zero files i no error: aqui si que es la politica qui
    // filtra, i per aixo l'asercio es una llista buida i no un codi.
    const altre = await as('alfa')
    const seva = await altre
      .from('avisos')
      .select('id')
      .eq('id', id ?? '')
    expect(seva.error).toBeNull()
    expect(seva.data).toHaveLength(0)

    // I la junta el veu.
    const vist = await junta
      .from('avisos')
      .select('id')
      .eq('id', id ?? '')
    expect(vist.data).toHaveLength(1)
  })

  it('el cataleg es llegeix i no s’escriu', async () => {
    const member = await as('alfa')

    const llegit = await member.from('avis_tipus').select('clau, gravetat')
    expect(llegit.error).toBeNull()
    // Mai «exactament quatre»: la junta en pot haver afegit un, i aquesta suite
    // no fa rollback.
    expect((llegit.data ?? []).length).toBeGreaterThanOrEqual(4)

    const escrit = await member.from('avis_tipus').update({ punts_suggerits: 0 }).eq('clau', 'greu')
    expect(escrit.error?.code).toBe('42501')

    const rpcEscrit = await rpc(member, 'admin_set_avis_tipus', {
      p_clau: 'provasoci',
      p_gravetat: 1,
      p_punts_suggerits: -5,
      p_ordre: 99,
      p_etiqueta: null,
      p_actiu: true,
    })
    expect(rpcEscrit.error?.code).toBe('42501')
  })

  it('l’anonim no arriba a res de tot aixo', async () => {
    const anon = anonClient()

    const avisos = await anon.from('avisos').select('id')
    expect(avisos.error).not.toBeNull()

    const tipus = await anon.from('avis_tipus').select('clau')
    expect(tipus.error).not.toBeNull()

    const { error } = await rpc(anon, 'avisa', {
      p_user_id: F.bravo,
      p_tipus: 'mal_gest',
      p_nota: `${MARCA} anonim`,
      p_punts: 0,
      p_event_id: null,
    })
    expect(error).not.toBeNull()
  })
})
