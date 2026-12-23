import { brand } from '@/config/brand'
import { parteix } from '@/ui/Cartell/lletra'

/** Els cartells de l'app a 1080×1920, per a Stories. Cal esperar les lletres abans de mesurar. */

export const CARD_W = 1080
export const CARD_H = 1920

const DISPLAY = "'Barlow Condensed', sans-serif"
const BODY = "'Inter Variable', sans-serif"
const VORA = 72
const DINS = CARD_W - 2 * VORA
/** La franja del peu, amb la marca. */
const PEU = 236

/** Literals com a `cartell.css`: la targeta és un paper imprès i surt igual en els dos temes. */
const NEGRE = '#1b1412'

interface Tintes {
  readonly vermell: string
  readonly crema: string
}

function tintes(): Tintes {
  const style = getComputedStyle(document.documentElement)
  const read = (name: string, fallback: string) => style.getPropertyValue(name).trim() || fallback
  return {
    vermell: read('--ds-brand-red', '#db0815'),
    crema: read('--ds-text-on-brand', '#fff9ef'),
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
 * Es carrega com a blob i `ImageBitmap`: un `<img>` d'un altre origen contaminaria el
 * canvas. `null` si falla.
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

/** PNG perquè el JPEG embruta el text sobre colors plans. */
export async function drawCard(card: Card): Promise<Blob> {
  const [mark] = await Promise.all([loadLogo(), loadFonts()])

  const canvas = document.createElement('canvas')
  canvas.width = CARD_W
  canvas.height = CARD_H
  const ctx = canvas.getContext('2d')
  if (ctx === null) throw new Error('no_canvas')

  const t = tintes()
  ctx.fillStyle = t.vermell
  ctx.fillRect(0, 0, CARD_W, CARD_H)
  ctx.textBaseline = 'alphabetic'

  if (card.kind === 'checkin') drawCheckin(ctx, t, card)
  else if (card.kind === 'ranking') drawRanking(ctx, t, card)
  else if (card.kind === 'recap') drawRecap(ctx, t, card)
  else drawDiptych(ctx, t, card)

  const nit = card.kind === 'diptych' ? card : null
  peu(ctx, t, mark, nit?.title ?? brand.name, nit?.subtitle ?? brand.tagline, nit?.badge ?? null)

  const blob = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob(resolve, 'image/png')
  })
  if (blob === null) throw new Error('no_blob')
  return blob
}

async function loadFonts(): Promise<void> {
  if (typeof document.fonts === 'undefined') return
  // Una lletra que no carrega dona una targeta amb la de reserva, i no cap targeta.
  await Promise.all(
    [`700 32px ${DISPLAY}`, `600 32px ${BODY}`].map((f) =>
      document.fonts.load(f).catch(() => undefined),
    ),
  )
}

async function loadLogo(): Promise<HTMLImageElement | null> {
  if (brand.logo === null) return null
  const image = new Image()
  // Una bifurcació pot configurar un logotip que no es pugui llegir de nou del canvas.
  image.crossOrigin = 'anonymous'
  image.src = brand.logo.src
  try {
    await image.decode()
    return image
  } catch {
    return null
  }
}

// ── les peces ───────────────────────────────────────────────────────────────

const cartell = (mida: number) => `700 ${String(mida)}px ${DISPLAY}`
const cos = (mida: number) => `600 ${String(mida)}px ${BODY}`

/** La fotografia, cobrint una caixa, retallada des del mig com object-fit. */
function cover(
  ctx: CanvasRenderingContext2D,
  image: CardImage,
  x: number,
  y: number,
  w: number,
  h: number,
): boolean {
  if (image === null || image.width === 0 || image.height === 0) return false
  const scale = Math.max(w / image.width, h / image.height)
  const dw = image.width * scale
  const dh = image.height * scale
  ctx.save()
  ctx.beginPath()
  ctx.rect(x, y, w, h)
  ctx.clip()
  ctx.drawImage(image, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh)
  ctx.restore()
  return true
}

/** La foto a una tinta, com als cartells. Sense `ctx.filter`, que a Safari no hi és. */
function unaTinta(ctx: CanvasRenderingContext2D, image: CardImage, y: number, h: number): void {
  const full = document.createElement('canvas')
  full.width = CARD_W
  full.height = h
  const f = full.getContext('2d')
  if (f === null || !cover(f, image, 0, 0, CARD_W, h)) return
  f.globalCompositeOperation = 'saturation'
  f.fillStyle = '#808080'
  f.fillRect(0, 0, CARD_W, h)
  f.globalCompositeOperation = 'color-dodge'
  f.fillStyle = '#6a6a6a'
  f.fillRect(0, 0, CARD_W, h)
  f.globalCompositeOperation = 'destination-in'
  const entra = f.createLinearGradient(0, 0, 0, h * 0.3)
  entra.addColorStop(0, 'rgb(0 0 0 / 0)')
  entra.addColorStop(1, 'rgb(0 0 0 / 1)')
  f.fillStyle = entra
  f.fillRect(0, 0, CARD_W, h)
  ctx.save()
  ctx.globalCompositeOperation = 'multiply'
  ctx.drawImage(full, 0, y)
  ctx.restore()
}

/** Una línia, encongida fins que hi cap. Torna la mida. */
function encaixa(
  ctx: CanvasRenderingContext2D,
  text: string,
  ample: number,
  font: (mida: number) => string,
  des: number,
  fins: number,
): number {
  let mida = des
  ctx.font = font(mida)
  while (mida > fins && ctx.measureText(text).width > ample) {
    mida = Math.max(fins, Math.round(mida * 0.95))
    ctx.font = font(mida)
  }
  return mida
}

/** La ratlla de dalt d'un cartell, amb una dada a cada costat. Torna on s'acaba. */
function dades(
  ctx: CanvasRenderingContext2D,
  tinta: string,
  y: number,
  esquerra: string,
  dreta = '',
): number {
  ctx.fillStyle = tinta
  ctx.textAlign = 'left'
  const text = esquerra.toUpperCase()
  encaixa(ctx, dreta === '' ? text : `${text}   ${dreta}`, DINS, cartell, 64, 34)
  ctx.fillText(text, VORA, y)
  ctx.textAlign = 'right'
  ctx.fillText(dreta.toUpperCase(), CARD_W - VORA, y)
  ctx.textAlign = 'left'
  ctx.fillRect(VORA, y + 24, DINS, 8)
  return y + 32
}

/** Cada línia, a l'amplada justa. Torna on s'acaba. */
function titol(
  ctx: CanvasRenderingContext2D,
  tinta: string,
  text: string,
  y: number,
  alt: number,
): number {
  // Una mica més alt del que hi cap: val més dues línies encongides que una de petita.
  const linies = parteix(text, (1.35 * alt) / DINS).map((l) => {
    ctx.font = cartell(100)
    const gran = Math.min((100 * DINS) / ctx.measureText(l.text.toUpperCase()).width, 640)
    return { text: l.text.toUpperCase(), gran }
  })
  const total = linies.reduce((suma, l) => suma + l.gran * 0.79, 0)
  const k = Math.min(1, alt / total)
  ctx.fillStyle = tinta
  let base = y
  for (const l of linies) {
    const mida = l.gran * k
    base += mida * 0.79
    ctx.font = cartell(mida)
    ctx.fillText(l.text, VORA, base)
  }
  return base
}

/** Text de lectura en les línies que calgui. Torna on s'acaba. */
function frase(
  ctx: CanvasRenderingContext2D,
  tinta: string,
  text: string,
  y: number,
  mida: number,
): number {
  ctx.fillStyle = tinta
  ctx.font = cos(mida)
  let base = y
  let linia = ''
  const posa = () => {
    base += mida * 1.3
    ctx.fillText(linia, VORA, base)
  }
  for (const mot of text.split(/\s+/)) {
    const prova = linia === '' ? mot : `${linia} ${mot}`
    if (linia !== '' && ctx.measureText(prova).width > DINS) {
      posa()
      linia = mot
    } else linia = prova
  }
  if (linia !== '') posa()
  return base
}

/** Una xifra i què vol dir, com els números de la porta. */
function xifres(
  ctx: CanvasRenderingContext2D,
  tinta: string,
  y: number,
  quines: readonly { readonly value: string; readonly label: string }[],
): void {
  const pas = DINS / quines.length
  ctx.fillStyle = tinta
  ctx.fillRect(VORA, y, DINS, 8)
  quines.forEach(({ value, label }, i) => {
    encaixa(ctx, value, pas - 30, cartell, 190, 80)
    ctx.fillText(value, VORA + i * pas, y + 190)
    encaixa(ctx, label, pas - 30, cos, 40, 24)
    ctx.fillText(label, VORA + i * pas, y + 250)
  })
}

/** El peu negre: la marca i, a la seva dreta, el nom. */
function peu(
  ctx: CanvasRenderingContext2D,
  t: Tintes,
  image: HTMLImageElement | null,
  dalt: string,
  baix: string,
  dreta: string | null,
): void {
  const y = CARD_H - PEU
  ctx.fillStyle = NEGRE
  ctx.fillRect(0, y, CARD_W, PEU)
  const marca = 116
  const mig = y + PEU / 2
  ctx.fillStyle = t.crema
  ctx.textAlign = 'left'
  if (image !== null && brand.logo !== null) {
    // Els marges del SVG compten: s'iguala l'amplada visible.
    const scale = marca / brand.logo.ink
    const w = brand.logo.width * scale
    const h = brand.logo.height * scale
    ctx.drawImage(image, VORA - (w - marca) / 2, mig - h / 2, w, h)
  } else {
    ctx.font = cartell(56)
    ctx.fillText(brand.shortName, VORA, mig + 20, marca)
  }
  const x = VORA + marca + 36
  let lloc = CARD_W - VORA - x
  if (dreta !== null) {
    ctx.textAlign = 'right'
    ctx.font = cartell(84)
    ctx.fillText(dreta, CARD_W - VORA, mig + 30)
    lloc -= ctx.measureText(dreta).width + 30
    ctx.textAlign = 'left'
  }
  encaixa(ctx, dalt, lloc, cos, 40, 24)
  ctx.fillText(dalt, x, mig - 6, lloc)
  encaixa(ctx, baix, lloc, cos, 34, 22)
  ctx.fillText(baix, x, mig + 46, lloc)
}

// ── les quatre targetes ─────────────────────────────────────────────────────

/** Mentre passa, a una tinta, com el cartell de la paret. */
function drawCheckin(ctx: CanvasRenderingContext2D, t: Tintes, card: CheckinCard): void {
  unaTinta(ctx, card.photo, 620, CARD_H - PEU - 620)
  const y = dades(ctx, t.crema, 170, card.when)
  titol(ctx, t.crema, card.headline, y + 56, 760)
  const sota = CARD_H - PEU - (card.count === null ? 70 : 134)
  ctx.fillStyle = t.crema
  encaixa(ctx, card.what.toUpperCase(), DINS, cartell, 84, 44)
  ctx.fillText(card.what.toUpperCase(), VORA, sota)
  if (card.count !== null) {
    encaixa(ctx, card.count, DINS, cos, 44, 28)
    ctx.fillText(card.count, VORA, sota + 66)
  }
}

function drawRanking(ctx: CanvasRenderingContext2D, t: Tintes, card: RankingCard): void {
  unaTinta(ctx, card.photo, 700, CARD_H - PEU - 700)
  let y = dades(ctx, t.crema, 170, card.eyebrow)
  y = titol(ctx, t.crema, card.delta, y + 60, 620)
  ctx.fillStyle = t.crema
  const que = `${card.deltaLabel} ${card.deltaSub}`.toUpperCase()
  encaixa(ctx, que, DINS, cartell, 120, 52)
  ctx.fillText(que, VORA, y + 150)

  // D'on vens, ratllat, i on ets.
  const linia = y + 400
  ctx.font = cartell(150)
  ctx.fillText(card.from, VORA, linia)
  const vella = ctx.measureText(card.from).width
  ctx.fillRect(VORA - 8, linia - 58, vella + 16, 10)
  ctx.font = cartell(240)
  ctx.fillText(card.to, VORA + vella + 60, linia)
  const nova = ctx.measureText(card.to).width
  ctx.font = cos(44)
  ctx.fillText(card.outOf, VORA + vella + nova + 90, linia)

  xifres(ctx, t.crema, CARD_H - PEU - 330, [
    { value: card.points, label: card.pointsLabel },
    ...(card.extra === null || card.extraLabel === null
      ? []
      : [{ value: card.extra, label: card.extraLabel }]),
  ])
}

/** Ja ha passat: la foto en color a dalt, i res a sobre. */
function drawRecap(ctx: CanvasRenderingContext2D, t: Tintes, card: RecapCard): void {
  const foto = cover(ctx, card.photo, 0, 0, CARD_W, 720)
  const stats = card.stats.slice(0, 3)
  const baix = CARD_H - PEU - (stats.length === 0 ? 60 : 330)
  let y = dades(ctx, t.crema, foto ? 830 : 170, card.eyebrow)
  const nota = card.footnote === null ? 0 : 150
  y = titol(ctx, t.crema, card.headline, y + 50, Math.min(foto ? 500 : 900, baix - y - 90 - nota))
  if (card.footnote !== null) frase(ctx, t.crema, card.footnote, y + 24, 44)
  if (stats.length > 0) xifres(ctx, t.crema, baix, stats)
}

function drawDiptych(ctx: CanvasRenderingContext2D, t: Tintes, card: DiptychCard): void {
  const meitat = (CARD_H - PEU - 10) / 2
  half(ctx, t, card.entry, 0, meitat, `${card.entryLabel} ${card.entryTime}`)
  ctx.fillStyle = t.crema
  ctx.fillRect(0, meitat, CARD_W, 10)
  half(ctx, t, card.exit, meitat + 10, meitat, `${card.exitLabel} ${card.exitTime}`)
}

function half(
  ctx: CanvasRenderingContext2D,
  t: Tintes,
  image: CardImage,
  y: number,
  h: number,
  text: string,
): void {
  const foto = cover(ctx, image, 0, y, CARD_W, h)
  const etiqueta = text.toUpperCase()
  if (!foto) {
    titol(ctx, t.crema, etiqueta, y + 90, h - 180)
    return
  }
  const mida = encaixa(ctx, etiqueta, DINS - 60, cartell, 92, 48)
  const w = ctx.measureText(etiqueta).width + 60
  ctx.fillStyle = t.vermell
  ctx.fillRect(0, y + h - mida * 1.5, w + VORA - 30, mida * 1.5)
  ctx.fillStyle = t.crema
  ctx.fillText(etiqueta, VORA, y + h - mida * 0.4)
}
