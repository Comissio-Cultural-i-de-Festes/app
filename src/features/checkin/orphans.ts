import { hasTokenOfOther } from '@/features/qr/api'
import { settleOrphans } from '@/lib/queue'

import { settleFailedOrphans } from './failed'

/**
 * Els «Soc aquí» i els refusos que va desar una versió de l'app que no deia de qui eren.
 *
 * Són de qui té la sessió, si en aquest mòbil no hi ha entrat ningú més: el QR desat és
 * l'únic rastre que en quedava. Si hi ha entrat algú més, no se sap, i es treuen.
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
