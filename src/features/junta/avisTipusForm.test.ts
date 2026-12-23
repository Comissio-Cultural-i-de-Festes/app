import { describe, expect, it } from 'vitest'

import { clauDelNom, enter, llegeixTipus, tipusValid } from './avisTipusForm'

/**
 * Les tres regles del catàleg, ara en un sol lloc.
 *
 * Abans vivien dues vegades dins d'`AvisTipusBlock` —una per a la fila que
 * s'edita i una per a la que s'afegeix— i no tenien cap prova. El cas que les
 * fa falta és el del signe menys: el camp és `type="text"` perquè al teclat de
 * l'iPhone el `-` no hi surt, i per tant el que hi arriba és una cadena que pot
 * ser qualsevol cosa.
 */

describe('llegir un tipus del catàleg', () => {
  it('accepta la fila normal', () => {
    expect(llegeixTipus({ gravetat: '2', punts: '-25' })).toEqual({
      gravetat: 2,
      punts_suggerits: -25,
    })
  })

  it('accepta zero punts, que és el primer avís', () => {
    // `mal_gest` neix amb zero a la migració 73: avisar sense tocar el rànquing
    // és el cas principal, no una vora.
    expect(llegeixTipus({ gravetat: '1', punts: '0' })).toEqual({
      gravetat: 1,
      punts_suggerits: 0,
    })
  })

  it('refusa uns punts positius', () => {
    expect(llegeixTipus({ gravetat: '1', punts: '25' })).toBe('punts')
  })

  it('refusa una gravetat fora de l’1 al 3', () => {
    expect(llegeixTipus({ gravetat: '4', punts: '-10' })).toBe('gravetat')
    expect(llegeixTipus({ gravetat: '0', punts: '-10' })).toBe('gravetat')
  })

  it('refusa una resta de més de cinc-cents', () => {
    expect(llegeixTipus({ gravetat: '3', punts: '-501' })).toBe('punts')
  })

  it('refusa el que no és un enter', () => {
    expect(llegeixTipus({ gravetat: '1', punts: '-2,5' })).toBe('punts')
    expect(llegeixTipus({ gravetat: '1', punts: 'menys deu' })).toBe('punts')
    expect(llegeixTipus({ gravetat: '1,5', punts: '-10' })).toBe('gravetat')
  })

  it('no diu res quan els dos camps són buits', () => {
    // Qui encara no ha escrit res no s'ha equivocat de res.
    expect(llegeixTipus({ gravetat: '', punts: '' })).toBeNull()
  })

  it('però un camp buit al costat d’un altre d’escrit sí que és un problema', () => {
    // EL CAS QUE `Number('')` FA PASSAR PER BO. `Number('')` és 0, o sigui que
    // un camp de punts buit valdria «zero punts» sense que ningú ho hagi
    // escrit, i el camp de gravetat buit valdria una gravetat 0 que la CHECK
    // refusa des de l'altra banda amb un 22023 intraduïble.
    expect(llegeixTipus({ gravetat: '', punts: '-10' })).toBe('gravetat')
    expect(llegeixTipus({ gravetat: '2', punts: '' })).toBe('punts')
  })

  it('i el guard diu què es pot enviar', () => {
    expect(tipusValid(llegeixTipus({ gravetat: '2', punts: '-25' }))).toBe(true)
    expect(tipusValid(llegeixTipus({ gravetat: '9', punts: '-25' }))).toBe(false)
    expect(tipusValid(null)).toBe(false)
  })
})

describe('el número que hi ha escrit', () => {
  it('llegeix el signe menys que el teclat numèric no té', () => {
    expect(enter('-25')).toBe(-25)
  })

  it('perdona els espais de voltant', () => {
    expect(enter('  -25  ')).toBe(-25)
  })

  it('i el buit no és zero', () => {
    expect(enter('')).toBeNull()
    expect(enter('   ')).toBeNull()
  })
})

describe('la clau d’un tipus nou', () => {
  it('surt del nom, sense accents, majúscules ni espais', () => {
    expect(clauDelNom('  Se’n va abans d’hora! ', [])).toBe('se_n_va_abans_d_hora')
  })

  it('no passa dels 24 caràcters ni acaba en guió', () => {
    expect(clauDelNom('No ha vingut al muntatge ni ha avisat', [])).toBe('no_ha_vingut_al_muntat')
    expect(clauDelNom('abcdefghijklmnopqrstu vw', [])).toBe('abcdefghijklmnopqrstu')
  })

  it('no en repeteix cap', () => {
    expect(clauDelNom('Greu', ['greu'])).toBe('greu_b')
    expect(clauDelNom('Greu', ['greu', 'greu_b'])).toBe('greu_c')
  })

  it('un nom sense lletres també en té', () => {
    expect(clauDelNom('123', [])).toBe('tipus')
  })
})
