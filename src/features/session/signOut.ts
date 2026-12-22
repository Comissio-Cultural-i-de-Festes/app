import { clearFailedCheckins } from '@/features/checkin/failed'
import { clearAllQueues } from '@/lib/queue'
import { AUTH_STORAGE_KEY, supabase } from '@/lib/supabase'

/** Quant s'espera el servidor. Sense contestar-hi, la sessió es tanca aquí igualment. */
export const SIGN_OUT_PATIENCE_MS = 5_000

function stillStored(): boolean {
  try {
    return localStorage.getItem(AUTH_STORAGE_KEY) !== null
  } catch {
    return false
  }
}

/**
 * Sense xarxa, `signOut()` no pot renovar el testimoni i deixa la sessió desada:
 * s'esborra aquí i es torna a cridar. `local` per no tancar els altres mòbils.
 */
export async function signOutHere(userId: string): Promise<boolean> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const answered = await Promise.race([
    supabase.auth.signOut({ scope: 'local' }).then(
      () => true,
      () => true,
    ),
    new Promise<false>((resolve) => {
      timer = setTimeout(() => {
        resolve(false)
      }, SIGN_OUT_PATIENCE_MS)
    }),
  ])
  clearTimeout(timer)

  if (stillStored()) {
    try {
      localStorage.removeItem(AUTH_STORAGE_KEY)
    } catch {
      return false
    }
    await supabase.auth.signOut({ scope: 'local' })
  }

  clearFailedCheckins(userId)
  await clearAllQueues(userId)

  // La primera crida encara és a l'aire i, quan acabi, trauria la sessió de qui
  // hagués entrat mentrestant.
  if (!answered) window.location.reload()
  return true
}
