import { readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import {
  ESTAT_AVIS_PRESENTATION,
  SCAN_PRESENTATION,
  type CheckInStatus,
  type StateTone,
  toneVar,
} from './states'
import { type Theme, oklchOf } from './themes'

const tokens = readFileSync('src/styles/tokens.css', 'utf8')

const entries = Object.entries(SCAN_PRESENTATION) as [
  CheckInStatus,
  (typeof SCAN_PRESENTATION)[CheckInStatus],
][]
const tones = [...new Set(entries.map(([, p]) => p.tone))]

// Els dos temes, totes les regles. De dia els estats són tintes i de nit
// són llums, i seria fàcil encertar-ne un i oblidar-se de l'altre.
describe.each<Theme>(['dia', 'nit'])('state colours, %s', (theme) => {
  const hueOf = (token: string): number => oklchOf(tokens, theme, token).h
  const lightnessOf = (token: string): number => oklchOf(tokens, theme, token).l

  /** El to és un cercle. 350 i 10 estan a vint graus de distància, no a trescents. */
  function hueGap(a: string, b: string): number {
    const raw = Math.abs(hueOf(a) - hueOf(b)) % 360
    return raw > 180 ? 360 - raw : raw
  }

  const BRAND_HUE = hueOf('brand')

  describe('scanner states', () => {
    it('never uses the brand colour for an outcome', () => {
      // El vermell de l'associació és la seva identitat. Si també volgués dir
      // «rebutjat», l'escàner seria ambigu just quan cal llegir-lo a l'instant.
      const brandish = tones.filter((tone) => Math.abs(hueOf(tone) - BRAND_HUE) < 20)
      expect(
        brandish,
        `these state tones sit within 20 degrees of the brand hue (${String(BRAND_HUE)}): ${brandish.join(', ')}`,
      ).toEqual([])
    })

    it('keeps every state tone clear of every other one', () => {
      // Dos tons càlids amb poca lluminositat es llegeixen com el mateix color.
      // 40 graus és la distància que aguanta una pantalla atenuada: error (48)
      // a avís (90) són 42.
      for (const a of tones) {
        for (const b of tones) {
          if (a >= b) continue
          const gap = hueGap(a, b)
          expect(
            gap,
            `--ds-${a} and --ds-${b} are only ${String(gap)} degrees apart`,
          ).toBeGreaterThan(40)
        }
      }
    })

    // Text vermell que no és un estat, a les mateixes pantalles on hi ha text
    // vermell que sí que ho és.
    const BRAND_TEXT = ['brand-accent', 'brand-label', 'brand-icon', 'link'] as const

    it('keeps a state tone from reading as an ordinary red label', () => {
      // El to no n'hi ha prou. `error` estava a 23 graus de `--ds-brand-accent` i
      // a menys de 0,02 de la seva lluminositat; en escala de grisos, això és
      // 1,13:1. L'etiqueta de dalt del veredicte de l'escàner i el veredicte
      // mateix eren el mateix color per a qui no separa els tons càlids. Girar
      // el to no ajuda amb la mateixa lluminositat; separar la lluminositat, sí.
      for (const tone of tones) {
        for (const brandish of BRAND_TEXT) {
          // Un dels dos ha de complir. Una bona distància de to n'hi ha prou tota sola
          // (el «no és dels nostres» violeta mai no es confon amb una etiqueta
          // vermella), però dos tons càlids amb la mateixa lluminositat són el
          // mateix color en una pantalla atenuada, i aquí és la lluminositat la
          // que ha de fer la feina.
          const light = Math.abs(lightnessOf(tone) - lightnessOf(brandish))
          const hue = hueGap(tone, brandish)
          expect(
            light > 0.055 || hue >= 60,
            `--ds-${tone} and --ds-${brandish} are ${light.toFixed(3)} apart in lightness ` +
              `and ${hue.toFixed(0)} degrees apart in hue: too close on both`,
          ).toBe(true)
        }
      }
    })

    it('keeps paid and pending apart in lightness as well as in hue', () => {
      // Aquestes dues són les files d'una mateixa llista. Estaven a 59 graus de
      // distància i tenien la MATEIXA luminància relativa (1,000:1), així que
      // la llista es llegia bé en color i en blanc en escala de grisos.
      const gap = Math.abs(lightnessOf('success') - lightnessOf('warning-deep'))
      expect(gap, `success and warning-deep are ${gap.toFixed(3)} apart`).toBeGreaterThan(0.055)
    })

    it('gives every outcome its own icon, because the icon is the real signal', () => {
      const icons = entries.map(([, p]) => p.icon)
      const dupes = icons.filter((icon, i) => icons.indexOf(icon) !== i)
      expect(dupes, `icons reused across outcomes: ${dupes.join(', ')}`).toEqual([])
    })

    it('distinguishes the two walk-in outcomes', () => {
      // Qui arriba sense inscripció a un esdeveniment gratuït i sense límit,
      // simplement entra. Qui arriba sense inscripció a un esdeveniment amb
      // places o amb preu també entra (bloquejar una porta és pitjor que una
      // fila per quadrar més tard), però la junta ha de veure que no s'ha
      // apuntat ni ha pagat, així que és ambre i vibra diferent.
      const free = SCAN_PRESENTATION.ok_walkin
      const review = SCAN_PRESENTATION.ok_walkin_review

      expect(free.admitted).toBe(true)
      expect(review.admitted).toBe(true)

      expect(free.tone).toBe<StateTone>('success')
      expect(review.tone).toBe<StateTone>('warning')

      expect(review.icon).not.toBe(free.icon)
      expect(review.haptic).not.toEqual(free.haptic)
    })

    it('resolves tones to real tokens', () => {
      for (const tone of tones) {
        expect(toneVar(tone)).toBe(`var(--ds-${tone})`)
        expect(tokens).toContain(`--ds-${tone}:`)
      }
    })
  })

  describe('warnings steps', () => {
    const steps = Object.entries(ESTAT_AVIS_PRESENTATION)
    const stepTones = steps.map(([, p]) => p.tone)

    it('never uses the brand colour for a step', () => {
      // Una xip vermella al costat d'un nom es llegiria com «un dels nostres», no
      // com «en risc».
      const brandish = stepTones.filter((tone) => Math.abs(hueOf(tone) - BRAND_HUE) < 20)
      expect(brandish, `steps within 20 degrees of the brand hue: ${brandish.join(', ')}`).toEqual(
        [],
      )
    })

    it('gives each of the four steps its own tone, clear of the others', () => {
      expect(new Set(stepTones).size).toBe(4)
      for (const a of stepTones) {
        for (const b of stepTones) {
          if (a >= b) continue
          expect(hueGap(a, b), `--ds-${a} and --ds-${b}`).toBeGreaterThan(40)
        }
      }
    })

    it('fills only the last step, so it reads as the worst without relying on hue', () => {
      const filled = steps.filter(([, p]) => p.filled).map(([step]) => step)
      expect(filled).toEqual(['expulsio'])
    })

    it('resolves step tones to real tokens', () => {
      for (const tone of stepTones) expect(tokens).toContain(`--ds-${tone}:`)
    })
  })
})
