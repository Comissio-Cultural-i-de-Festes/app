import { clearFailedCheckins } from '@/features/checkin/failed'
import { forgetCachedTokens } from '@/features/qr/api'
import { clearStartHint } from '@/features/shell/startHint'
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
 * Tanca la sessió d'aquest mòbil, i només després n'esborra la feina pendent.
 *
 * Amb el testimoni caducat, `signOut()` primer el vol renovar; sense xarxa torna
 * un error al cap de mig minut i deixa la sessió desada. Per això se li treu aquí
 * i se'l torna a cridar: sense sessió ja no té res a preguntar, i avisa totes les
 * pestanyes.
 *
 * `local`, i no el valor per defecte, que tanca també la dels altres mòbils.
 *
 * Torna si la sessió ja no hi és.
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

  forgetCachedTokens()
  clearFailedCheckins()
  clearStartHint()
  await clearAllQueues(userId)

  // La primera crida encara és a l'aire i, quan acabi, trauria la sessió de qui
  // hagués entrat mentrestant.
  if (!answered) window.location.reload()
  return true
}
