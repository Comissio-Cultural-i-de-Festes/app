/**
 * Compila el CSS de Tailwind de l'app en l'únic full d'estils que lliura
 * design-sync (`cfg.cssEntry`).
 *
 * Per què existeix: `src/styles/index.css` és codi font de Tailwind. L'app el
 * compila amb @tailwindcss/vite en el build, però design-sync necessita un
 * full d'estils acabat, perquè un disseny renderitzat a l'eina allotjada només
 * rep el tancament compilat de `styles.css`; allà no s'executa cap bundler.
 *
 * Per què la safelist: Tailwind només emet una utilitat si ha vist la classe
 * escrita en algun lloc. Escanejar src/ dona, per tant, exactament les classes
 * actuals de l'app i res més. Per als components està bé, però una pantalla
 * NOVA composta amb ells en un altre lloc escriuria `gap-7` o `bg-surface-4`,
 * no tindria cap regla i sortiria sense estil. Per això la safelist següent
 * emet tot el vocabulari amb tokens (cada color, mida, radi i tipografia que
 * defineix el tema, creuats amb les utilitats que els fan servir) més les
 * utilitats estructurals que necessita qualsevol maquetació. Es DERIVA de
 * theme.css, de manera que afegir un token al tema afegeix aquí les seves
 * utilitats en el següent build, en lloc de deixar un forat en silenci.
 *
 * Ús: node .design-sync/build-css.mjs
 */
import { execFileSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = join(HERE, '..')
const OUT = join(HERE, '.cache', 'ds.css')

/** Cada clau `--<namespace>-<name>` que declara el tema, agrupada per espai de noms. */
function themeKeys() {
  const css = readFileSync(join(ROOT, 'src', 'styles', 'theme.css'), 'utf8')
  const groups = { color: [], text: [], radius: [], font: [], shadow: [] }
  for (const [, ns, name] of css.matchAll(
    /^\s*--(color|text|radius|font|shadow)-([a-z0-9-]+):/gm,
  )) {
    groups[ns].push(name)
  }
  return groups
}

/** L'escala numèrica de Tailwind, sobre el pas de 2px de `--spacing` d'aquest tema. */
const STEPS = [
  0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 32, 36, 40, 44, 48, 56, 64,
]

const SPACING_PREFIXES = [
  'p',
  'px',
  'py',
  'pt',
  'pr',
  'pb',
  'pl',
  'm',
  'mx',
  'my',
  'mt',
  'mr',
  'mb',
  'ml',
  'gap',
  'gap-x',
  'gap-y',
  'space-x',
  'space-y',
  'w',
  'h',
  'size',
  'min-w',
  'min-h',
  'max-w',
  'max-h',
  'top',
  'right',
  'bottom',
  'left',
  'inset',
  'inset-x',
  'inset-y',
]

const COLOR_PREFIXES = [
  'bg',
  'text',
  'border',
  'border-t',
  'border-r',
  'border-b',
  'border-l',
  'fill',
  'stroke',
  'ring',
  'outline',
  'divide',
  'accent',
  'caret',
  'placeholder',
  'from',
  'via',
  'to',
  'decoration',
  'shadow',
]

/**
 * Utilitats estructurals que no porten cap token del tema, però que totes les
 * maquetacions necessiten.
 */
const STRUCTURAL = `
block inline-block inline flex inline-flex grid inline-grid hidden contents flow-root
flex-row flex-row-reverse flex-col flex-col-reverse flex-wrap flex-nowrap flex-1 flex-auto flex-none flex-initial
grow grow-0 shrink shrink-0 basis-0 basis-full basis-auto
items-start items-center items-end items-stretch items-baseline
justify-start justify-center justify-end justify-between justify-around justify-evenly
content-start content-center content-end content-between
self-start self-center self-end self-stretch self-auto
place-items-center place-content-center
grid-cols-1 grid-cols-2 grid-cols-3 grid-cols-4 grid-cols-5 grid-cols-6 grid-cols-7 grid-cols-12
grid-rows-1 grid-rows-2 grid-rows-3 grid-flow-row grid-flow-col
col-span-1 col-span-2 col-span-3 col-span-4 col-span-full row-span-1 row-span-2 row-span-full
static relative absolute fixed sticky
z-0 z-10 z-20 z-30 z-40 z-50 z-auto
w-full w-auto w-fit w-screen w-px h-full h-auto h-fit h-screen h-px size-full size-auto size-px
min-h-full min-h-screen min-w-full max-w-full max-w-none max-w-prose
overflow-auto overflow-hidden overflow-visible overflow-scroll overflow-x-auto overflow-y-auto overflow-x-hidden overflow-y-hidden
object-cover object-contain object-center object-top object-bottom
aspect-square aspect-video aspect-auto
font-thin font-light font-normal font-medium font-semibold font-bold font-extrabold font-black
italic not-italic uppercase lowercase capitalize normal-case
text-left text-center text-right text-justify
underline no-underline line-through
truncate text-nowrap text-wrap text-balance text-pretty break-words break-all
leading-none leading-tight leading-snug leading-normal leading-relaxed leading-loose
tracking-tighter tracking-tight tracking-normal tracking-wide tracking-wider tracking-widest
align-middle align-top align-bottom align-baseline
list-none list-disc list-decimal
border border-0 border-2 border-4 border-8 border-x border-y
border-solid border-dashed border-dotted border-none
rounded rounded-none rounded-full
opacity-0 opacity-10 opacity-20 opacity-30 opacity-40 opacity-50 opacity-60 opacity-70 opacity-75 opacity-80 opacity-90 opacity-100
shadow shadow-none
transition transition-all transition-colors transition-opacity transition-transform transition-none
duration-75 duration-100 duration-150 duration-200 duration-300 duration-500 duration-700
ease-linear ease-in ease-out ease-in-out delay-100 delay-200
scale-95 scale-100 scale-105 rotate-45 rotate-90 rotate-180 -rotate-45 -rotate-90
translate-x-0 translate-y-0 -translate-x-1/2 -translate-y-1/2
cursor-pointer cursor-default cursor-not-allowed pointer-events-none pointer-events-auto
select-none select-text appearance-none resize-none
sr-only not-sr-only
whitespace-nowrap whitespace-pre-line whitespace-normal
backdrop-blur backdrop-blur-sm backdrop-blur-md
mx-auto my-auto ml-auto mr-auto
`

/** Variants que val la pena pregenerar per al vocabulari de dalt. */
const VARIANTS = [
  'hover:',
  'focus:',
  'focus-visible:',
  'active:',
  'disabled:',
  'first:',
  'last:',
  'sm:',
  'md:',
  'lg:',
]

function buildSafelist() {
  const t = themeKeys()
  const out = new Set()

  for (const c of t.color) for (const p of COLOR_PREFIXES) out.add(`${p}-${c}`)
  for (const s of t.text) out.add(`text-${s}`)
  for (const r of t.radius) out.add(`rounded-${r}`)
  for (const f of t.font) out.add(`font-${f}`)
  for (const s of t.shadow) out.add(`shadow-${s}`)
  for (const p of SPACING_PREFIXES) for (const n of STEPS) out.add(`${p}-${n}`)
  for (const w of STRUCTURAL.split(/\s+/)) if (w) out.add(w)

  // Una passada de variants centrada: els estats interactius que fan servir els
  // propis components, sobre les utilitats que més probablement els porten.
  // Creuar cada variant amb cada utilitat multiplicaria el full per deu sense
  // guanyar res.
  const varied = [
    ...t.color.flatMap((c) => [`bg-${c}`, `text-${c}`, `border-${c}`]),
    'opacity-50',
    'opacity-70',
    'underline',
    'no-underline',
    'cursor-not-allowed',
    'scale-95',
    'scale-105',
    'shadow-none',
  ]
  for (const v of VARIANTS) for (const u of varied) out.add(`${v}${u}`)

  return [...out].sort()
}

const safelist = buildSafelist()
writeFileSync(
  join(HERE, 'safelist.txt'),
  '# Generated by build-css.mjs — do not edit. Scanned by tailwind-entry.css.\n' +
    safelist.join('\n') +
    '\n',
)

mkdirSync(dirname(OUT), { recursive: true })
execFileSync(
  process.execPath,
  [
    join(ROOT, '.ds-sync', 'node_modules', '@tailwindcss', 'cli', 'dist', 'index.mjs'),
    '--input',
    join(HERE, 'tailwind-entry.css'),
    '--output',
    OUT,
    '--cwd',
    ROOT,
  ],
  { stdio: 'inherit' },
)

/**
 * Deixa els fitxers de tipografia al costat del CSS compilat.
 *
 * Tailwind incrusta les dues fulles de @fontsource però NO reescriu les
 * referències `url(./files/…)`, de manera que el full compilat apunta a un
 * directori `files/` al seu costat. design-sync resol les urls de @font-face
 * relatives a la fulla i copia el que troba a `fonts/` del bundle; per tant, els
 * fitxers han d'existir de debò, o cada disseny es renderitzarà amb una tipografia
 * de reserva.
 */
const FONT_PKGS = [
  join(ROOT, 'node_modules', '@fontsource-variable', 'inter', 'files'),
  join(ROOT, 'node_modules', '@fontsource', 'barlow-condensed', 'files'),
]
const filesDir = join(dirname(OUT), 'files')
mkdirSync(filesDir, { recursive: true })
const compiled = readFileSync(OUT, 'utf8').replaceAll(
  '@fontsource-variable/inter/files/',
  './files/',
)
writeFileSync(OUT, compiled)
const wanted = [
  ...new Set([...compiled.matchAll(/url\(['"]?\.\/files\/([^'")]+)['"]?\)/g)].map((m) => m[1])),
]
let copied = 0
for (const name of wanted) {
  const src = FONT_PKGS.map((d) => join(d, name)).find((p) => existsSync(p))
  if (!src) {
    console.error(`  ! font: ${name} not found in @fontsource packages`)
    continue
  }
  copyFileSync(src, join(filesDir, name))
  copied++
}

// El preview bundler no interpreta les importacions SVG inline de Vite.
const svg = readFileSync(join(ROOT, 'src/config/Comi-crema.svg'))
writeFileSync(
  join(dirname(OUT), 'logo.ts'),
  "export default 'data:image/svg+xml;base64," + svg.toString('base64') + "'\n",
)
console.error(copied + '/' + wanted.length + ' font files copied')
