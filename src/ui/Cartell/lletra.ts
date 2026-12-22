/**
 * Un títol que omple el cartell, línia per línia.
 *
 * QUÈ FA. Parteix el títol en línies i diu quant fa cada una, perquè la fulla
 * d'estil la pugui posar a l'amplada justa: `font-size: 100cqw / amplada`. La
 * paraula curta surt enorme i la frase llarga, petita, que és com es compon un
 * cartell de debò i no com es compon una llista.
 *
 * SENSE MESURAR RES. La manera habitual de fer-ho és pintar, llegir la mida i
 * tornar a pintar, i això és un salt a la vista i un `layout` forçat per cartell.
 * L'amplada d'una paraula en una lletra que portem nosaltres no canvia: són els
 * avanços de Barlow Condensed Bold, llegits del fitxer de la font una vegada i
 * escrits aquí. El primer fotograma ja surt bé, i el del servidor també sortiria.
 *
 * Mentre la lletra no ha arribat es veu la de reserva, que a `index.css` va
 * encongida fins a fer el mateix ample.
 */

/** Avanç de cada lletra, en em. Llegit de `barlow-condensed-latin-700-normal`. */
// prettier-ignore
const AVANCOS: Readonly<Record<string, number>> = {
  A: 0.482, B: 0.47, C: 0.464, D: 0.476, E: 0.438, F: 0.421, G: 0.467, H: 0.48, I: 0.23,
  J: 0.452, K: 0.491, L: 0.426, M: 0.548, N: 0.514, O: 0.473, P: 0.465, Q: 0.461, R: 0.471,
  S: 0.444, T: 0.468, U: 0.479, V: 0.488, W: 0.689, X: 0.475, Y: 0.474, Z: 0.412,
  0: 0.453, 1: 0.284, 2: 0.438, 3: 0.436, 4: 0.484, 5: 0.439, 6: 0.44, 7: 0.407, 8: 0.44, 9: 0.435,
  ' ': 0.2, "'": 0.17, '’': 0.188, '·': 0.225, '.': 0.223, ',': 0.211, ':': 0.275, '-': 0.331,
  '+': 0.438, '?': 0.437, '!': 0.279, '%': 0.766, '@': 0.759, '…': 0.709, '#': 0.616, '&': 0.603,
  '"': 0.346, '“': 0.352, '”': 0.352, '‘': 0.188, '«': 0.459, '»': 0.459, '(': 0.311, ')': 0.311,
  '[': 0.345, ']': 0.345, '/': 0.415, '–': 0.38, '—': 0.593, ';': 0.232, '*': 0.361, '€': 0.5,
  '$': 0.444, '=': 0.438, '|': 0.186, '_': 0.421, '¡': 0.279, '¿': 0.437, 'º': 0.295, 'ª': 0.292,
  '°': 0.359, '•': 0.306, '×': 0.399, 'Ø': 0.554, 'Æ': 0.755, 'Œ': 0.691,
}
/** Un signe que no és a la taula ve d'una altra lletra: més val que sobri paper que tallar-lo. */
const DESCONEGUDA = 0.8
/** Un emoji, que també ve d'una altra lletra, i que és un de sol encara que en porti tres. */
const EMOJI = 1.25
const DIBUIX = /[\p{Extended_Pictographic}\p{Regional_Indicator}\u20e3]/u
/** El que enganxa o acoloreix un emoji i no ocupa lloc. */
const RES = /^[\p{Mark}\p{Emoji_Modifier}\u200d]$/u

const sense = (c: string) => c.normalize('NFD').charAt(0)

/** Lletra per lletra, i amb els emojis compostos sencers si el navegador els sap partir. */
function lletres(text: string): Iterable<string> {
  if (!DIBUIX.test(text) || !('Segmenter' in Intl)) return text
  return Array.from(new Intl.Segmenter().segment(text), (s) => s.segment)
}

/** Quant fa una línia, en em, tal com es pintarà: en majúscules. */
export function ample(text: string): number {
  let total = 0
  for (const c of lletres(text.toUpperCase())) {
    total +=
      AVANCOS[c] ?? (DIBUIX.test(c) ? EMOJI : RES.test(c) ? 0 : (AVANCOS[sense(c)] ?? DESCONEGUDA))
  }
  return total
}

export interface Linia {
  readonly text: string
  /** L'amplada en em: `100cqw / em` és la mida que l'omple. */
  readonly em: number
  /** Porta un accent o un emoji i li cal una mica més d'aire a dalt. */
  readonly accent: boolean
}

/** Cap línia més gran que això, en part de l'amplada: «Quiz» sol no ha de fer dos pams. */
export const TOPALL = 0.62
/** El que ocupa cada línia respecte de la seva mida, amb l'aire de sota. */
const INTERLINIA = 0.82
/** Per sobre d'això, provar tots els talls deixa de ser gratis. */
const MOTS = 11

/** Ajunta els mots més curts fins que en queden prou pocs per provar-los tots. */
function agrupa(mots: readonly string[]): string[] {
  const out = [...mots]
  while (out.length > MOTS) {
    let at = 0
    for (let i = 1; i < out.length - 1; i++) {
      if (
        ample(`${out[i] ?? ''}${out[i + 1] ?? ''}`) < ample(`${out[at] ?? ''}${out[at + 1] ?? ''}`)
      )
        at = i
    }
    out.splice(at, 2, `${out[at] ?? ''} ${out[at + 1] ?? ''}`)
  }
  return out
}

/**
 * Els talls que fan el bloc més semblant a l'alçada demanada.
 *
 * Es proven tots, que amb onze mots són mil, i es queda el més bo de tres coses:
 * acostar-se a `alt` —l'alçada volguda, en part de l'amplada—, no passar-se'n,
 * que compta molt més, i que la línia gran no deixi la petita en no res.
 */
export function parteix(titol: string, alt = 0.95, maxim = 4): Linia[] {
  const mots = agrupa(titol.trim().split(/\s+/))
  const talls = mots.length - 1
  let millor: { cost: number; linies: string[] } | null = null

  for (let mascara = 0; mascara < 1 << talls; mascara++) {
    const linies: string[] = [mots[0] ?? '']
    for (let i = 0; i < talls; i++) {
      const mot = mots[i + 1] ?? ''
      if (((mascara >> i) & 1) === 1) linies.push(mot)
      else linies[linies.length - 1] = `${linies[linies.length - 1] ?? ''} ${mot}`
    }
    if (linies.length > maxim) continue

    const mides = linies.map((l) => Math.min(1 / ample(l), TOPALL))
    const alcada = mides.reduce((s, m) => s + m * INTERLINIA, 0)
    const contrast = Math.max(...mides) / Math.min(...mides) - 1
    const cost =
      Math.abs(alcada - alt) * 1.6 + contrast * 0.32 + (alcada > alt ? (alcada - alt) * 4 : 0)
    if (millor === null || cost < millor.cost) millor = { cost, linies }
  }

  return (millor?.linies ?? [titol]).map((text) => ({
    text,
    em: Number(ample(text).toFixed(3)),
    accent: /[À-Ý]/.test(text.toUpperCase()) || DIBUIX.test(text),
  }))
}
