/**
 * Substitut només per a previsualitzacions de src/config/brand.ts.
 *
 * Té la mateixa forma que el mòdul real. Existeix perquè el real importa `./env`
 * RELATIVAMENT, cosa que cap alias `@/…` pot interceptar: substituir també l'alias
 * de marca és el que manté src/config/env.ts fora del graf del bundle del tot.
 */
import logo from '../.cache/logo'
import { env } from './env'

export const brand = {
  logo: env.appLogo === 'comi' ? { src: logo, width: 664, height: 510, ink: 608 } : null,
  name: env.appName,
  shortName: env.appShortName,
  description: env.appDescription,
  tagline: env.appTagline,
} as const
