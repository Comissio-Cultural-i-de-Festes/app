// bifurcat de design-sync lib/source-kit.mjs; repo d'app, no una llibreria de
// components: les rutes de src són carpetes de funcionalitat, així que l'agrupació
// surt de la frontmatter `category` de .design-sync/docs
// Adaptador `package` que no és de storybook. Empaqueta dist/ quan hi és (la
// llista de components autoritativa surt dels .d.ts enviats; sense dist en
// sintetitza una entrada des de src/ com a últim recurs) i enriqueix cada
// component opcionalment des de src/: JSDoc i grup derivat del directori. Cada
// fallada d'enriquiment es degrada al comportament plain-dist.
//
// La descoberta es basa en heurístiques; cada heurística té una sobreescriptura
// a `.design-sync/config.json` (els comentaris ASSUMPTION de sota en diuen el
// nom), així que els repos que no encaixen amb els valors per defecte escriuen
// configuració, no codi. `componentSrcMap` és l'única peça de control per a la
// inclusió de components: valor no nul = afegeix o fixa la ruta de src; null =
// exclou un intern exportat al .d.ts.

import { existsSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { Project, Node, ts } from 'ts-morph';
import { leadingJsdoc, readText, slash, walk } from '../../.ds-sync/lib/common.mjs';
import { resolveDistEntry } from '../../.ds-sync/lib/bundle.mjs';
import { exportedNames, isComponentName } from '../../.ds-sync/lib/dts.mjs';

const NON_IMPL_RX = /\.(stories|test|spec)\./;
const SRC_IMPL_RX = /\.(tsx|jsx)$/;
// Noms de directori que no agrupen bé els components: se'n salten perquè la ruta
// emesa sigui `components/<group>/<Name>` i no `components/components/<Name>`.
const GENERIC_DIR = new Set(['components', 'component', 'src', 'lib', 'ui', 'packages', 'react']);
const slug = (s) => s.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'general';

// Sense .d.ts → escaneja els fitxers de src per trobar exports de valor en
// PascalCase amb ts-morph.
function deriveComponentsFromSrc(srcFiles) {
  const project = new Project({
    skipAddingFilesFromTsConfig: true,
    compilerOptions: { jsx: ts.JsxEmit.Preserve, allowJs: true, skipLibCheck: true },
  });
  const seen = new Set();
  for (const p of srcFiles) {
    if (NON_IMPL_RX.test(p) || !SRC_IMPL_RX.test(p)) continue;
    const sf = project.addSourceFileAtPathIfExists(p);
    if (!sf) continue;
    for (const [name, decls] of sf.getExportedDeclarations()) {
      // `export default function Button()` es registra com a 'default'; recupera
      // el nom declarat del node de la funció o de la classe.
      const real = name === 'default'
        ? decls.map((d) => d.getName?.()).find((n) => n && n !== 'default')
        : name;
      if (!real || !/^[A-Z][A-Za-z0-9]*$/.test(real)) continue;
      if (decls.some((d) => Node.isVariableDeclaration(d) || Node.isFunctionDeclaration(d) || Node.isClassDeclaration(d))) {
        seen.add(real);
      }
    }
  }
  return [...seen].sort().map((name) => ({ name, group: 'general' }));
}

export async function resolvePackage(ctx) {
  const { PKG_DIR, pkgJson, ENTRY_OVERRIDE, PKG, OUT, cfg } = ctx;
  const srcMap = cfg.componentSrcMap ?? {};

  // ── 1. Descoberta a src/ (millor esforç; alimenta l'enriquiment i el fallback
  // d'entrada sintètica).
  // ASSUMPTION: l'arrel de codi és el primer de src/ | lib/ | components/.
  // Sobreescriptura: cfg.srcDir.
  const srcRoot = [cfg.srcDir, 'src', 'lib', 'components']
    .map((d) => d && resolve(PKG_DIR, d))
    .find((d) => d && existsSync(d));
  const srcFiles = srcRoot ? walk(srcRoot, (n) => /\.(tsx|jsx|mdx?)$/.test(n)) : [];

  // ── 2. Entrada: dist si existeix; si no, la sintetitza des de src/ (últim recurs).
  let entry = resolveDistEntry({ pkgDir: PKG_DIR, pkgJson, override: ENTRY_OVERRIDE, pkgName: PKG, soft: true });
  let synthEntry = false;
  if (!entry) {
    if (!srcRoot) {
      console.error(`[NO_DIST] ${PKG} has no built entry and no src/ to synthesize from — run its build.`);
      process.exit(1);
    }
    const comps = srcFiles.filter((p) => SRC_IMPL_RX.test(p) && !NON_IMPL_RX.test(p));
    entry = join(OUT, '.pkg-entry.mjs');
    writeFileSync(entry, comps.map((p) => `export * from ${JSON.stringify(p)};`).join('\n') + '\n');
    synthEntry = true;
    console.error(
      `[NO_DIST] no built entry — synthesizing from ${comps.length} src files (run the package's build for best results)`,
    );
  }

  // ── 3. Llista de components: des dels .d.ts enviats (autoritativa quan hi ha dist).
  // ASSUMPTION: components = exports de valor en PascalCase de l'arbre .d.ts.
  // Sobreescriptura: cfg.componentSrcMap (no nul afegeix o fixa, null exclou).
  const exported = exportedNames(PKG_DIR, pkgJson);
  const names = new Set([...exported].filter(isComponentName));
  for (const [k, v] of Object.entries(srcMap)) {
    if (v === null) { names.delete(k); continue; }
    // Els noms arriben als blocs `<script>` de l'HTML emès; rebutja qualsevol cosa
    // que no sigui un identificador PascalCase senzill.
    if (!/^[A-Z][A-Za-z0-9]*$/.test(k)) {
      console.error(`[CONFIG] componentSrcMap: "${k}" is not a valid component name (PascalCase identifiers only)`);
      continue;
    }
    names.add(k);
  }
  let components = [...names].sort().map((name) => ({ name, group: 'general' }));
  if (!components.length && synthEntry) {
    components = deriveComponentsFromSrc(srcFiles).filter((c) => srcMap[c.name] !== null);
  }
  if (!components.length) {
    if (cfg.cssEntry || existsSync(join(PKG_DIR, 'styles.css'))) {
      console.error('[ZERO_MATCH] no component exports — treating as tokens-only DS');
      return { shape: 'package', entry, components: [], tokensOnly: true };
    }
    console.error(`[ZERO_MATCH] no PascalCase exports in ${PKG} and no styles — nothing to sync`);
    process.exit(1);
  }

  // ── 4. Enriquiment des de src/ per component. Cada fallada es degrada a plain-dist.
  if (srcRoot) {
    for (const c of components) {
      // Pinned via config → skip fuzzy-find entirely.
      let hit = typeof srcMap[c.name] === 'string' ? slash(resolve(PKG_DIR, srcMap[c.name])) : null;
      if (!hit) {
        // ASSUMPTION: <Name>.tsx | <name>/<name>.tsx | <Name>/index.tsx |
        // <kebab-name>.tsx, sense distingir majúscules; una coincidència de directori
        // té més rang que un fitxer solt, i després es prefereix el que exporta
        // realment `c.name`. Sobreescriptura: cfg.componentSrcMap.
        const kebab = c.name.replace(/([a-z0-9])([A-Z])/g, '$1-$2');
        const nameRx = new RegExp(
          `(?:^|/)(?:${c.name}/(?:index|${c.name})\\.(tsx|jsx)|(?:${c.name}|${kebab})\\.(tsx|jsx))$`,
          'i',
        );
        const hits = srcFiles
          .filter((p) => nameRx.test(p) && !NON_IMPL_RX.test(p))
          .sort(
            (a, b) =>
              (b.toLowerCase().includes(`/${c.name.toLowerCase()}/`) ? 1 : 0) -
              (a.toLowerCase().includes(`/${c.name.toLowerCase()}/`) ? 1 : 0),
          );
        const exportRx = new RegExp(`export\\s+(?:default\\s+)?(?:const|let|var|function|class)\\s+${c.name}\\b`);
        hit = hits.find((p) => exportRx.test(readText(p))) ?? hits[0];
      }
      if (!hit || !existsSync(hit)) continue;
      c.srcPath = hit;
      c.doc = leadingJsdoc(readText(hit), c.name) || undefined;
      // FORK: aquí no es deriva cap grup de la ruta del codi font.
      //
      // Upstream agafa l'últim segment de directori significatiu. Això funciona
      // per a una llibreria de components, on la carpeta on viu un component ÉS el
      // seu grup. app-comi és una aplicació: aquests fitxers són a `src/ui/<Name>/`
      // i a `src/features/<feature>/`, així que la derivació dona un grup per
      // carpeta de funcionalitat (disset per a vint-i-un components, la majoria amb
      // un sol membre: share, rides, junta, logo, tabbar…) i sobreescriu en silenci
      // la frontmatter `category` de .design-sync/docs/. Deixar-ho com a 'general'
      // és el que permet que les categories decideixin, que és on l'agrupació està
      // realment curada.
      c.group = 'general';
    }
  }

  console.error(
    `  package: ${components.length} components` +
      (srcRoot ? ` (${components.filter((c) => c.srcPath).length} src-matched)` : ' (no src/ — dist-only)'),
  );
  return { shape: 'package', entry, components, synthEntry, exported };
}
