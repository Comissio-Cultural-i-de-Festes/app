import { brand } from '@/config/brand'

/**
 * Les targetes de Stories, dibuixades en un canvas.
 *
 * 1080×1920, que és el que volen Instagram i TikTok, i sense DOM: un canvas
 * fora de pantalla és l'única manera de produir un fitxer que el full de
 * compartir pot acceptar. Tot aquí es mesura contra aquest marc fix, així que
 * els números són els dels dibuixos i no proporcions de res.
 *
 * LA LLETRA HA D'ESTAR-HI PRIMER. Les cares estan autoallotjades i no són a la
 * precàrrega del service worker —només hi ha una regla CacheFirst en temps
 * d'execució—, així que en una primera visita són una petició de xarxa. Un
 * canvas que demana una lletra que no té usa en silenci la de reserva, i la
 * targeta surt en una altra cara: és la fallada que ningú no nota fins que és
 * a la història d'algú. Cada dibuix espera les mateixes cares i pesos que usa
 * l'app abans de mesurar el text. La imatge també es decodifica abans.
 *
 * ELS COLORS VENEN DELS TOKENS, resolts a través del mateix canvas. La marca
 * és configuració —tot el sentit de `config/brand`—, així que llegir un vermell
 * escrit aquí seria l'única cosa fixa de l'app. Però un token és `oklch(...)`,
 * part del qual és deliberadament fora de sRGB, i un canvas que no pot
 * analitzar una cadena de color no llança error: es queda amb el que tenia
 * `fillStyle`, i la targeta surt amb el color anterior. Així que cada un es
 * fixa contra un centinella i es comprova, i tot el que el navegador no
 * accepta cau en un valor escrit aquí.
 */

export const CARD_W = 1080
export const CARD_H = 1920

const DISPLAY = "'Barlow Condensed', sans-serif"
const BODY = "'Inter Variable', sans-serif"
const SIGNATURE_Y = CARD_H - 170

interface Palette {
  readonly bg: string
  readonly bgDeep: string
  readonly fg: string
  readonly onBrand: string
  readonly brand: string
  readonly brandBright: string
  readonly brandNumber: string
  readonly secondary: string
  readonly muted: string
  readonly dim: string
  readonly rule: string
  readonly panel: string
  /** Els mateixos colors amb un alfa, per als punts de degradat. */
  readonly fade: (colour: string, alpha: number) => string
}

/**
 * Tots els colors, agafats dels tokens CSS i convertits en bytes sRGB simples.
 *
 * Llegir `ctx.fillStyle` de nou no n'hi ha prou. Un navegador serialitza un
 * color amb la sintaxi que vol —`#rrggbb` aquí, `color(srgb …)` allà, de
 * vegades el `oklch(…)` que li van donar—, i un punt de degradat necessita un
 * alfa, cosa que vol dir o empalmar una cadena de forma desconeguda o treure'n
 * els números.
 *
 * Així, cada token es pinta en un canvas d'un píxel i es llegeix amb
 * `getImageData`. És l'analitzador propi del navegador i la seva pròpia
 * correcció de gamut, i el que surt són tres bytes que tota superfície de
 * dibuix entén. Són una dotzena d'omplerts d'un píxel per targeta, que no és
 * res comparat amb els 1080×1920 que pinta la resta d'aquest fitxer.
 *
 * Un color que no pot analitzar deixa el píxel al centinella, i en lloc seu
 * s'usa el valor escrit aquí.
 */
const SENTINEL = { r: 255, g: 0, b: 255 }

function rgb(r: number, g: number, b: number): string {
  return `rgb(${String(r)} ${String(g)} ${String(b)})`
}

function resolver(): (name: string, fallback: string) => string {
  const probe = document.createElement('canvas')
  probe.width = 1
  probe.height = 1
  const ctx = probe.getContext('2d', { willReadFrequently: true })
  const style = getComputedStyle(document.documentElement)

  return (name, fallback) => {
    const value = style.getPropertyValue(name).trim()
    if (ctx === null || value === '') return fallback

    ctx.fillStyle = rgb(SENTINEL.r, SENTINEL.g, SENTINEL.b)
    ctx.fillRect(0, 0, 1, 1)
    ctx.fillStyle = value
    ctx.fillRect(0, 0, 1, 1)

    const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data
    if (r === undefined || g === undefined || b === undefined) return fallback
    if (r === SENTINEL.r && g === SENTINEL.g && b === SENTINEL.b) return fallback
    return rgb(r, g, b)
  }
}

/** `rgb(r g b)` → `rgb(r g b / a)`, que és l'única forma que fa aquest fitxer. */
function fade(colour: string, alpha: number): string {
  const match = /^rgb\((\d+) (\d+) (\d+)\)$/.exec(colour)
  if (match === null) return colour
  return `rgb(${match[1] ?? '0'} ${match[2] ?? '0'} ${match[3] ?? '0'} / ${String(alpha)})`
}

/**
 * Els valors de la nit, sigui quina hora sigui.
 *
 * Una targeta és una imatge que surt de l'app, i la mateixa nit no pot sortir
 * crema si es comparteix al migdia i fosca si es comparteix des de la festa.
 * El tema es posa a l'arrel, es llegeix i es torna a posar en el mateix
 * instant, de manera que mai no es pinta amb ell.
 */
function palette(): Palette {
  const root = document.documentElement
  const before = root.dataset.tema
  root.dataset.tema = 'nit'
  try {
    return readPalette()
  } finally {
    if (before === undefined) delete root.dataset.tema
    else root.dataset.tema = before
  }
}

function readPalette(): Palette {
  const read = resolver()
  return {
    bg: read('--ds-bg-app', 'rgb(35 26 24)'),
    bgDeep: read('--ds-bg-root', 'rgb(25 18 17)'),
    fg: read('--ds-text-primary', 'rgb(247 242 239)'),
    onBrand: read('--ds-text-on-brand', 'rgb(255 250 247)'),
    brand: read('--ds-brand', 'rgb(226 60 52)'),
    brandBright: read('--ds-brand-label-hi', 'rgb(255 176 166)'),
    brandNumber: read('--ds-brand-accent-hi', 'rgb(255 125 111)'),
    secondary: read('--ds-text-secondary', 'rgb(228 220 216)'),
    muted: read('--ds-text-muted', 'rgb(171 159 153)'),
    dim: read('--ds-text-dim', 'rgb(148 136 129)'),
    rule: read('--ds-surface-7', 'rgb(75 63 60)'),
    panel: read('--ds-bg-bar-solid', 'rgb(31 23 22)'),
    fade,
  }
}

// ── què és una targeta ─────────────────────────────────────────────────

/** Una fotografia ja carregada, o res: cada targeta té una versió sense. */
export type CardImage = ImageBitmap | HTMLImageElement | null

export interface CheckinCard {
  readonly kind: 'checkin'
  readonly photo: CardImage
  /** "Divendres 12 de setembre · 23:41" */
  readonly when: string
  /** "Ja sóc dins" */
  readonly headline: string
  /** "Benvinguda 25/26 · Nau 3" */
  readonly what: string
  /** «28 de 30 ja hi som», o null quan l'esdeveniment no té límit. */
  readonly count: string | null
}

export interface RankingCard {
  readonly kind: 'ranking'
  readonly photo: CardImage
  readonly eyebrow: string
  /** "+7" */
  readonly delta: string
  /** "posicions" / "en una setmana" */
  readonly deltaLabel: string
  readonly deltaSub: string
  readonly from: string
  readonly to: string
  readonly outOf: string
  readonly points: string
  readonly pointsLabel: string
  readonly extra: string | null
  readonly extraLabel: string | null
}

export interface RecapCard {
  readonly kind: 'recap'
  readonly photo: CardImage
  readonly eyebrow: string
  readonly headline: string
  readonly stats: readonly { readonly value: string; readonly label: string }[]
  readonly footnote: string | null
}

export interface DiptychCard {
  readonly kind: 'diptych'
  readonly entry: CardImage
  readonly exit: CardImage
  readonly entryLabel: string
  readonly entryTime: string
  readonly exitLabel: string
  readonly exitTime: string
  readonly title: string
  readonly subtitle: string
  readonly badge: string | null
}

export type Card = CheckinCard | RankingCard | RecapCard | DiptychCard

/**
 * Una fotografia, carregada perquè un canvas la pugui llegir després.
 *
 * Es descarrega com a blob i es converteix en un `ImageBitmap`, en lloc
 * d'assignar-la a un `<img>`. Una URL d'emmagatzematge signada és un altre
 * origen, i dibuixar en un canvas una imatge d'un altre origen el contamina:
 * `toBlob` llavors llança SecurityError i no hi ha targeta. Un bitmap
 * decodificat d'un blob que aquesta pàgina ja té no porta aquest senyal.
 * `crossOrigin = "anonymous"` també funcionaria, i posaria l'arranjament a una
 * petició de distància de la fallada.
 *
 * Null en qualsevol error, perquè cada targeta té una versió sense fotografia,
 * i això és millor resultat que un error.
 */
export async function loadCardImage(url: string | null | undefined): Promise<CardImage> {
  if (url === null || url === undefined || url === '') return null
  try {
    const response = await fetch(url)
    if (!response.ok) return null
    return await createImageBitmap(await response.blob())
  } catch {
    return null
  }
}

// ── drawing ─────────────────────────────────────────────────────────────────

/**
 * La targeta com a PNG.
 *
 * PNG i no JPEG: són colors plans i text gran, que el JPEG embruta amb
 * ressalts, i el full de compartir no es preocupa del megabyte de més.
 */
export async function drawCard(card: Card): Promise<Blob> {
  const [mark] = await Promise.all([loadLogo(), loadFonts()])

  const canvas = document.createElement('canvas')
  canvas.width = CARD_W
  canvas.height = CARD_H
  const ctx = canvas.getContext('2d')
  if (ctx === null) throw new Error('no_canvas')

  const p = palette()
  ctx.fillStyle = card.kind === 'diptych' ? p.bgDeep : p.bg
  ctx.fillRect(0, 0, CARD_W, CARD_H)
  ctx.textBaseline = 'alphabetic'

  if (card.kind === 'checkin') drawCheckin(ctx, p, card)
  else if (card.kind === 'ranking') drawRanking(ctx, p, card)
  else if (card.kind === 'recap') drawRecap(ctx, p, card)
  else drawDiptych(ctx, p, card)

  logo(ctx, p, mark, card.kind === 'diptych' ? CARD_H - 198 : SIGNATURE_Y)

  const blob = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob(resolve, 'image/png')
  })
  if (blob === null) throw new Error('no_blob')
  return blob
}

async function loadFonts(): Promise<void> {
  if (typeof document.fonts === 'undefined') return
  const wanted = [
    `700 32px ${DISPLAY}`,
    ...[600, 700, 800].map((weight) => `${String(weight)} 32px ${BODY}`),
  ]
  // Mai no rebutja: una cara que no carrega és una targeta amb la lletra de
  // reserva, que és pitjor que la bona però molt millor que no tenir-ne cap.
  await Promise.all(wanted.map((f) => document.fonts.load(f).catch(() => undefined)))
}

async function loadLogo(): Promise<HTMLImageElement | null> {
  if (brand.logo === null) return null
  const image = new Image()
  // L'app importa un vector local. El mode anònim també permet exportar si una
  // bifurcació configura un recurs que no es pot llegir de nou del canvas.
  image.crossOrigin = 'anonymous'
  image.src = brand.logo.src
  try {
    await image.decode()
    return image
  } catch {
    return null
  }
}

// ── les peces que totes les targetes comparteixen ───────────────────────

/** La fotografia, cobrint una caixa, retallada des del mig com object-fit. */
function cover(
  ctx: CanvasRenderingContext2D,
  image: CardImage,
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  if (image === null) return
  const iw = 'width' in image ? image.width : 0
  const ih = 'height' in image ? image.height : 0
  if (iw === 0 || ih === 0) return

  const scale = Math.max(w / iw, h / ih)
  const dw = iw * scale
  const dh = ih * scale
  ctx.save()
  ctx.beginPath()
  ctx.rect(x, y, w, h)
  ctx.clip()
  ctx.drawImage(image, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh)
  ctx.restore()
}

/** Un degradat vertical, perquè el text es llegeixi sobre qualsevol fotografia. */
function scrim(
  ctx: CanvasRenderingContext2D,
  y: number,
  h: number,
  stops: readonly [number, string][],
): void {
  const gradient = ctx.createLinearGradient(0, y, 0, y + h)
  for (const [at, colour] of stops) gradient.addColorStop(at, colour)
  ctx.fillStyle = gradient
  ctx.fillRect(0, y, CARD_W, h)
}

/** Iguala l'amplada visible de la UI; els marges propis del SVG compten. */
function logo(
  ctx: CanvasRenderingContext2D,
  p: Palette,
  image: HTMLImageElement | null,
  y: number,
) {
  const x = 80
  const ink = 96
  if (image !== null && brand.logo !== null) {
    const scale = ink / brand.logo.ink
    const w = brand.logo.width * scale
    const h = brand.logo.height * scale
    ctx.drawImage(image, x - (w - ink) / 2, y + (ink - h) / 2, w, h)
    return
  }
  ctx.textAlign = 'left'
  ctx.fillStyle = p.fg
  ctx.font = `700 36px ${DISPLAY}`
  ctx.fillText(brand.shortName, x, y + 60, ink)
}

/** La marca més el nom de l'associació, a baix a l'esquerra de totes les targetes. */
function signature(ctx: CanvasRenderingContext2D, p: Palette): void {
  // Encongit per encaixar en lloc de tallar-se: el nom de l'associació és l'única
  // cadena de la targeta que no pot acabar en punts suspensius.
  const room = CARD_W - 202 - 80
  ctx.textAlign = 'left'
  ctx.fillStyle = p.fg
  ctx.font = `800 ${String(fitOne(ctx, brand.name, room, (s) => `800 ${String(s)}px ${BODY}`, 38, 22))}px ${BODY}`
  ctx.fillText(brand.name, 202, SIGNATURE_Y + 42, room)
  ctx.fillStyle = p.secondary
  ctx.font = `600 ${String(fitOne(ctx, brand.tagline, room, (s) => `600 ${String(s)}px ${BODY}`, 32, 20))}px ${BODY}`
  ctx.fillText(brand.tagline, 202, SIGNATURE_Y + 88, room)
}

/** La barra de marca de 120×12 amb què s'obren tots els dibuixos. */
function tick(ctx: CanvasRenderingContext2D, p: Palette, y: number): void {
  ctx.fillStyle = p.brand
  ctx.fillRect(80, y, 120, 12)
}

/**
 * Una etiqueta: petita, de lletra espaiada i en majúscules. El canvas no
 * té letter-spacing.
 */
function tracked(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  em: number,
  maxWidth = CARD_W - 160,
): void {
  const glyphs = [...text.toUpperCase()]

  // La mida surt del px de la forma abreujada i no de `parseFloat(ctx.font)`,
  // que llegeix el pes: `800 34px …` dona 800, i totes les etiquetes sortien
  // amb 160 píxels entre lletra i lletra.
  const sizeOf = (font: string) => Number(/(\d+(?:\.\d+)?)px/.exec(font)?.[1] ?? 16)
  const widthAt = (size: number) =>
    glyphs.reduce((sum, g) => sum + ctx.measureText(g).width, 0) + size * em * (glyphs.length - 1)

  // El text espaiat és molt més ample que la cadena d'origen, i una data en català
  // és més llarga que una data al dibuix. Encongeix-lo fins que hi càpiga en
  // lloc de sortir de la targeta.
  let size = sizeOf(ctx.font)
  while (size > 18 && widthAt(size) > maxWidth) {
    size = Math.max(18, Math.round(size * 0.94))
    ctx.font = ctx.font.replace(/(\d+(?:\.\d+)?)px/, `${String(size)}px`)
  }

  const spacing = size * em
  let cursor = x
  for (const glyph of glyphs) {
    ctx.fillText(glyph, cursor, y)
    cursor += ctx.measureText(glyph).width + spacing
  }
}

/**
 * Text que hi cap, cosa que els dibuixos mai no havien hagut de vigilar.
 *
 * «Benvinguda 25/26» a 172px hi cap. «Festa Major de Primavera del
 * TecnoCampus» no, i tampoc el nom complet de l'associació a 38px. I un canvas
 * no fa salts de línia, ni talla, ni avisa: dibuixa directament fora de la
 * vora, que en una story és un títol amb les darreres lletres que falten.
 *
 * Així que la mida baixa fins que la línia més llarga hi cap i no n'hi ha
 * massa. Passos del 6% en lloc d'una cerca binària: una dotzena de
 * `measureText` sobre una cadena no és res, i el bucle és més fàcil d'assegurar.
 */
function fitLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  font: (size: number) => string,
  from: number,
  to: number,
  maxLines: number,
): { readonly size: number; readonly lines: readonly string[] } {
  let size = from
  let lines: string[] = []
  while (size > to) {
    ctx.font = font(size)
    lines = wrap(ctx, text, maxWidth)
    const widest = Math.max(...lines.map((l) => ctx.measureText(l).width))
    if (lines.length <= maxLines && widest <= maxWidth) break
    size = Math.max(to, Math.round(size * 0.94))
  }
  ctx.font = font(size)
  if (lines.length === 0) lines = wrap(ctx, text, maxWidth)
  return { size, lines }
}

/** Una línia, encongida fins que hi cap. Per als noms d'una sola línia. */
function fitOne(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  font: (size: number) => string,
  from: number,
  to: number,
): number {
  let size = from
  ctx.font = font(size)
  while (size > to && ctx.measureText(text).width > maxWidth) {
    size = Math.max(to, Math.round(size * 0.94))
    ctx.font = font(size)
  }
  return size
}

/**
 * Text de títol amb salts de línia, dibuixat cap amunt des d'una línia de base.
 *
 * Cap amunt perquè cada titular dels dibuixos està ancorat a la part inferior
 * del seu bloc: un títol de dues línies ha de créixer cap a l'espai de dalt,
 * en lloc d'empènyer els fets de sota fora de la targeta.
 */
function wrapUp(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  bottom: number,
  maxWidth: number,
  lineHeight: number,
): void {
  const words = text.split(/\s+/).filter((w) => w !== '')
  const lines: string[] = []
  let line = ''
  for (const word of words) {
    const candidate = line === '' ? word : `${line} ${word}`
    if (ctx.measureText(candidate).width > maxWidth && line !== '') {
      lines.push(line)
      line = word
    } else {
      line = candidate
    }
  }
  if (line !== '') lines.push(line)

  let y = bottom - (lines.length - 1) * lineHeight
  for (const each of lines) {
    ctx.fillText(each, x, y)
    y += lineHeight
  }
}

/** Una píndola plena amb text a dins, mesurada segons el seu propi text. */
function chip(ctx: CanvasRenderingContext2D, p: Palette, text: string, x: number, y: number): void {
  ctx.font = `800 40px ${BODY}`
  const w = ctx.measureText(text).width + 60
  ctx.fillStyle = p.brand
  ctx.fillRect(x, y, w, 84)
  ctx.fillStyle = p.onBrand
  ctx.fillText(text, x + 30, y + 56)
}

// ── les quatre targetes ─────────────────────────────────────────────────

function drawCheckin(ctx: CanvasRenderingContext2D, p: Palette, card: CheckinCard): void {
  cover(ctx, card.photo, 0, 0, CARD_W, CARD_H)
  if (card.photo !== null) {
    scrim(ctx, 0, CARD_H, [
      [0, p.fade(p.bgDeep, 0.84)],
      [0.14, p.fade(p.bgDeep, 0.84)],
      [0.34, p.fade(p.bg, 0.12)],
      [0.74, p.fade(p.bg, 0.82)],
      [1, p.fade(p.bgDeep, 0.97)],
    ])
  }

  tick(ctx, p, 190)
  ctx.textAlign = 'left'
  ctx.fillStyle = p.brandBright
  ctx.font = `800 36px ${BODY}`
  tracked(ctx, card.when, 80, 262, 0.2)

  ctx.fillStyle = p.fg
  const head = fitLines(
    ctx,
    card.headline.toUpperCase(),
    CARD_W - 160,
    (size) => `700 ${String(size)}px ${DISPLAY}`,
    208,
    96,
    3,
  )
  wrapUp(ctx, card.headline.toUpperCase(), 80, CARD_H - 470, CARD_W - 160, head.size * 0.82)

  // fitOne deixa ctx.font a la mida a què ha arribat, que és el que cal aquí: el
  // valor de retorn només serveix quan s'ha de mesurar contra ell.
  ctx.fillStyle = p.secondary
  fitOne(ctx, card.what, CARD_W - 160, (size) => `700 ${String(size)}px ${BODY}`, 60, 34)
  ctx.fillText(card.what, 80, CARD_H - 470 + 104, CARD_W - 160)

  if (card.count !== null) chip(ctx, p, card.count, 80, CARD_H - 470 + 138)

  signature(ctx, p)
}

function drawRanking(ctx: CanvasRenderingContext2D, p: Palette, card: RankingCard): void {
  cover(ctx, card.photo, 0, 0, CARD_W, 640)
  if (card.photo !== null) {
    scrim(ctx, 0, 640, [
      [0, p.fade(p.bgDeep, 0.84)],
      [0.35, p.fade(p.bgDeep, 0.84)],
      [0.65, p.fade(p.bg, 0.2)],
      [1, p.bg],
    ])
  }

  tick(ctx, p, 150)
  ctx.textAlign = 'left'
  ctx.fillStyle = p.brandBright
  ctx.font = `800 36px ${BODY}`
  tracked(ctx, card.eyebrow, 80, 222, 0.2)

  // Sense fotografia, els 640 píxels de dalt són un rectangle buit, així que tot
  // el bloc puja a dins. Els dibuixos tenen una versió de cada targeta sense
  // imatge, i això és el que vol dir aquí.
  const top = card.photo === null ? 340 : 690

  ctx.fillStyle = p.brandNumber
  ctx.font = `700 330px ${DISPLAY}`
  ctx.fillText(card.delta, 80, top + 250)
  const deltaWidth = ctx.measureText(card.delta).width

  ctx.fillStyle = p.muted
  ctx.font = `800 46px ${BODY}`
  tracked(ctx, card.deltaLabel, 120 + deltaWidth, top + 78, 0.14, CARD_W - 200 - deltaWidth)
  ctx.fillStyle = p.fg
  fitOne(
    ctx,
    card.deltaSub,
    CARD_W - 200 - deltaWidth,
    (size) => `700 ${String(size)}px ${BODY}`,
    54,
    32,
  )
  ctx.fillText(card.deltaSub, 120 + deltaWidth, top + 152)

  // El moviment en si: ratllat, després una fletxa, després on ets ara.
  const row = top + 420
  ctx.fillStyle = p.dim
  ctx.font = `700 96px ${DISPLAY}`
  ctx.fillText(card.from, 80, row)
  const fromWidth = ctx.measureText(card.from).width
  // Travessat pel mig dels números, a un terç de la mida per sobre de la
  // línia de base.
  ctx.fillRect(80, row - 96 * 0.33, fromWidth, 6)

  let x = 80 + fromWidth + 30
  ctx.font = `800 74px ${BODY}`
  ctx.fillText('→', x, row)
  x += ctx.measureText('→').width + 30

  ctx.fillStyle = p.fg
  ctx.font = `700 150px ${DISPLAY}`
  ctx.fillText(card.to, x, row)
  x += ctx.measureText(card.to).width + 30

  ctx.fillStyle = p.muted
  ctx.font = `700 44px ${BODY}`
  ctx.fillText(card.outOf, x, row)

  // Dos panells, separats per una línia fina, i el de la dreta omplert quan hi ha
  // un segon fet que valgui la pena omplir-lo.
  const panelY = CARD_H - 430 - 200
  const both = card.extra !== null && card.extraLabel !== null
  const width = both ? (CARD_W - 160 - 2) / 2 : CARD_W - 160
  ctx.fillStyle = p.rule
  ctx.fillRect(80, panelY, CARD_W - 160, 200)
  panel(ctx, p, 80, panelY, width, 200, card.points, card.pointsLabel, false)
  // Un sol fet ocupa tota la franja en lloc de deixar una meitat buida. El dibuix
  // en té dos perquè tenia un segon fet; una caixa buida al costat d'una de plena
  // sembla que no ha carregat.
  if (both && card.extra !== null && card.extraLabel !== null) {
    panel(ctx, p, 82 + width, panelY, width, 200, card.extra, card.extraLabel, true)
  }

  signature(ctx, p)
}

function drawRecap(ctx: CanvasRenderingContext2D, p: Palette, card: RecapCard): void {
  cover(ctx, card.photo, 0, 0, CARD_W, CARD_H)
  if (card.photo !== null) {
    scrim(ctx, 0, CARD_H, [
      [0, p.fade(p.bgDeep, 0.86)],
      [0.42, p.fade(p.bgDeep, 0.84)],
      [0.52, p.fade(p.bg, 0.42)],
      [0.66, p.fade(p.bg, 0.88)],
      [1, p.bgDeep],
    ])
  }

  tick(ctx, p, 190)
  ctx.textAlign = 'left'
  ctx.fillStyle = p.brandBright
  ctx.font = `800 36px ${BODY}`
  tracked(ctx, card.eyebrow, 80, 262, 0.2)

  ctx.fillStyle = p.fg
  const head = fitLines(
    ctx,
    card.headline.toUpperCase(),
    CARD_W - 160,
    (size) => `700 ${String(size)}px ${DISPLAY}`,
    172,
    80,
    3,
  )
  let y = 302 + head.size * 0.82
  for (const line of head.lines) {
    ctx.fillText(line, 80, y)
    y += head.size * 0.82
  }

  // La franja d'estadístiques: columnes iguals, separades per una línia fina, i
  // l'última omplerta.
  const stats = card.stats.slice(0, 3)
  if (stats.length > 0) {
    const stripY = CARD_H - 430 - 240
    const gap = 2
    const width = (CARD_W - 160 - gap * (stats.length - 1)) / stats.length
    ctx.fillStyle = p.rule
    ctx.fillRect(80, stripY, CARD_W - 160, 240)
    stats.forEach((stat, index) => {
      panel(
        ctx,
        p,
        80 + index * (width + gap),
        stripY,
        width,
        240,
        stat.value,
        stat.label,
        index === stats.length - 1,
      )
    })

    if (card.footnote !== null) {
      ctx.fillStyle = p.secondary
      const note = fitLines(
        ctx,
        card.footnote,
        CARD_W - 160,
        (size) => `700 ${String(size)}px ${BODY}`,
        52,
        34,
        3,
      )
      let noteY = stripY + 240 + note.size + 26
      for (const line of note.lines) {
        ctx.fillText(line, 80, noteY)
        noteY += note.size * 1.27
      }
    }
  }

  signature(ctx, p)
}

function drawDiptych(ctx: CanvasRenderingContext2D, p: Palette, card: DiptychCard): void {
  const half = 806
  drawHalf(ctx, p, card.entry, 0, half, card.entryLabel, card.entryTime, 150)
  ctx.fillStyle = p.brand
  ctx.fillRect(0, half, CARD_W, 8)
  drawHalf(ctx, p, card.exit, half + 8, half, card.exitLabel, card.exitTime, 130)

  // El peu: la marca i la nit a l'esquerra, i quant ha durat a la dreta, sobre
  // una banda sòlida perquè mai no caigui sobre una fotografia.
  const footY = CARD_H - 300
  ctx.fillStyle = p.bgDeep
  ctx.fillRect(0, footY, CARD_W, 300)

  // La insígnia de la dreta ocupa el seu propi espai, així que el títol té menys
  // que l'amplada total on viure.
  const room = CARD_W - 202 - 80 - (card.badge === null ? 0 : 280)
  ctx.textAlign = 'left'
  ctx.fillStyle = p.fg
  ctx.font = `800 ${String(fitOne(ctx, card.title, room, (s) => `800 ${String(s)}px ${BODY}`, 38, 22))}px ${BODY}`
  ctx.fillText(card.title, 202, footY + 144, room)
  ctx.fillStyle = p.secondary
  ctx.font = `600 ${String(fitOne(ctx, card.subtitle, room, (s) => `600 ${String(s)}px ${BODY}`, 32, 20))}px ${BODY}`
  ctx.fillText(card.subtitle, 202, footY + 190, room)

  if (card.badge !== null) {
    ctx.textAlign = 'right'
    ctx.fillStyle = p.brandNumber
    ctx.font = `700 62px ${DISPLAY}`
    ctx.fillText(card.badge, CARD_W - 80, footY + 172)
    ctx.textAlign = 'left'
  }
}

function drawHalf(
  ctx: CanvasRenderingContext2D,
  p: Palette,
  image: CardImage,
  y: number,
  h: number,
  label: string,
  time: string,
  labelTop: number,
): void {
  cover(ctx, image, 0, y, CARD_W, h)
  if (image === null) {
    // Sense fotografia, sense fingir: el panell és pla i l'hora sosté la meitat tot
    // sol. Els dibuixos tenen aquest cas per a la meitat d'entrada, i és el comú:
    // la càmera de la porta està apagada per defecte.
    ctx.fillStyle = p.bg
    ctx.fillRect(0, y, CARD_W, h)
  } else {
    scrim(ctx, y, h, [
      [0, p.fade(p.bgDeep, 0.84)],
      [0.35, p.fade(p.bgDeep, 0.84)],
      [0.6, p.fade(p.bg, 0.05)],
      [1, p.fade(p.bgDeep, 0.5)],
    ])
  }

  ctx.textAlign = 'left'
  ctx.fillStyle = p.brandBright
  ctx.font = `800 34px ${BODY}`
  tracked(ctx, label, 60, y + labelTop, 0.2)

  ctx.fillStyle = p.fg
  ctx.font = `700 132px ${DISPLAY}`
  ctx.fillText(time, 60, y + labelTop + 130)
}

/** Una cel·la d'estadístiques: un número gran sobre una etiqueta espaiada. */
function panel(
  ctx: CanvasRenderingContext2D,
  p: Palette,
  x: number,
  y: number,
  w: number,
  h: number,
  value: string,
  label: string,
  filled: boolean,
): void {
  // Una ombra sota la targeta, no la targeta mateixa: els dibuixos les posen a
  // 0,14 sobre un fons de 0,15, i un panell del mateix color que el que hi ha
  // darrere no és un panell, és text solt.
  ctx.fillStyle = filled ? p.brand : p.panel
  ctx.fillRect(x, y, w, h)

  const size = h >= 240 ? 104 : 92
  ctx.textAlign = 'left'
  ctx.fillStyle = filled ? p.onBrand : p.fg
  ctx.font = `700 ${String(size)}px ${DISPLAY}`
  ctx.fillText(value, x + 34, y + 40 + size * 0.78)

  ctx.fillStyle = filled ? p.onBrand : p.muted
  ctx.font = `800 ${String(h >= 240 ? 26 : 30)}px ${BODY}`
  tracked(ctx, label, x + 34, y + h - 46, 0.12, w - 68)
}

/** Wrapped lines, top-down. */
function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(/\s+/).filter((w) => w !== '')
  const lines: string[] = []
  let line = ''
  for (const word of words) {
    const candidate = line === '' ? word : `${line} ${word}`
    if (ctx.measureText(candidate).width > maxWidth && line !== '') {
      lines.push(line)
      line = word
    } else {
      line = candidate
    }
  }
  if (line !== '') lines.push(line)
  return lines
}
