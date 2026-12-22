import { PostgrestError } from '@supabase/supabase-js'
import { describe, expect, it } from 'vitest'

import { DbError } from './db'
import { errorKey } from './errors'
import { NotSaved } from './queue'
import { UnreadableImage } from './storage'

/** Els codis són els dels `raise` de les migracions. */

// La classe de debo i no un objecte literal: `PostgrestError` estén `Error`,
// aixi que cap literal la satisfa, i fabricar-ne un amb un cast provaria que
// el cast compila i prou.
const db = (code: string): DbError =>
  new DbError(new PostgrestError({ code, message: 'x', details: '', hint: '' }))

/** El mateix, amb el token que la migració 81 posa al camp HINT. */
const dbHint = (code: string, hint: string): DbError =>
  new DbError(new PostgrestError({ code, message: 'x', details: '', hint }))

describe('errorKey', () => {
  it('puts offline first, whatever the error is', () => {
    // Una denegació de política rebuda sense cap xarxa és, per a la persona que té
    // el telèfon, sense xarxa.
    expect(errorKey(db('42501'), false)).toBe('errors.offline')
    expect(errorKey(new Error('boom'), false)).toBe('errors.offline')
  })

  describe('the codes the migrations raise', () => {
    const cases: readonly (readonly [string, string, number])[] = [
      // [codi, clau, quants punts el fan servir]
      ['42501', 'errors.forbidden', 96],
      ['22023', 'errors.generic', 54],
      ['P0002', 'errors.notFound', 12],
      ['P0001', 'errors.forbidden', 3],
      ['55000', 'errors.generic', 1],
      ['23514', 'errors.generic', 1],
    ]

    for (const [code, key, sites] of cases) {
      it(`${code} (${String(sites)} sites) is ${key}`, () => {
        expect(errorKey(db(code), true)).toBe(key)
      })
    }

    // Els tres que abans queien a «no hi ha manera de connectar, mira la cobertura»,
    // que és un consell que ningú no pot aplicar quan la resposta real és que la
    // cosa ja no hi és.
    it('never tells somebody to check their signal for a business refusal', () => {
      for (const code of ['P0002', 'P0001', '55000']) {
        expect(errorKey(db(code), true), code).not.toBe('errors.network')
      }
    })
  })

  /** Tots dos són 22023: el HINT ha de guanyar, i sense HINT segueix sent genèric. */
  describe('the refusals that name themselves', () => {
    it('reads the ceiling and the out-of-course refusal off the hint', () => {
      expect(errorKey(dbHint('22023', 'avis_sostre'), true)).toBe('errors.avisSostre')
      expect(errorKey(dbHint('22023', 'avis_fora_del_curs'), true)).toBe('errors.avisForaDelCurs')
    })

    it('reads the three refusals of the second-person rule off the hint (migration 93)', () => {
      // Tots tres són 42501, com «nomes junta». Sense el HINT, qui premés
      // «Valida» sobre un avís que ell mateix ha proposat llegiria «Això no ho
      // pots fer tu» sense saber per què.
      expect(errorKey(dbHint('42501', 'avis_propi'), true)).toBe('errors.avisPropi')
      expect(errorKey(dbHint('42501', 'avis_validacio_propia'), true)).toBe(
        'errors.avisValidacioPropia',
      )
      expect(errorKey(dbHint('22023', 'avis_ja_resolt'), true)).toBe('errors.avisJaResolt')
      expect(errorKey(dbHint('22023', 'avis_proposat'), true)).toBe('errors.avisProposat')
      expect(errorKey(dbHint('42501', ''), true)).toBe('errors.forbidden')
    })

    it('reads a traveller-details refusal off the hint, not off its 23514', () => {
      expect(errorKey(dbHint('23514', 'viatger_invalid'), true)).toBe('errors.viatgerInvalid')
      expect(errorKey(dbHint('23514', ''), true)).toBe('errors.generic')
    })

    it('never sends the junta back to «try again in a moment» for either', () => {
      for (const hint of ['avis_sostre', 'avis_fora_del_curs']) {
        expect(errorKey(dbHint('22023', hint), true), hint).not.toBe('errors.generic')
      }
    })

    // Migració 95: el camí de la foto d'una prova no és el de qui l'envia o no
    // és al bucket. «Torna-ho a provar» tornaria a enviar el mateix camí; el
    // que té remei és tornar a triar la foto, que la puja de nou.
    it('reads the refusals of the board decisions off the hint (migration 102)', () => {
      expect(errorKey(dbHint('42501', 'punts_propis'), true)).toBe('errors.puntsPropis')
      expect(errorKey(dbHint('42501', 'idea_propia'), true)).toBe('errors.ideaPropia')
      expect(errorKey(dbHint('42501', 'activitat_acabada'), true)).toBe('errors.activitatAcabada')
    })

    it('reads a gimcana photo the server would not take off the hint', () => {
      expect(errorKey(dbHint('22023', 'prova_foto'), true)).toBe('errors.provaFoto')
    })

    it('leaves the same code without a token exactly where it was', () => {
      expect(errorKey(dbHint('22023', ''), true)).toBe('errors.generic')
      expect(errorKey(dbHint('22023', 'una pista qualsevol'), true)).toBe('errors.generic')
    })

    // El HINT que Postgres escriu tot sol —«You might need to add explicit
    // type casts.»— no ha de canviar cap classificació.
    it('ignores a hint Postgres wrote by itself', () => {
      expect(errorKey(dbHint('42501', 'Grant the required privileges'), true)).toBe(
        'errors.forbidden',
      )
      expect(errorKey(dbHint('42883', 'No operator matches the given name'), true)).toBe(
        'errors.generic',
      )
    })

    // I la cobertura continua guanyant: sota terra, cap dels dos no s'arriba a
    // enviar mai, o sigui que dir-ne el motiu seria inventar-se'l.
    it('still puts offline first', () => {
      expect(errorKey(dbHint('22023', 'avis_sostre'), false)).toBe('errors.offline')
    })
  })

  describe("PostgREST's own", () => {
    it('reads a missing single row as not found', () => {
      expect(errorKey(db('PGRST116'), true)).toBe('errors.notFound')
    })

    it('tells the junta the migrations are behind, for both shapes of it', () => {
      expect(errorKey(db('PGRST202'), true)).toBe('errors.behindServer')
      expect(errorKey(db('PGRST203'), true)).toBe('errors.behindServer')
    })

    it('falls back to generic for the rest of PGRST', () => {
      expect(errorKey(db('PGRST301'), true)).toBe('errors.generic')
      expect(errorKey(db('PGRST100'), true)).toBe('errors.generic')
    })
  })

  /**
   * Va abans de la comprovació sense xarxa: el fitxer il·legible no hi té res a veure.
   */
  it('names an unreadable image, offline or not', () => {
    const bad = new UnreadableImage(new Error('decode failed'))
    expect(errorKey(bad, true)).toBe('errors.notAnImage')
    expect(errorKey(bad, false)).toBe('errors.notAnImage')
  })

  /** Ni desat ni enviat: cal dir que no sortirà sol. */
  it('names something that was neither saved nor sent, offline or not', () => {
    const lost = new NotSaved(new TypeError('Failed to fetch'))
    expect(errorKey(lost, false)).toBe('errors.notSaved')
    expect(errorKey(lost, true)).toBe('errors.notSaved')
  })

  it('treats anything that is not a DbError as transport', () => {
    expect(errorKey(new Error('fetch failed'), true)).toBe('errors.network')
    expect(errorKey(null, true)).toBe('errors.network')
    expect(errorKey('a string', true)).toBe('errors.network')
  })

  /** Un 500 de la passarel·la no porta `code` i no ha de petar. */
  it('un error que ha contestat el servidor no culpa la cobertura', () => {
    for (const code of ['XX000', '57014', '53300']) {
      expect(errorKey(db(code), true), code).toBe('errors.generic')
    }
  })

  it('survives an error payload with no code at all', () => {
    const sense = new DbError({ message: 'boom' } as unknown as PostgrestError)

    expect(sense.code).toBe('')
    expect(() => errorKey(sense, true)).not.toThrow()
    expect(errorKey(sense, true)).toBe('errors.network')
  })

  /** L'ordre de les branques importa: les específiques van abans. */
  it('prefers the specific branch over the class it belongs to', () => {
    expect(errorKey(db('42501'), true)).toBe('errors.forbidden')
    expect(errorKey(db('42P01'), true)).toBe('errors.generic')
    expect(errorKey(db('PGRST116'), true)).toBe('errors.notFound')
    expect(errorKey(db('PGRST999'), true)).toBe('errors.generic')
  })
})
