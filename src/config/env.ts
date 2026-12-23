/**
 * Responsable del tractament, per a la política de privadesa. Si és buit, la pantalla
 * ho ha de dir.
 */

function read(key: keyof ImportMetaEnv): string | undefined {
  // ImportMetaEnv de vite/client porta una signatura d'índex `any`, així que
  // una lectura amb clau dinàmica s'ha d'acotar aquí, no a cada crida.
  const value: unknown = import.meta.env[key]
  return typeof value === 'string' && value !== '' ? value : undefined
}

function required(key: keyof ImportMetaEnv): string {
  const value = read(key)
  if (value === undefined) {
    throw new Error(`Missing ${key}. Copy .env.example to .env and fill it in.`)
  }
  return value
}

function optional(key: keyof ImportMetaEnv, fallback: string): string {
  return read(key) ?? fallback
}

/** L'enllaç d'un grup, o `null`: sense el codi al darrere, WhatsApp no obre cap grup. */
export function groupLink(value: string | undefined): string | null {
  if (value === undefined || /^https?:\/\/chat\.whatsapp\.com\/?$/.test(value)) return null
  return value
}

function flag(key: keyof ImportMetaEnv): boolean {
  return read(key) === 'true'
}

export const env = {
  appLogo: read('VITE_APP_LOGO'),
  appName: required('VITE_APP_NAME'),
  appShortName: required('VITE_APP_SHORT_NAME'),
  appDescription: optional('VITE_APP_DESCRIPTION', ''),
  // Es mostra sota el logotip a l'entrada.
  appTagline: optional('VITE_APP_TAGLINE', ''),
  // Qui respon de les dades. Surt de l'entorn pel test de paritat, que prohibeix el nom als fitxers
  // d'idioma.
  legalEntity: optional('VITE_LEGAL_ENTITY', ''),
  legalTaxId: optional('VITE_LEGAL_TAX_ID', ''),
  legalAddress: optional('VITE_LEGAL_ADDRESS', ''),
  // On exercir els drets. L'associació no té domini: pot ser un correu personal o l'enllaç del
  // grup.
  legalContact: optional('VITE_LEGAL_CONTACT', ''),
  // Enllaç d'invitació al grup: canvia sense tocar el codi.
  whatsappUrl: groupLink(read('VITE_WHATSAPP_URL')),
  defaultLocale: optional('VITE_DEFAULT_LOCALE', 'ca'),
  timeZone: optional('VITE_TIME_ZONE', 'Europe/Madrid'),
  /**
   * Entrada per correu amb codi de sis dígits. Desactivada: l'SMTP integrat només envia dos correus
   * per hora. Serveix si OAuth no torna a l'app instal·lada a iOS.
   */
  authEmailFallback: flag('VITE_AUTH_EMAIL_FALLBACK'),
  supabaseUrl: required('VITE_SUPABASE_URL'),
  supabaseAnonKey: required('VITE_SUPABASE_ANON_KEY'),
  /**
   * Sense domini propi no hi ha remitent i l'SMTP integrat deixa dos correus per hora.
   * Es conserva per si OAuth no torna a l'app instal·lada a iOS.
   */
  vapidPublicKey: optional('VITE_VAPID_PUBLIC_KEY', ''),
} as const
