import { afterAll, describe, expect, it } from 'vitest'

import i18n from '@/i18n'

import ca from './locales/ca.json'
import bundled from './locales/ca.json?app'
import en from './locales/en.json'
import es from './locales/es.json'

/**
 * Un idioma al paquet, els altres dos a petició.
 *
 * Què acaba en quin tros és una propietat de la compilació i s'hi mesura;
 * el que aquí es fixa és la part que es pot trencar en silenci al codi: que
 * i18next de debò va a buscar un idioma que no li han donat, i que canviar-hi
 * espera que arribi en lloc de pintar claus o l'idioma de reserva.
 */

// Es llegeix abans de cap prova: després n'hi ha que carreguen altres idiomes
const caAlPrincipi: unknown = i18n.getResourceBundle('ca', 'translation')
const esAlPrincipi = i18n.hasResourceBundle('es', 'translation')

afterAll(async () => {
  await i18n.changeLanguage('ca')
})

describe('the languages', () => {
  it('starts with Catalan in memory and Spanish not', () => {
    expect(caAlPrincipi).toEqual(bundled)
    expect(esAlPrincipi).toBe(false)
  })

  it("leaves most of the junta's strings to the junta's screens", () => {
    // Quins, i la resta de la història, a `junta.test.ts`.
    const size = (tree: unknown) => JSON.stringify(tree).length
    const bundle = i18n.getResourceBundle('ca', 'translation') as { junta: unknown }
    expect(size(bundle.junta)).toBeLessThan(size(ca.junta) / 2)
  })

  it('fetches Spanish when somebody switches to it, and only then answers', async () => {
    await i18n.changeLanguage('es')

    expect(i18n.resolvedLanguage).toBe('es')
    expect(i18n.t('state.loading')).toBe(es.state.loading)
  })

  it('does the same for English', async () => {
    await i18n.changeLanguage('en')

    expect(i18n.resolvedLanguage).toBe('en')
    expect(i18n.t('state.loading')).toBe(en.state.loading)
    expect(document.documentElement.lang).toBe('en')
  })
})
