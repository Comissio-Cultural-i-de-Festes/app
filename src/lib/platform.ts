/** A iOS l'app de la pantalla d'inici té un magatzem separat del de Safari. */

/**
 * iOS, inclòs iPadOS, que s'informa a si mateix com a Mac. La prova de punts
 * tàctils és la forma estàndard de distingir un iPad d'un Safari d'escriptori.
 */
export function isIos(): boolean {
  if (typeof navigator === 'undefined') return false
  const ua = navigator.userAgent
  if (/iPad|iPhone|iPod/.test(ua)) return true
  return ua.includes('Macintosh') && navigator.maxTouchPoints > 1
}

/** Executant-se des de la icona de la pantalla d'inici, no dins de Safari. */
export function isStandalone(): boolean {
  if (typeof window === 'undefined') return false
  // `navigator.standalone` és el senyal exclusiu d'iOS i és anterior a la media
  // query; la media query és la que usa tot la resta. Comprova tots dos.
  const iosStandalone = (navigator as Navigator & { standalone?: boolean }).standalone === true
  return iosStandalone || window.matchMedia('(display-mode: standalone)').matches
}

/**
 * Google refusa l'OAuth dins d'aquests navegadors. Es detecta per les marques de cada
 * app i no pel motor, que confondria l'app instal·lada.
 */
export type InAppBrowser =
  | 'instagram'
  | 'messenger'
  | 'facebook'
  | 'tiktok'
  | 'snapchat'
  | 'linkedin'
  | 'threads'
  | 'webview'

// L'ordre importa: Messenger porta també les marques de Facebook, i cada Android
// porta també `; wv)`, així que el nom específic guanya al genèric.
const IN_APP_MARKERS: readonly (readonly [InAppBrowser, RegExp])[] = [
  ['instagram', /\bInstagram\b/],
  ['messenger', /FBAN\/Messenger|FB_IAB\/Orca/],
  ['facebook', /FBAN\/|FBAV\/|FB_IAB\//],
  ['tiktok', /musical_ly|BytedanceWebview|TikTok/i],
  ['snapchat', /\bSnapchat\b/],
  ['linkedin', /LinkedInApp/],
  // El nom intern de Threads per a iOS és Barcelona.
  ['threads', /\bBarcelona\b/],
  ['webview', /Android[^)]*; wv\)/],
]

export function detectInAppBrowser(ua: string): InAppBrowser | null {
  for (const [kind, marker] of IN_APP_MARKERS) {
    if (marker.test(ua)) return kind
  }
  return null
}

export function inAppBrowser(): InAppBrowser | null {
  if (typeof navigator === 'undefined') return null
  return detectInAppBrowser(navigator.userAgent)
}

export function isAndroid(): boolean {
  return typeof navigator !== 'undefined' && navigator.userAgent.includes('Android')
}

/**
 * Obre la pàgina a Chrome amb la query (hi va el codi); sense Chrome es queda on és.
 */
export function androidChromeIntent(url: string): string {
  const { protocol, host, pathname, search } = new URL(url)
  const scheme = protocol.replace(':', '')
  return (
    `intent://${host}${pathname}${search}#Intent;scheme=${scheme};` +
    `package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(url)};end`
  )
}
