/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_APP_NAME: string
  readonly VITE_APP_SHORT_NAME: string
  readonly VITE_APP_DESCRIPTION?: string
  readonly VITE_APP_TAGLINE?: string
  readonly VITE_LEGAL_ENTITY?: string
  readonly VITE_LEGAL_TAX_ID?: string
  readonly VITE_LEGAL_ADDRESS?: string
  readonly VITE_LEGAL_CONTACT?: string
  readonly VITE_WHATSAPP_URL?: string
  readonly VITE_AUTH_EMAIL_FALLBACK?: string
  readonly VITE_THEME_COLOR?: string
  readonly VITE_BACKGROUND_COLOR?: string
  readonly VITE_DEFAULT_LOCALE?: string
  readonly VITE_TIME_ZONE?: string
  readonly VITE_SUPABASE_URL: string
  readonly VITE_SUPABASE_ANON_KEY: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}

/**
 * Un fitxer d'idioma sense les cadenes de l'escriptori de la junta.
 * Vegeu `build/localeSplit.ts`.
 */
declare module '*.json?app' {
  const strings: Record<string, unknown>
  export default strings
}
