/**
 * La ruta on anava qui ha obert un enllaç sense sessió; `localStorage` perquè a iOS Google pot
 * tornar en una altra pestanya.
 * Es valida en escriure i en llegir, o seria una redirecció oberta.
 */

const KEY = 'comi.return.to'
const MAX_AGE_MS = 15 * 60 * 1000

/** Llista tancada: afegir-hi una ruta és una decisió, no un descuit. */
const ALLOWED_PREFIXES = ['/esdeveniment/'] as const

const SAFE_PATH = /^\/[A-Za-z0-9._~\-/]+$/

export function isReturnPath(path: string): boolean {
  if (!SAFE_PATH.test(path)) return false
  if (path.includes('//')) return false
  if (path.split('/').some((segment) => segment === '.' || segment === '..')) return false
  return ALLOWED_PREFIXES.some((prefix) => path.startsWith(prefix) && path.length > prefix.length)
}

function clear(): void {
  try {
    localStorage.removeItem(KEY)
  } catch {
    /* ignore */
  }
}

/** Una ruta que no es pot recordar també esborra la d'abans: no n'hi ha de velles. */
export function rememberReturn(path: string, now = Date.now()): void {
  if (!isReturnPath(path)) {
    clear()
    return
  }
  try {
    localStorage.setItem(KEY, JSON.stringify({ path, at: now }))
  } catch {
    // Emmagatzematge bloquejat: tornem a l'Inici, com abans.
  }
}

/** D'un sol ús: es llegeix i s'esborra, valgui o no. */
export function takeReturn(now = Date.now()): string | null {
  let raw: string | null
  try {
    raw = localStorage.getItem(KEY)
  } catch {
    return null
  }
  if (raw === null) return null
  clear()

  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return null
  }
  if (typeof parsed !== 'object' || parsed === null) return null
  const { path, at } = parsed as { path?: unknown; at?: unknown }
  if (typeof path !== 'string' || typeof at !== 'number') return null
  const age = now - at
  if (age < 0 || age > MAX_AGE_MS) return null
  return isReturnPath(path) ? path : null
}

/** Per quan ja s'ha entrat per una altra banda i el que hi havia ja no toca. */
export function forgetReturn(): void {
  clear()
}
