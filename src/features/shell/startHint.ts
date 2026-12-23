import type { MyProfile } from '@/features/session/profile'
import { needsOnboarding } from '@/features/session/useMyProfile'

/**
 * El que es va saber d'aquest mòbil l'última vegada, per llançar les consultes en paral·lel amb el
 * perfil. És una pista: no ensenya ni amaga res. Va lligada a l'usuari.
 */
export interface StartHint {
  readonly user: string
  readonly estat: MyProfile['estat']
  readonly role: MyProfile['role']
  /** Té escola o ve de fora. No es canvia el nom perquè invalidaria les pistes desades. */
  readonly escola: boolean
}

const KEY = 'comi.start-hint'

export function readStartHint(userId: string): StartHint | null {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw === null) return null
    const parsed = JSON.parse(raw) as Partial<StartHint> | null
    if (parsed?.user !== userId) return null
    if (parsed.estat !== 'pendent' && parsed.estat !== 'actiu' && parsed.estat !== 'baixa') {
      return null
    }
    if (parsed.role !== 'member' && parsed.role !== 'admin' && parsed.role !== 'owner') return null
    if (typeof parsed.escola !== 'boolean') return null
    return { user: userId, estat: parsed.estat, role: parsed.role, escola: parsed.escola }
  } catch {
    return null
  }
}

export function writeStartHint(userId: string, profile: MyProfile): void {
  try {
    const hint: StartHint = {
      user: userId,
      estat: profile.estat,
      role: profile.role,
      escola: !needsOnboarding(profile),
    }
    localStorage.setItem(KEY, JSON.stringify(hint))
  } catch {
    /* Sense pista l'arrencada és la de sempre, una volta més lenta. */
  }
}

/** En tancar sessió, com les cues: la pista és de qui hi era. */
export function clearStartHint(): void {
  try {
    localStorage.removeItem(KEY)
  } catch {
    /* Res a fer, i tampoc no hi havia res a esborrar. */
  }
}

export type StartPlan = 'home' | 'junta' | null

/** Què val la pena demanar abans que arribi el perfil, i només per a qui ho aprofitarà. */
export function startPlan(pathname: string, hint: StartHint | null): StartPlan {
  if (hint?.estat !== 'actiu') return null
  if (pathname === '/') return hint.escola ? 'home' : null
  if (pathname === '/junta' && (hint.role === 'admin' || hint.role === 'owner')) return 'junta'
  return null
}
