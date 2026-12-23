import { hasTokenOfOther } from '@/features/qr/api'
import { settleOrphans } from '@/lib/queue'

import { settleFailedOrphans } from './failed'

/**
 * Cua desada per una versió que no en guardava l'usuari: es dona a la sessió actual si en aquest
 * mòbil no hi ha entrat ningú més. Si no, es descarta.
 */
export async function adoptOrphans(userId: string): Promise<void> {
  const de = hasTokenOfOther(userId) ? null : userId
  settleFailedOrphans(de)
  await settleOrphans(de)
}

/** La sessió s'ha acabat sense que ningú els reclamés: el següent no els ha d'heretar. */
export async function dropOrphans(): Promise<void> {
  settleFailedOrphans(null)
  await settleOrphans(null)
}
