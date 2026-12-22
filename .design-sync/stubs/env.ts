/** Substitut d'`env.ts` per a design-sync, on no hi ha `import.meta.env`. */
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
