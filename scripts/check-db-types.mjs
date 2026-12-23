#!/usr/bin/env node
/**
 * Falla si src/lib/database.types.ts no correspon a les migracions d'aquest commit. S'arregla amb
 * `npm run db:types`.
 */
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

const FILE = 'src/lib/database.types.ts'

let committed
try {
  committed = readFileSync(FILE, 'utf8')
} catch {
  console.error(`${FILE} is missing. Run: npm run db:types`)
  process.exit(1)
}

let fresh
try {
  fresh = execFileSync('npx', ['supabase', 'gen', 'types', 'typescript', '--local'], {
    encoding: 'utf8',
    maxBuffer: 32 * 1024 * 1024,
    shell: process.platform === 'win32',
  })
} catch (error) {
  console.error('Could not generate types. Is the local stack running (npm run db:start)?')
  console.error(error.message)
  process.exit(1)
}

// La línia final del generador varia entre versions; res més no pot variar.
if (fresh.trimEnd() === committed.trimEnd()) {
  console.log(`${FILE} matches the schema.`)
  process.exit(0)
}

console.error(
  `${FILE} does not match the migrations.\n\n` +
    'A migration changed the schema and the generated types were not updated. ' +
    'Anything reading a renamed or removed column still type-checks against ' +
    'the old shape and will fail at runtime instead.\n\n' +
    '  npm run db:reset && npm run db:types\n',
)
process.exit(1)
