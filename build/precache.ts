/**
 * La precache és l'entrada, els trossos dels socis, la porta i tot el que importen. La porta hi ha
 * de ser encara que pesi: és atòmica amb cada versió i ha d'obrir sense xarxa. La resta es desa
 * quan es demana (regles `CacheFirst` de `vite.config.ts`).
 */

/** Prou de la sortida de rolldown per recórrer el graf. */
export type BundleItem =
  | {
      readonly type: 'chunk'
      readonly fileName: string
      readonly isEntry: boolean
      readonly imports: readonly string[]
      readonly moduleIds: readonly string[]
      readonly viteMetadata?: { readonly importedCss: ReadonlySet<string> } | undefined
    }
  | { readonly type: 'asset'; readonly fileName: string }

type Chunk = Extract<BundleItem, { type: 'chunk' }>

/** La zona de junta: les seves pantalles, la porta, Leaflet i el lector de QR amb el wasm. */
const JUNTA_ZONE = [
  /\/src\/features\/junta\//,
  /\/src\/features\/door\//,
  /\/node_modules\/leaflet\//,
  /\/node_modules\/barcode-detector\//,
  /\/node_modules\/zxing-wasm\//,
]

/** La part de la zona que s'ha d'obrir sense xarxa, i el camí per arribar-hi. */
const DOOR = [
  /\/src\/features\/door\//,
  /\/node_modules\/barcode-detector\//,
  /\/node_modules\/zxing-wasm\//,
  /\/src\/features\/junta\/GimcanaValidateScreen\.tsx$/,
  /\/src\/features\/junta\/JuntaHome\.tsx$/,
  // El marc de la zona: la porta el necessita encara que el camí no sigui de la junta.
  /\/src\/features\/shell\/JuntaLayout\.tsx$/,
]

/**
 * Pantalles de soci que sense xarxa no fan res. Les dades de viatger no es guarden mai al mòbil
 * (migració 90). Cada excepció es decideix pantalla per pantalla.
 */
const ONLINE_ONLY = [
  /\/src\/features\/event\/ViatgerScreen\.tsx$/,
  /\/src\/features\/event\/paisos\.ts$/,
  /\/src\/features\/event\/useAskBeforeLeaving\.ts$/,
]

const normal = (id: string) => id.replaceAll('\\', '/')

export function isJuntaModule(id: string): boolean {
  return JUNTA_ZONE.some((zone) => zone.test(normal(id)))
}

export function isDoorModule(id: string): boolean {
  return DOOR.some((door) => door.test(normal(id)))
}

export function isOnlineOnlyModule(id: string): boolean {
  return ONLINE_ONLY.some((screen) => screen.test(normal(id)))
}

/** Un fitxer d'idioma o una de les seves dues parts (`build/localeSplit.ts`). */
export function isLocaleModule(id: string): boolean {
  return /\/src\/i18n\/locales\/[^/]+\.json(?:\?[\w&=]*)?$/.test(normal(id))
}

/** Els que comencen per `\0` són mòduls virtuals de rolldown i Vite. */
const realModules = (chunk: Chunk) => chunk.moduleIds.filter((id) => !id.startsWith('\0'))

const onlyOf = (chunk: Chunk, belongs: (id: string) => boolean) => {
  const real = realModules(chunk)
  return real.length > 0 && real.every(belongs)
}

export function isJuntaOnly(chunk: Chunk): boolean {
  return onlyOf(chunk, isJuntaModule)
}

/** Un tros que barreja codi d'un altre soci es queda. */
export function isOnlineOnly(chunk: Chunk): boolean {
  return (
    realModules(chunk).some(isOnlineOnlyModule) &&
    onlyOf(chunk, (id) => isOnlineOnlyModule(id) || isJuntaModule(id))
  )
}

/** Si un tros és només un idioma, que és com surt un `import()` d'un JSON. */
export function isLocaleOnly(chunk: Chunk): boolean {
  return onlyOf(chunk, isLocaleModule)
}

/** Els fitxers que arrosseguen `roots`: ells i el que importen, fins al final. */
export function closure(
  bundle: Readonly<Record<string, BundleItem>>,
  roots: Iterable<string>,
): Set<string> {
  const seen = new Set<string>()
  const pending = [...roots]
  for (let file = pending.pop(); file !== undefined; file = pending.pop()) {
    if (seen.has(file)) continue
    seen.add(file)
    const item = bundle[file]
    if (item?.type !== 'chunk') continue
    pending.push(...item.imports)
    for (const css of item.viteMetadata?.importedCss ?? []) seen.add(css)
  }
  return seen
}

const chunksOf = (bundle: Readonly<Record<string, BundleItem>>) =>
  Object.values(bundle).filter((item): item is Chunk => item.type === 'chunk')

/** El que es carrega sense cap `import()`: l'entrada i tot el que importa. */
export function staticClosure(bundle: Readonly<Record<string, BundleItem>>): Set<string> {
  return closure(
    bundle,
    chunksOf(bundle)
      .filter((chunk) => chunk.isEntry)
      .map((chunk) => chunk.fileName),
  )
}

/** El que es queda a la precache, d'entre els trossos i els seus fulls d'estil. */
export function keptFiles(bundle: Readonly<Record<string, BundleItem>>): Set<string> {
  const roots = chunksOf(bundle)
    .filter(
      (chunk) =>
        chunk.isEntry ||
        chunk.moduleIds.some(isDoorModule) ||
        !(isJuntaOnly(chunk) || isLocaleOnly(chunk) || isOnlineOnly(chunk)),
    )
    .map((chunk) => chunk.fileName)
  return closure(bundle, roots)
}

/** Els fitxers que no han d'anar a la precache. */
export function leftOutFiles(bundle: Readonly<Record<string, BundleItem>>): Set<string> {
  const kept = keptFiles(bundle)
  const out = new Set<string>()
  for (const chunk of chunksOf(bundle)) {
    if (kept.has(chunk.fileName)) continue
    out.add(chunk.fileName)
    for (const css of chunk.viteMetadata?.importedCss ?? []) if (!kept.has(css)) out.add(css)
  }
  return out
}

/**
 * Workbox filtra després de `generateBundle`, quan el connector ja ha deixat el conjunt. Si no hi
 * arribés, la precache només tindria més pes.
 */
export function trimPrecache() {
  let excluded = new Set<string>()
  return {
    plugin: {
      name: 'app-comi:precache',
      apply: 'build' as const,
      generateBundle(_options: unknown, bundle: Record<string, BundleItem>) {
        excluded = leftOutFiles(bundle)
      },
    },
    manifestTransform: <T extends { readonly url: string }>(entries: T[]) => ({
      manifest: entries.filter((entry) => !excluded.has(entry.url)),
      warnings: [] as string[],
    }),
  }
}
