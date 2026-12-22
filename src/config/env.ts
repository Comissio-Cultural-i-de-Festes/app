/**
 * L'únic mòdul que llegeix `import.meta.env`. Tot el que hi ha aquí
 * s'incrusta al bundle del navegador en compilar, així que aquí no hi pot
 * viure cap secret.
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

function flag(key: keyof ImportMetaEnv): boolean {
  return read(key) === 'true'
}

export const env = {
  appLogo: read('VITE_APP_LOGO'),
  appName: required('VITE_APP_NAME'),
  appShortName: required('VITE_APP_SHORT_NAME'),
  appDescription: optional('VITE_APP_DESCRIPTION', ''),
  // Es mostra sota el logotip a la pantalla d'entrada. És específic de
  // l'associació, així que és configuració i no un text traduït.
  appTagline: optional('VITE_APP_TAGLINE', ''),
  // Qui respon de les dades, per a la política de privadesa. Va aquí i no a
  // les traduccions per la mateixa raó que el nom, i a més perquè el test de
  // paritat prohibeix escriure el nom de l'associació dins d'un fitxer de
  // locale. Buit vol dir «encara no consta», i la pantalla ho diu així.
  legalEntity: optional('VITE_LEGAL_ENTITY', ''),
  legalTaxId: optional('VITE_LEGAL_TAX_ID', ''),
  legalAddress: optional('VITE_LEGAL_ADDRESS', ''),
  // On s'escriu per a exercir els drets. No es pot donar per fet un correu:
  // l'associació no té domini propi —per això no hi ha entrada per correu— i
  // per tant això pot ser una adreça personal de la junta o l'enllaç del grup.
  legalContact: optional('VITE_LEGAL_CONTACT', ''),
  // On apunta «demana-ne un al grup de WhatsApp». És un enllaç d'invitació,
  // així que canvia sense desplegar i no ha d'anar al bundle com a literal.
  whatsappUrl: optional('VITE_WHATSAPP_URL', ''),
  defaultLocale: optional('VITE_DEFAULT_LOCALE', 'ca'),
  timeZone: optional('VITE_TIME_ZONE', 'Europe/Madrid'),
  /**
   * Torna a permetre entrar per correu, amb el codi de sis dígits.
   *
   * Desactivat, perquè sense un domini de l'associació no hi ha remitent
   * verificat, i el SMTP integrat permet dos missatges per hora: cent registres
   * en una tarda no passaran per aquí.
   *
   * Es deixa commutable en lloc d'esborrar-lo per dues raons. Si algun dia es
   * compra un domini, així es recupera; i, més urgent: si el viatge d'OAuth no
   * torna a una app instal·lada a iOS, aquesta és l'única manera que algú entri
   * des de la icona de la pantalla d'inici. Vegeu la comprovació d'iPhone al
   * README.
   */
  authEmailFallback: flag('VITE_AUTH_EMAIL_FALLBACK'),
  supabaseUrl: required('VITE_SUPABASE_URL'),
  supabaseAnonKey: required('VITE_SUPABASE_ANON_KEY'),
  /**
   * La clau PÚBLICA de VAPID, per subscriure el navegador als avisos.
   *
   * Pública de debò: el navegador l'ha d'enviar al servei de push i va al
   * paquet, com la clau `anon`. La privada, que és la que signa, viu com a
   * secret de l'Edge Function i no apareix mai per aquí —`npm run check:keys`
   * escaneja el build i la trobaria.
   *
   * `optional` i no `required`: sense clau no hi ha avisos i l'app funciona
   * igual. La targeta «Ja es pot dir» de l'Inici és el camí i el push l'extra,
   * o sigui que una instal·lació sense configurar-ho ha d'arrencar i no petar.
   */
  vapidPublicKey: optional('VITE_VAPID_PUBLIC_KEY', ''),
} as const
