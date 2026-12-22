/**
 * En quin context d'iOS som?
 *
 * Això importa més del que sembla. Una app web afegida a la pantalla d'inici
 * de l'iPhone té el seu propi magatzem, separat del de Safari: una sessió
 * iniciada en un costat no existeix a l'altre. Cada decisió dels fluxos
 * d'instal·lació i d'entrada en depèn.
 */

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
 * El navegador que una app obre dins de si mateixa quan algú toca un enllaç
 * dins seu.
 *
 * Instagram i Facebook són on viatja la invitació, juntament amb WhatsApp, i
 * els seus navegadors interns trenquen la porta: Google refusa l'OAuth en un
 * webview incrustat (`disallowed_useragent`, un 403 a Android), i a iOS els
 * passos de la pantalla d'inici descriuen un Safari que no hi és. Cap dels dos
 * no diu per què. Així que la porta ha de saber-ho i dir «obre això al teu
 * navegador» en lloc d'això.
 *
 * Es fa coincidir amb les marques que cada app posa al seu user agent, i no
 * amb el motor: una app de pantalla d'inici de l'iPhone tampoc no té el token
 * `Safari/`, així que «WebKit sense Safari» bloquejaria exactament les persones
 * que ho havien fet tot bé. L'única regla al nivell de motor és el `; wv)`
 * d'Android, que el Chrome estàndard mai no envia. WhatsApp no és a la llista
 * perquè avui obre els enllaços al navegador del sistema; ha provat un
 * d'incrustat, així que val la pena tornar-ho a comprovar.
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
 * Un enllaç que demana a Android que obri aquesta mateixa pàgina a Chrome.
 *
 * Passa tota la URL, inclosa la query: el codi d'invitació hi viu.
 * `S.browser_fallback_url` és el que s'executa si Chrome no és instal·lat, així
 * que el pitjor cas és la mateixa pàgina al mateix lloc, no un toc mort. El
 * fragment es treu perquè `#Intent` acabaria la URL allà; res d'aquesta app no
 * n'llegeix cap.
 */
export function androidChromeIntent(url: string): string {
  const { protocol, host, pathname, search } = new URL(url)
  const scheme = protocol.replace(':', '')
  return (
    `intent://${host}${pathname}${search}#Intent;scheme=${scheme};` +
    `package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(url)};end`
  )
}
