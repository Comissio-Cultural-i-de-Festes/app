// El binari wasm, servit des d'aquest origen i amb el hash del contingut
// que posa el build.
import wasmUrl from 'zxing-wasm/reader/zxing_reader.wasm?url'

/**
 * El descodificador de QR, i per què el wasm és nostre.
 *
 * `barcode-detector` recorre a zxing-wasm allà on falta `BarcodeDetector`,
 * que és a tots els iPhone i, per tant, a totes les portes. Si no ho toquem,
 * zxing baixa el seu binari d'1 MB d'un CDN de jsdelivr la primera vegada que
 * descodifica qualsevol cosa.
 *
 * És la pitjor petició possible en el pitjor moment: un host de tercers, per
 * la wifi morta del local, just quan algú és davant teu amb el telèfon a la
 * mà. A més, un tercer aprendria quan i on celebra les festes aquesta
 * associació.
 *
 * Per això el binari s'envia amb l'app. Deliberadament NO es precarrega —un
 * megabyte per a dos-cents socis que no obriran mai l'escàner—, però una regla
 * CacheFirst el manté per sempre un cop descarregat, i en entrar a l'àrea de la
 * junta s'escalfa abans que ningú s'acosti a la porta (`preload.ts`).
 */

const overrides = {
  locateFile: (path: string, prefix: string) =>
    path.endsWith('.wasm') ? wasmUrl : `${prefix}${path}`,
}

/** La classe del detector, amb el mòdul ja apuntant al nostre propi binari. */
export async function loadDetector() {
  const { BarcodeDetector, prepareZXingModule } = await import('barcode-detector/ponyfill')
  prepareZXingModule({ overrides })
  return BarcodeDetector
}

/**
 * Descarrega el descodificador abans que faci falta.
 *
 * Es crida en entrar a l'àrea de la junta, que passa pel camí cap a la porta
 * i no a la porta mateixa. Els errors són silenciosos: això és una optimització,
 * i l'escàner segueix funcionant (amb senyal) sense ella.
 */
export async function warmDecoder(): Promise<void> {
  try {
    const { prepareZXingModule } = await import('barcode-detector/ponyfill')
    await prepareZXingModule({ overrides, fireImmediately: true })
  } catch {
    // No cal fer res. La porta el descarregarà ella mateixa.
  }
}
