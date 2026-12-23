// El binari wasm, servit des d'aquest origen i amb el hash del contingut
// que posa el build.
import wasmUrl from 'zxing-wasm/reader/zxing_reader.wasm?url'

/**
 * Wasm propi: per defecte zxing el baixa de jsdelivr a la primera descodificació, amb
 * la wifi del local i avisant un tercer. No es precarrega (1 MB); CacheFirst i
 * `preload.ts`.
 */

const overrides = {
  locateFile: (path: string, prefix: string) =>
    path.endsWith('.wasm') ? wasmUrl : `${prefix}${path}`,
}

let forget: (() => void) | null = null

/** La biblioteca recorda també una baixada fallida, i un reintent la trobaria igual. */
export function forgetDecoder(): void {
  forget?.()
}

/** La classe del detector, amb el mòdul ja apuntant al nostre propi binari. */
export async function loadDetector() {
  const { BarcodeDetector, prepareZXingModule, purgeZXingModule } =
    await import('barcode-detector/ponyfill')
  forget = purgeZXingModule
  prepareZXingModule({ overrides })
  return BarcodeDetector
}

/**
 * Es crida en entrar a la zona junta, abans d'arribar a la porta. Si falla, l'escàner
 * el baixarà ell.
 */
export async function warmDecoder(): Promise<void> {
  try {
    const { prepareZXingModule } = await import('barcode-detector/ponyfill')
    await prepareZXingModule({ overrides, fireImmediately: true })
  } catch {
    // No cal fer res. La porta el descarregarà ella mateixa.
  }
}
