/**
 * Preview-only stand-in for src/config/brand.ts.
 *
 * Same shape as the real module. It exists because the real one imports
 * `./env` RELATIVELY, which no `@/…` alias can intercept — stubbing the brand
 * alias too is what keeps src/config/env.ts out of the bundle graph entirely.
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
