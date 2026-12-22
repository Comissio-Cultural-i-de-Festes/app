import { readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

/**
 * Els dos tags del head que només fallen en un iPhone de veritat, després
 * d'instal·lar l'app.
 *
 * Cap dels dos no apareix en un navegador, al CI ni en cap emulador. Tots dos
 * costen un dispositiu físic i una instal·lació a la pantalla d'inici per
 * trobar-los, que és exactament el tipus de regla que pertany a un test i no a
 * la memòria de ningú.
 *
 * `viewport-fit=cover` és obligatori, o cada env(safe-area-inset-*) es resol a
 * 0px i tota la capa de safe-area no fa res: la barra de pestanyes queda sobre
 * l'indicador de l'inici i ningú no ho nota fins que l'app és en un telèfon.
 *
 * `black-translucent` és l'error contrari. Demana a iOS que dibuixi la pàgina
 * sota la barra d'estat, i instal·lada a la pantalla d'inici iOS posa per sobre
 * de la franja la seva pròpia capa difuminada. En aquesta app, aquella capa
 * cobria tota la capçalera i es quedava fixada allà mentre el contingut feia
 * scroll per sota. Sembla un error de renderitzat de l'app, i no ho és.
 */

const html = readFileSync('index.html', 'utf8')

function metaContent(name: string): string | null {
  const match = new RegExp(`<meta\\s+name="${name}"\\s+content="([^"]*)"`).exec(html)
  return match?.[1] ?? null
}

describe('the iOS standalone head', () => {
  it('asks for viewport-fit=cover, or every safe-area token is a no-op', () => {
    expect(metaContent('viewport')).toContain('viewport-fit=cover')
  })

  it('does not ask iOS to draw under the status bar', () => {
    // `default` seria una barra blanca amb glifs foscos sobre una app negra, així
    // que `black` és l'única altra opció sensata.
    expect(metaContent('apple-mobile-web-app-status-bar-style')).toBe('black')
  })
})
