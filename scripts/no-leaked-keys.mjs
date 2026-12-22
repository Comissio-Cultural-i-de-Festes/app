#!/usr/bin/env node
/**
 * Falla si hi ha una credencial privilegiada al bundle compilat.
 *
 * Busca *valors* de clau, no les paraules. Fer grep de `dist/` per «service_role»
 * o «sb_secret_» troba supabase-js mateix: la llibreria porta una comprovació de
 * format `startsWith('sb_secret_')` i menciona el rol de servei per tot el seu
 * JSDoc. Així que aquesta versió de la comprovació fallaria en cada build net, i
 * una guarda que sempre falla s'esborra en lloc d'arreglar-se.
 *
 * Hi ha dues formes de clau de debò:
 *   1. una clau secreta de format nou: sb_secret_ seguit del cos de la clau;
 *   2. una clau antiga, que és un JWT el payload del qual diu role: service_role.
 *      Aquestes no es poden detectar textualment, així que tot token amb forma de
 *      JWT que es trobi es decodifica i se'n llegeix el rol.
 *
 * Els source maps també hi entren. Lliurar-ne un que contingui la clau la filtra
 * igual de completament que lliurar la clau.
 */
import { readFileSync } from 'node:fs'
import { globSync } from 'node:fs'
import { relative, sep } from 'node:path'

const DIST = process.argv[2] ?? 'dist'

const SECRET_KEY = /sb_secret_[A-Za-z0-9_-]{16,}/g
const JWT = /eyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g

function jwtRole(token) {
  const payload = token.split('.')[1]
  if (!payload) return null
  try {
    const json = Buffer.from(payload.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString(
      'utf8',
    )
    return JSON.parse(json).role ?? null
  } catch {
    return null
  }
}

const files = globSync(`${DIST}/**/*.{js,mjs,cjs,css,html,map,json,webmanifest}`)
if (files.length === 0) {
  console.error(`no build output found in ${DIST}/ — run the build first`)
  process.exit(1)
}

const findings = []

for (const file of files) {
  const text = readFileSync(file, 'utf8')
  const where = relative(process.cwd(), file).split(sep).join('/')

  for (const hit of text.match(SECRET_KEY) ?? []) {
    findings.push(`${where}: a new-format secret key (${hit.slice(0, 18)}…)`)
  }

  for (const token of text.match(JWT) ?? []) {
    const role = jwtRole(token)
    if (role && role !== 'anon' && role !== 'authenticated') {
      findings.push(`${where}: a JWT with role "${role}"`)
    }
  }
}

if (findings.length > 0) {
  console.error('A privileged credential is present in the build output:\n')
  for (const f of findings) console.error(`  ${f}`)
  console.error(
    '\nThe service role bypasses every policy in supabase/. If a query is\n' +
      'coming back empty, the answer is a policy or a SECURITY DEFINER\n' +
      'function, not this key.',
  )
  process.exit(1)
}

console.log(`no privileged credential in ${String(files.length)} build artefacts`)
