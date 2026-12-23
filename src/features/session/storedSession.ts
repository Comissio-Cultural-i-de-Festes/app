import { AUTH_STORAGE_KEY } from '@/lib/supabase'

/**
 * De qui és la sessió desada, llegit de `localStorage` sense tocar el servidor. Serveix per trobar
 * el QR desat quan no hi ha xarxa per renovar la sessió; no dona accés a res.
 */
export interface StoredUser {
  readonly id: string
  readonly name: string | null
}

export function storedUser(): StoredUser | null {
  try {
    const raw = localStorage.getItem(AUTH_STORAGE_KEY)
    if (raw === null) return null
    const parsed = JSON.parse(raw) as {
      user?: { id?: unknown; user_metadata?: { full_name?: unknown; name?: unknown } }
    } | null
    const id = parsed?.user?.id
    if (typeof id !== 'string' || id === '') return null
    const meta = parsed?.user?.user_metadata
    const name = meta?.full_name ?? meta?.name
    return { id, name: typeof name === 'string' && name !== '' ? name : null }
  } catch {
    return null
  }
}
