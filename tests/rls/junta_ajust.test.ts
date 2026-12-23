import { beforeAll, describe, expect, it } from 'vitest'

// Els TIPUS s'importen aquí i els VALORS dins del `beforeAll`: el mòdul de
// l'app no es pot carregar fins que les variables `VITE_*` apuntin a aquest
// stack, i una importació de només tipus desapareix en compilar i no carrega
// res.
import type { fetchAjustEvents as FetchAjustEvents } from '../../src/features/junta/memberPointsApi'
import type { notaNeta as NotaNeta } from '../../src/features/junta/notaNeta'

import { type Client, as, rpc, serviceClient, stack } from './helpers'

/**
 * L'ajust de la junta contra la base real: el desplegable no ofereix reunions de junta (migració
 * 48) i `notaNeta` coincideix amb `private.nota_neta`. S'importen les funcions de l'app. Només
 * escriu la reunió pròpia.
 */

/**
 * Es crea aquí: la reunió de la llavor neix al futur i en una base nova no surt al desplegable.
 * L'id porta el rellotge.
 */
const REUNIO_DE_JUNTA = `00000000-0000-4000-8000-${String(Date.now()).slice(-12)}`

const ARA = () => new Date().toISOString()

const SOCI = '00000000-0000-4000-8000-000000000001'

let junta: Client
let fetchAjustEvents: typeof FetchAjustEvents
let notaNeta: typeof NotaNeta

/** Perquè el missatge d'una fallada digui quin caràcter i no una taca. */
const nom = (c: string) => `U+${c.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0')}`

beforeAll(async () => {
  junta = await as('junta_alfa')

  const service = serviceClient()
  const { error } = await service.from('events').insert({
    id: REUNIO_DE_JUNTA,
    tipo: 'reunio',
    abast: 'junta',
    starts_at: new Date(Date.now() - 2 * 24 * 3600 * 1000).toISOString(),
    plazas: null,
    precio_cents: 0,
    puntos: 0,
    published: true,
    created_by: '00000000-0000-4000-8000-0000000000a1',
  })
  if (error) throw error

  const titol = await service
    .from('event_title')
    .insert({ event_id: REUNIO_DE_JUNTA, titulo: 'Junta inventada de fa dos dies' })
  if (titol.error) throw titol.error

  // L'app es configura amb `VITE_*`, que aquí s'han de posar abans d'importar; per això la
  // importació és dinàmica.
  process.env.VITE_SUPABASE_URL = stack.apiUrl
  process.env.VITE_SUPABASE_ANON_KEY = stack.anonKey
  process.env.VITE_APP_NAME ??= 'Associació de Proves'
  process.env.VITE_APP_SHORT_NAME ??= 'proves.'

  const { supabase } = await import('../../src/lib/supabase')
  const entrada = await supabase.auth.signInWithPassword({
    email: 'junta_alfa@example.test',
    password: 'test-password-0000',
  })
  if (entrada.error) throw entrada.error
  ;({ fetchAjustEvents } = await import('../../src/features/junta/memberPointsApi'))
  ;({ notaNeta } = await import('../../src/features/junta/notaNeta'))
})

describe('la llista «De quina nit» de l’ajust a mà', () => {
  it('sense el filtre, la vista sí que li serviria la reunió de junta', async () => {
    // La vista ha de continuar servint la reunió; si no, la prova següent no diria res.
    const { data, error } = await junta
      .from('events_public')
      .select('id, titulo, starts_at')
      .lte('starts_at', ARA())
      .order('starts_at', { ascending: false })
      .limit(25)

    expect(error).toBeNull()
    expect((data ?? []).map((r) => r.id)).toContain(REUNIO_DE_JUNTA)
  })

  it('i `fetchAjustEvents` no la serveix, i continua servint la resta', async () => {
    // LA FUNCIÓ, no una còpia de la seva consulta: esborrar-li el `.neq` ha de
    // posar aquesta asserció vermella, que és tot el sentit que té.
    const files = await fetchAjustEvents(25)

    expect(files.map((r) => r.id)).not.toContain(REUNIO_DE_JUNTA)
    // I no s'ha emportat la llista per davant: d'ajustos se n'ha de poder
    // penjar d'alguna nit.
    expect(files.length).toBeGreaterThan(0)
    // I el que serveix ja ha passat, que és l'altra meitat de la consulta.
    expect(files.every((r) => r.starts_at <= ARA())).toBe(true)
  })

  it('i si s’hi pengés un ajust, la base el refusaria amb 22023', async () => {
    // El codi, no `toHaveLength(0)`: el disparador RAISE i el que arriba és un
    // error, no una llista buida. Una prova que mirés files passaria per sempre
    // encara que la protecció desaparegués.
    const { error } = await rpc<string>(junta, 'award_points', {
      p_user_id: SOCI,
      p_event_id: REUNIO_DE_JUNTA,
      p_motivo: 'manual',
      p_puntos: 5,
      p_nota: 'prova que no ha de quedar enlloc',
    })

    expect(error?.code).toBe('22023')
  })
})

/** El tram on es busquen blancs. U+0000 no cap en un `text` de Postgres. */
const fins = (des: number, fi: number) => Array.from({ length: fi - des + 1 }, (_, i) => des + i)

const CANDIDATS = [
  ...fins(0x0001, 0x0020), // els de control i l'espai
  0x0061, // una lletra, que és la tanca de l'altra banda
  0x0085,
  0x00a0,
  0x1680,
  0x180e, // el separador de vocals mongol, que va deixar de ser blanc a Unicode 6.3
  ...fins(0x2000, 0x2010),
  0x2028,
  0x2029,
  0x202f,
  0x205f,
  0x2060, // l'unidor de paraules
  0x3000,
  0xfeff,
]

describe('el formulari refusa exactament el que refusa la base', () => {
  /**
   * Penjant l'ajust d'una reunió de junta, que sempre es refusa (migració 48), el missatge diu si
   * la base veu la nota en blanc. Així no s'escriu cap fila.
   */
  const laBaseHiVeuUnaNota = async (nota: string): Promise<boolean> => {
    const { error } = await rpc<string>(junta, 'award_points', {
      p_user_id: SOCI,
      p_event_id: REUNIO_DE_JUNTA,
      p_motivo: 'manual',
      p_puntos: 5,
      p_nota: nota,
    })
    if (error?.code !== '22023') {
      throw new Error(`resposta inesperada per a ${nom(nota)}: ${error?.code} ${error?.message}`)
    }
    if (error.message === 'un ajust a ma vol una nota') return false
    if (error.message === 'una reunio de junta no reparteix punts') return true
    throw new Error(`missatge inesperat per a ${nom(nota)}: ${error.message}`)
  }

  it('caràcter per caràcter, i en les dues direccions', async () => {
    const desacords: string[] = []
    for (const punt of CANDIDATS) {
      const car = String.fromCodePoint(punt)
      const hiVeuLaBase = await laBaseHiVeuUnaNota(car)
      const hiVeuElClient = notaNeta(car) !== ''
      if (hiVeuLaBase !== hiVeuElClient) {
        desacords.push(
          `${nom(car)}: la base ${hiVeuLaBase ? 'l’accepta' : 'el refusa'} i ` +
            `el formulari ${hiVeuElClient ? 'l’accepta' : 'el refusa'}`,
        )
      }
    }
    expect(desacords).toEqual([])
  })

  it('i una nota de debò entra encara que hi vagi enganxat un blanc', async () => {
    // La meitat que importa tant com l'altra: una verja que es mengés el text
    // seria pitjor que el forat.
    const enganxada = `${String.fromCodePoint(0xfeff)} quota de setembre `
    expect(await laBaseHiVeuUnaNota(enganxada)).toBe(true)
    expect(notaNeta(enganxada)).toBe('quota de setembre')
  })
})
