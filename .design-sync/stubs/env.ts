/**
 * Substitut només per a previsualitzacions de src/config/env.ts.
 *
 * El mòdul real llegeix `import.meta.env` i LLANÇA si falta una clau. El bundle de
 * design-sync és un IIFE sense import.meta ni .env, així que el mòdul real tombaria
 * tot el global `window.AppComi` en carregar-se. Aquest substitut s'enllaça a
 * través de les rutes de `.design-sync/tsconfig.sync.json`: només existeix en el
 * build de sincronització, i l'app mai no el veu.
 *
 * Les cadenes de visualització són les reals de l'associació, perquè les targetes
 * de previsualització es llegeixin com ho fa l'app. Els valors de Supabase són
 * falsos a propòsit: les previsualitzacions es renderitzen estàticament i mai no
 * han d'arribar a un projecte real.
 */
export const env = {
  appName: 'Associació de Proves',
  appShortName: 'COMI',
  appLogo: 'comi',
  appDescription: 'Esdeveniments, check-in, punts i rànquings de la comi',
  appTagline: 'Campus Alfa',
  whatsappUrl: '',
  defaultLocale: 'ca',
  timeZone: 'Europe/Madrid',
  authEmailFallback: false,
  entryPhoto: false,
  supabaseUrl: 'https://design-preview.invalid',
  supabaseAnonKey: 'design-preview-anon-key',
} as const
